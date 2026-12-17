import fs from "node:fs/promises";
import path from "node:path";
import {
  frameCss,
  GRADIENT_PRESETS,
  normalizeHexColor,
  PATTERN_PRESETS,
  SOLID_PRESETS,
} from "@/lib/canvas/framePresets";
import { getSupabaseServiceAdmin, listCatalogAssets } from "@/lib/saas/repository";
import type { LdrDraftRow } from "@/types/ldr";
import type { FrameStyle } from "@/types/photobooth";
import type {
  AssetRecord,
  FrameAnalyticsCategory,
  FrameUsageAnalyticsItem,
  FrameUsageAnalyticsSummary,
} from "@/types/saas";

const TELEMETRY_BUCKET = "app-telemetry";
const TELEMETRY_OBJECT = "frame_usage_v1.json";
const LOCAL_ROOT = path.join(process.cwd(), ".local-ldr-storage");
const LOCAL_TELEMETRY_FILE = path.join(LOCAL_ROOT, TELEMETRY_OBJECT);
const LOCAL_LDR_FILE = path.join(LOCAL_ROOT, "ldr_drafts.json");

interface StoredFrameCounter {
  key: string;
  frameType: "solid" | "gradient" | "pattern";
  frameValue: string;
  hasCustomOverlay: boolean;
  catalogAssetId: string | null;
  soloCount: number;
  ldrCount: number;
  lastUsedAt: string;
}

interface StoredFrameTelemetryDoc {
  version: 1;
  counters: Record<string, StoredFrameCounter>;
}

export interface RecordFrameUsageInput {
  frameStyle: Pick<FrameStyle, "type" | "value" | "customOverlayUrl">;
  source: "solo" | "ldr";
  format: "png" | "gif" | "webm";
}

const CATEGORY_LABELS: Record<FrameAnalyticsCategory, string> = {
  pattern: "Pola Kertas",
  club: "Klub Sepakbola",
  hero: "Karakter & Hero",
  solid: "Warna Dasar",
  gradient: "Gradasi Kertas",
  custom: "Frame PNG / Katalog",
};

let telemetryWriteChain: Promise<unknown> = Promise.resolve();
let ensuredBucket = false;

function withTelemetryLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = telemetryWriteChain.then(fn, fn);
  telemetryWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function emptyTelemetryDoc(): StoredFrameTelemetryDoc {
  return { version: 1, counters: {} };
}

async function ensureTelemetryBucket(): Promise<boolean> {
  const sb = getSupabaseServiceAdmin();
  if (!sb) return false;
  if (ensuredBucket) return true;
  try {
    const { data: buckets, error } = await sb.storage.listBuckets();
    if (error) return false;
    const exists = (buckets ?? []).some((b) => b.name === TELEMETRY_BUCKET);
    if (!exists) {
      const { error: createErr } = await sb.storage.createBucket(TELEMETRY_BUCKET, {
        public: false,
      });
      if (createErr && !createErr.message.toLowerCase().includes("already exists")) {
        return false;
      }
    }
    ensuredBucket = true;
    return true;
  } catch {
    return false;
  }
}

async function readTelemetryDoc(): Promise<StoredFrameTelemetryDoc> {
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensureTelemetryBucket())) {
    try {
      const { data, error } = await sb.storage
        .from(TELEMETRY_BUCKET)
        .download(TELEMETRY_OBJECT);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as Partial<StoredFrameTelemetryDoc>;
        if (parsed && typeof parsed.counters === "object" && parsed.counters !== null) {
          return { version: 1, counters: parsed.counters as Record<string, StoredFrameCounter> };
        }
      }
    } catch {
      // Fall back to empty or local document if object doesn't exist yet.
    }
    return emptyTelemetryDoc();
  }

  try {
    const raw = await fs.readFile(LOCAL_TELEMETRY_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredFrameTelemetryDoc>;
    if (parsed && typeof parsed.counters === "object" && parsed.counters !== null) {
      return { version: 1, counters: parsed.counters as Record<string, StoredFrameCounter> };
    }
  } catch {
    // First run locally before any export has been recorded.
  }
  return emptyTelemetryDoc();
}

async function writeTelemetryDoc(doc: StoredFrameTelemetryDoc): Promise<void> {
  const payload = JSON.stringify(doc, null, 2);
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensureTelemetryBucket())) {
    const bytes = Buffer.from(payload, "utf8");
    const { error } = await sb.storage
      .from(TELEMETRY_BUCKET)
      .upload(TELEMETRY_OBJECT, bytes, {
        contentType: "application/json",
        upsert: true,
      });
    if (!error) return;
  }

  try {
    await fs.mkdir(LOCAL_ROOT, { recursive: true });
    const tmp = `${LOCAL_TELEMETRY_FILE}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, payload, "utf8");
    await fs.rename(tmp, LOCAL_TELEMETRY_FILE);
  } catch {
    // Ignore read-only serverless filesystem fallback when Supabase storage is unavailable.
  }
}

function canonicalizeFrameKey(
  style: Pick<FrameStyle, "type" | "value" | "customOverlayUrl">,
  catalogFrames: AssetRecord[],
): {
  key: string;
  frameType: "solid" | "gradient" | "pattern";
  frameValue: string;
  hasCustomOverlay: boolean;
  catalogAssetId: string | null;
} {
  const overlay = style.customOverlayUrl?.trim() || null;
  if (overlay) {
    const matchedAsset = catalogFrames.find((a) => a.file_url === overlay);
    if (matchedAsset) {
      return {
        key: `custom:asset:${matchedAsset.id}`,
        frameType: style.type,
        frameValue: style.value,
        hasCustomOverlay: true,
        catalogAssetId: matchedAsset.id,
      };
    }
    return {
      key: "custom:upload-png",
      frameType: style.type,
      frameValue: style.value,
      hasCustomOverlay: true,
      catalogAssetId: null,
    };
  }

  if (style.type === "pattern") {
    const preset = PATTERN_PRESETS.find((p) => p.id === style.value);
    const id = preset ? preset.id : style.value.slice(0, 40);
    return {
      key: `pattern:${id}`,
      frameType: "pattern",
      frameValue: id,
      hasCustomOverlay: false,
      catalogAssetId: null,
    };
  }

  if (style.type === "gradient") {
    const preset = GRADIENT_PRESETS.find((g) => g.id === style.value);
    const id = preset ? preset.id : style.value.slice(0, 40);
    return {
      key: `gradient:${id}`,
      frameType: "gradient",
      frameValue: id,
      hasCustomOverlay: false,
      catalogAssetId: null,
    };
  }

  const normHex = normalizeHexColor(style.value) ?? "#ffffff";
  return {
    key: `solid:${normHex}`,
    frameType: "solid",
    frameValue: normHex,
    hasCustomOverlay: false,
    catalogAssetId: null,
  };
}

function describeCounter(
  counter: StoredFrameCounter,
  catalogFrames: AssetRecord[],
): Omit<FrameUsageAnalyticsItem, "count" | "soloCount" | "ldrCount" | "percentage" | "lastUsedAt"> {
  if (counter.hasCustomOverlay) {
    const asset = counter.catalogAssetId
      ? catalogFrames.find((a) => a.id === counter.catalogAssetId)
      : null;
    return {
      key: counter.key,
      label: asset ? `Katalog: ${asset.name}` : "Custom Frame PNG",
      category: "custom",
      categoryLabel: CATEGORY_LABELS.custom,
      swatchCss: "linear-gradient(135deg, #e0f2fe 0%, #bae6fd 50%, #e2e8f0 100%)",
      logoUrl: asset?.file_url ?? null,
    };
  }

  if (counter.frameType === "pattern") {
    const preset = PATTERN_PRESETS.find((p) => p.id === counter.frameValue);
    const category: FrameAnalyticsCategory =
      preset?.patternCategory === "club"
        ? "club"
        : preset?.patternCategory === "hero"
          ? "hero"
          : "pattern";
    return {
      key: counter.key,
      label: preset ? preset.name : counter.frameValue,
      category,
      categoryLabel: CATEGORY_LABELS[category],
      swatchCss: frameCss("pattern", counter.frameValue),
      logoUrl: preset?.logoUrl ?? null,
    };
  }

  if (counter.frameType === "gradient") {
    const preset = GRADIENT_PRESETS.find((g) => g.id === counter.frameValue);
    return {
      key: counter.key,
      label: preset ? preset.name : counter.frameValue,
      category: "gradient",
      categoryLabel: CATEGORY_LABELS.gradient,
      swatchCss: frameCss("gradient", counter.frameValue),
      logoUrl: null,
    };
  }

  const normHex = normalizeHexColor(counter.frameValue) ?? "#ffffff";
  const solidPreset = SOLID_PRESETS.find(
    (s) => normalizeHexColor(s.color) === normHex,
  );
  return {
    key: counter.key,
    label: solidPreset ? solidPreset.name : `Warna Kustom (${normHex.toUpperCase()})`,
    category: "solid",
    categoryLabel: CATEGORY_LABELS.solid,
    swatchCss: normHex,
    logoUrl: null,
  };
}

export async function recordFrameUsage(input: RecordFrameUsageInput): Promise<void> {
  const validTypes = new Set(["solid", "gradient", "pattern"]);
  if (!input?.frameStyle || !validTypes.has(input.frameStyle.type)) return;

  let catalogFrames: AssetRecord[] = [];
  try {
    const all = await listCatalogAssets(true);
    catalogFrames = all.filter((a) => a.type === "frame");
  } catch {
    catalogFrames = [];
  }

  const canon = canonicalizeFrameKey(input.frameStyle, catalogFrames);
  const nowIso = new Date().toISOString();

  await withTelemetryLock(async () => {
    const doc = await readTelemetryDoc();
    const existing = doc.counters[canon.key] ?? {
      key: canon.key,
      frameType: canon.frameType,
      frameValue: canon.frameValue,
      hasCustomOverlay: canon.hasCustomOverlay,
      catalogAssetId: canon.catalogAssetId,
      soloCount: 0,
      ldrCount: 0,
      lastUsedAt: nowIso,
    };

    if (input.source === "ldr") {
      existing.ldrCount += 1;
    } else {
      existing.soloCount += 1;
    }
    existing.lastUsedAt = nowIso;
    doc.counters[canon.key] = existing;
    await writeTelemetryDoc(doc);
  });
}

async function readExistingLdrFrameSelections(): Promise<
  Array<{ frameStyle: FrameStyle; updatedAt: string }>
> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    try {
      const { data, error } = await sb
        .from("ldr_drafts")
        .select("editor_state, updated_at, status")
        .eq("status", "completed")
        .limit(300);
      if (!error && Array.isArray(data)) {
        const out: Array<{ frameStyle: FrameStyle; updatedAt: string }> = [];
        for (const row of data) {
          const es = (row as { editor_state?: { frameStyle?: FrameStyle }; updated_at?: string })
            .editor_state;
          if (es?.frameStyle?.type && es.frameStyle.value) {
            out.push({
              frameStyle: es.frameStyle,
              updatedAt:
                (row as { updated_at?: string }).updated_at ?? new Date().toISOString(),
            });
          }
        }
        return out;
      }
    } catch {
      return [];
    }
  }

  try {
    const raw = await fs.readFile(LOCAL_LDR_FILE, "utf8");
    const parsed = JSON.parse(raw) as { drafts?: LdrDraftRow[] };
    const drafts = Array.isArray(parsed.drafts) ? parsed.drafts : [];
    return drafts
      .filter((d) => d.status === "completed" && d.editor_state?.frameStyle)
      .map((d) => ({
        frameStyle: d.editor_state.frameStyle,
        updatedAt: d.updated_at,
      }));
  } catch {
    return [];
  }
}

export async function getFrameUsageAnalytics(
  preloadedAssets?: AssetRecord[] | Promise<AssetRecord[]>,
): Promise<FrameUsageAnalyticsSummary> {
  const [doc, allAssets, completedLdrSelections] = await Promise.all([
    readTelemetryDoc(),
    preloadedAssets
      ? Promise.resolve(preloadedAssets).catch(() => [] as AssetRecord[])
      : listCatalogAssets(true).catch(() => [] as AssetRecord[]),
    readExistingLdrFrameSelections(),
  ]);

  const catalogFrames = allAssets.filter((a) => a.type === "frame");
  const merged = new Map<string, StoredFrameCounter>();

  for (const [k, v] of Object.entries(doc.counters)) {
    if ((v.soloCount || 0) + (v.ldrCount || 0) > 0) {
      merged.set(k, { ...v });
    }
  }

  // Ensure completed LDR drafts stored in DB also contribute at least their draft baseline
  const ldrDraftCounts = new Map<
    string,
    { canon: ReturnType<typeof canonicalizeFrameKey>; count: number; latestAt: string }
  >();
  for (const sel of completedLdrSelections) {
    const canon = canonicalizeFrameKey(sel.frameStyle, catalogFrames);
    const prev = ldrDraftCounts.get(canon.key);
    if (!prev) {
      ldrDraftCounts.set(canon.key, {
        canon,
        count: 1,
        latestAt: sel.updatedAt,
      });
    } else {
      prev.count += 1;
      if (sel.updatedAt > prev.latestAt) prev.latestAt = sel.updatedAt;
    }
  }

  for (const [key, entry] of ldrDraftCounts.entries()) {
    const cur = merged.get(key);
    if (!cur) {
      merged.set(key, {
        key,
        frameType: entry.canon.frameType,
        frameValue: entry.canon.frameValue,
        hasCustomOverlay: entry.canon.hasCustomOverlay,
        catalogAssetId: entry.canon.catalogAssetId,
        soloCount: 0,
        ldrCount: entry.count,
        lastUsedAt: entry.latestAt,
      });
    } else if (cur.ldrCount < entry.count) {
      cur.ldrCount = entry.count;
      if (entry.latestAt > cur.lastUsedAt) cur.lastUsedAt = entry.latestAt;
    }
  }

  const rawItems = Array.from(merged.values()).map((counter) => {
    const meta = describeCounter(counter, catalogFrames);
    const count = (counter.soloCount || 0) + (counter.ldrCount || 0);
    return {
      ...meta,
      count,
      soloCount: counter.soloCount || 0,
      ldrCount: counter.ldrCount || 0,
      lastUsedAt: counter.lastUsedAt || null,
    };
  });

  rawItems.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "id"));

  const totalUses = rawItems.reduce((acc, item) => acc + item.count, 0);

  const items: FrameUsageAnalyticsItem[] = rawItems.map((item) => ({
    ...item,
    percentage: totalUses > 0 ? Math.round((item.count / totalUses) * 1000) / 10 : 0,
  }));

  const categoriesOrder: FrameAnalyticsCategory[] = [
    "pattern",
    "club",
    "hero",
    "solid",
    "gradient",
    "custom",
  ];
  const categoryTotals = categoriesOrder
    .map((cat) => {
      const catCount = items
        .filter((i) => i.category === cat)
        .reduce((acc, i) => acc + i.count, 0);
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        count: catCount,
        percentage: totalUses > 0 ? Math.round((catCount / totalUses) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const topItem = items[0] ?? null;
  const topCat = categoryTotals.find((c) => c.count > 0) ?? null;

  return {
    totalUses,
    topBorderLabel: topItem ? topItem.label : null,
    topBorderCount: topItem ? topItem.count : 0,
    topCategoryLabel: topCat ? topCat.label : null,
    categoryTotals,
    items,
  };
}
