import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import {
  getSupabaseServiceAdmin,
  hasUserPaidProTransaction,
} from "@/lib/saas/repository";
import type {
  DiscountKind,
  FirstPurchasePromoConfig,
  PlanId,
  PricingQuoteResponse,
  PromoSettingsDoc,
  ResolvedPlanPricing,
  ScheduledPromoEvent,
} from "@/types/saas";

const TELEMETRY_BUCKET = "app-telemetry";
const PROMO_CONFIG_OBJECT = "promo_config_v1.json";
const LOCAL_ROOT = path.join(process.cwd(), ".local-ldr-storage");
const LOCAL_PROMO_FILE = path.join(LOCAL_ROOT, PROMO_CONFIG_OBJECT);
const MIN_PAYABLE_AMOUNT_IDR = 1000;

let promoWriteChain: Promise<unknown> = Promise.resolve();
let ensuredPromoBucket = false;

function withPromoLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = promoWriteChain.then(fn, fn);
  promoWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function defaultPromoDoc(): PromoSettingsDoc {
  return {
    version: 1,
    firstPurchase: {
      enabled: false,
      label: "Promo Pembelian Pertama",
      discountKind: "percent",
      discountValue: 20,
      appliesTo: "all",
    },
    events: [],
  };
}

async function ensurePromoBucket(): Promise<boolean> {
  const sb = getSupabaseServiceAdmin();
  if (!sb) return false;
  if (ensuredPromoBucket) return true;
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
    ensuredPromoBucket = true;
    return true;
  } catch {
    return false;
  }
}

function sanitizeFirstPurchase(raw: unknown): FirstPurchasePromoConfig {
  const def = defaultPromoDoc().firstPurchase;
  if (!raw || typeof raw !== "object") return def;
  const obj = raw as Record<string, unknown>;
  const kind: DiscountKind = obj.discountKind === "fixed" ? "fixed" : "percent";
  const rawVal = Number(obj.discountValue) || 0;
  const discountValue =
    kind === "percent"
      ? Math.min(90, Math.max(1, Math.round(rawVal)))
      : Math.max(500, Math.round(rawVal));
  const appliesTo =
    obj.appliesTo === "pro_weekly" || obj.appliesTo === "pro_monthly" ? obj.appliesTo : "all";
  return {
    enabled: Boolean(obj.enabled),
    label:
      typeof obj.label === "string" && obj.label.trim()
        ? obj.label.trim().slice(0, 60)
        : def.label,
    discountKind: kind,
    discountValue,
    appliesTo,
  };
}

export async function readPromoSettings(): Promise<PromoSettingsDoc> {
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensurePromoBucket())) {
    try {
      const { data, error } = await sb.storage
        .from(TELEMETRY_BUCKET)
        .download(PROMO_CONFIG_OBJECT);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as Partial<PromoSettingsDoc>;
        return {
          version: 1,
          firstPurchase: sanitizeFirstPurchase(parsed.firstPurchase),
          events: Array.isArray(parsed.events) ? parsed.events : [],
        };
      }
    } catch {
      // Not created yet
    }
    return defaultPromoDoc();
  }

  try {
    const raw = await fs.readFile(LOCAL_PROMO_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<PromoSettingsDoc>;
    return {
      version: 1,
      firstPurchase: sanitizeFirstPurchase(parsed.firstPurchase),
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return defaultPromoDoc();
  }
}

async function writePromoSettings(doc: PromoSettingsDoc): Promise<void> {
  const payload = JSON.stringify(doc, null, 2);
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensurePromoBucket())) {
    const bytes = Buffer.from(payload, "utf8");
    const { error } = await sb.storage
      .from(TELEMETRY_BUCKET)
      .upload(PROMO_CONFIG_OBJECT, bytes, {
        contentType: "application/json",
        upsert: true,
      });
    if (error) {
      throw new Error(`Gagal menyimpan pengaturan promo: ${error.message}`);
    }
    return;
  }

  await fs.mkdir(LOCAL_ROOT, { recursive: true });
  const tmp = `${LOCAL_PROMO_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, payload, "utf8");
  await fs.rename(tmp, LOCAL_PROMO_FILE);
}

export async function updateFirstPurchasePromo(
  next: Partial<FirstPurchasePromoConfig>,
): Promise<FirstPurchasePromoConfig> {
  return withPromoLock(async () => {
    const doc = await readPromoSettings();
    doc.firstPurchase = sanitizeFirstPurchase({ ...doc.firstPurchase, ...next });
    await writePromoSettings(doc);
    return doc.firstPurchase;
  });
}

function normalizeDateToken(raw: string, repeatYearly: boolean): string | null {
  const trimmed = raw.trim();
  // Accept YYYY-MM-DD or MM-DD
  if (repeatYearly) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed.slice(5); // MM-DD
    }
    if (/^\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function createScheduledPromoEvent(input: {
  name: string;
  badgeText?: string;
  discountKind: DiscountKind;
  discountValue: number;
  appliesTo: "all" | PlanId;
  startDate: string;
  endDate: string;
  repeatYearly: boolean;
  isActive?: boolean;
}): Promise<ScheduledPromoEvent> {
  const startNorm = normalizeDateToken(input.startDate, input.repeatYearly);
  const endNorm = normalizeDateToken(input.endDate, input.repeatYearly);
  if (!startNorm || !endNorm) {
    throw new Error("Format rentang tanggal promo tidak valid.");
  }
  if (!input.repeatYearly && endNorm < startNorm) {
    throw new Error("Tanggal selesai promo tidak boleh lebih awal dari tanggal mulai.");
  }

  const kind: DiscountKind = input.discountKind === "fixed" ? "fixed" : "percent";
  const discountValue =
    kind === "percent"
      ? Math.min(90, Math.max(1, Math.round(input.discountValue)))
      : Math.max(500, Math.round(input.discountValue));

  const record: ScheduledPromoEvent = {
    id: crypto.randomUUID(),
    name: input.name.trim().slice(0, 60),
    badgeText: (input.badgeText ?? input.name).trim().slice(0, 48) || input.name.trim().slice(0, 48),
    discountKind: kind,
    discountValue,
    appliesTo:
      input.appliesTo === "pro_weekly" || input.appliesTo === "pro_monthly"
        ? input.appliesTo
        : "all",
    startDate: startNorm,
    endDate: endNorm,
    repeatYearly: Boolean(input.repeatYearly),
    isActive: input.isActive ?? true,
    createdAt: new Date().toISOString(),
  };

  return withPromoLock(async () => {
    const doc = await readPromoSettings();
    doc.events.unshift(record);
    await writePromoSettings(doc);
    return record;
  });
}

export async function updateScheduledPromoEvent(
  id: string,
  patch: Partial<Pick<ScheduledPromoEvent, "isActive" | "repeatYearly" | "name" | "badgeText">>,
): Promise<ScheduledPromoEvent | null> {
  return withPromoLock(async () => {
    const doc = await readPromoSettings();
    const idx = doc.events.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const cur = doc.events[idx];
    const nextRepeat =
      typeof patch.repeatYearly === "boolean" ? patch.repeatYearly : cur.repeatYearly;
    let nextStart = cur.startDate;
    let nextEnd = cur.endDate;
    const yearNow = new Date().getFullYear();
    if (nextRepeat && nextStart.length === 10) nextStart = nextStart.slice(5);
    if (nextRepeat && nextEnd.length === 10) nextEnd = nextEnd.slice(5);
    if (!nextRepeat && nextStart.length === 5) nextStart = `${yearNow}-${nextStart}`;
    if (!nextRepeat && nextEnd.length === 5) nextEnd = `${yearNow}-${nextEnd}`;

    doc.events[idx] = {
      ...cur,
      ...(typeof patch.isActive === "boolean" ? { isActive: patch.isActive } : {}),
      ...(typeof patch.name === "string" && patch.name.trim()
        ? { name: patch.name.trim().slice(0, 60) }
        : {}),
      ...(typeof patch.badgeText === "string" && patch.badgeText.trim()
        ? { badgeText: patch.badgeText.trim().slice(0, 48) }
        : {}),
      repeatYearly: nextRepeat,
      startDate: nextStart,
      endDate: nextEnd,
    };
    await writePromoSettings(doc);
    return doc.events[idx];
  });
}

export async function deleteScheduledPromoEvent(id: string): Promise<boolean> {
  return withPromoLock(async () => {
    const doc = await readPromoSettings();
    const before = doc.events.length;
    doc.events = doc.events.filter((e) => e.id !== id);
    if (doc.events.length === before) return false;
    await writePromoSettings(doc);
    return true;
  });
}

/** Checks whether a scheduled event is currently live in Asia/Jakarta (WIB) calendar date. */
export function isPromoEventLiveOnDate(event: ScheduledPromoEvent, now = new Date()): boolean {
  if (!event.isActive) return false;
  const wibYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now); // YYYY-MM-DD

  if (event.repeatYearly) {
    const md = wibYmd.slice(5); // MM-DD
    const startMd = event.startDate.length === 10 ? event.startDate.slice(5) : event.startDate;
    const endMd = event.endDate.length === 10 ? event.endDate.slice(5) : event.endDate;
    // Supports year-end wraparound (e.g. 12-24 through 01-03)
    if (startMd <= endMd) {
      return md >= startMd && md <= endMd;
    }
    return md >= startMd || md <= endMd;
  }

  return wibYmd >= event.startDate && wibYmd <= event.endDate;
}

function computeDiscountIdr(baseAmount: number, kind: DiscountKind, val: number): number {
  const raw =
    kind === "percent"
      ? Math.round((baseAmount * Math.min(90, Math.max(0, val))) / 100)
      : Math.round(Math.max(0, val));
  const maxAllowedDiscount = Math.max(0, baseAmount - MIN_PAYABLE_AMOUNT_IDR);
  return Math.min(raw, maxAllowedDiscount);
}

function resolveSinglePlanPrice(
  planId: PlanId,
  doc: PromoSettingsDoc,
  activeEvents: ScheduledPromoEvent[],
  eligibleFirstPurchase: boolean,
): ResolvedPlanPricing {
  const baseAmount = SUBSCRIPTION_PLANS[planId].amountIdr;

  let bestDiscount = 0;
  let bestLabel: string | null = null;
  let bestSource: "first_purchase" | "event" | null = null;
  let bestBadge: string | null = null;

  // 1) First-purchase promo candidate (only when account has 0 paid transactions)
  const fp = doc.firstPurchase;
  if (
    fp.enabled &&
    eligibleFirstPurchase &&
    (fp.appliesTo === "all" || fp.appliesTo === planId)
  ) {
    const d = computeDiscountIdr(baseAmount, fp.discountKind, fp.discountValue);
    if (d > bestDiscount) {
      bestDiscount = d;
      bestLabel = fp.label;
      bestSource = "first_purchase";
      bestBadge = fp.label;
    }
  }

  // 2) Live date-range / recurring annual event candidates (pick highest savings for customer)
  for (const ev of activeEvents) {
    if (ev.appliesTo !== "all" && ev.appliesTo !== planId) continue;
    const d = computeDiscountIdr(baseAmount, ev.discountKind, ev.discountValue);
    if (d > bestDiscount) {
      bestDiscount = d;
      bestLabel = ev.name;
      bestSource = "event";
      bestBadge = ev.badgeText || ev.name;
    }
  }

  const finalAmount = Math.max(MIN_PAYABLE_AMOUNT_IDR, baseAmount - bestDiscount);
  const actualDiscount = Math.max(0, baseAmount - finalAmount);
  const discountPercentEquiv =
    baseAmount > 0 ? Math.round((actualDiscount / baseAmount) * 100) : 0;

  return {
    planId,
    baseAmount,
    finalAmount,
    discountAmount: actualDiscount,
    discountPercentEquiv,
    appliedPromoLabel: actualDiscount > 0 ? bestLabel : null,
    appliedPromoSource: actualDiscount > 0 ? bestSource : null,
    eventBadge: actualDiscount > 0 ? bestBadge : null,
  };
}

export async function resolvePricingQuotesForUser(
  userId: string | null | undefined,
  now = new Date(),
): Promise<PricingQuoteResponse> {
  const [doc, hasPaidBefore] = await Promise.all([
    readPromoSettings(),
    userId ? hasUserPaidProTransaction(userId) : Promise.resolve(false),
  ]);

  // Guests viewing /pricing see first-purchase promo preview if enabled; logged-in users must have 0 paid transactions
  const eligibleFirstPurchase = userId ? !hasPaidBefore : true;
  const activeEvents = doc.events.filter((e) => isPromoEventLiveOnDate(e, now));

  return {
    eligibleFirstPurchase,
    firstPurchasePromo: doc.firstPurchase,
    activeEvents,
    plans: {
      pro_weekly: resolveSinglePlanPrice("pro_weekly", doc, activeEvents, eligibleFirstPurchase),
      pro_monthly: resolveSinglePlanPrice("pro_monthly", doc, activeEvents, eligibleFirstPurchase),
    },
  };
}
