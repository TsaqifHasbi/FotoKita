import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_FRAME } from "@/store/usePhotoboothStore";
import type {
  LdrAccountDraftItem,
  LdrCaptureMode,
  LdrDraftDTO,
  LdrDraftRow,
  LdrDraftStatus,
  LdrEditorState,
  LdrLayoutId,
  LdrSignedSlot,
  LdrSlotRecord,
  LdrThemeId,
} from "@/types/ldr";
import type { FilterId } from "@/types/photobooth";
import { signLocalObjectUrl } from "./serverCrypto";
import type { AllowedUploadMime } from "./validation";

export const LDR_BUCKET = "ldr-drafts";
export const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes
export const DEFAULT_EXPIRY_HOURS = 72;

export interface CreateDraftInput {
  shareToken: string;
  pinHash: string | null;
  creatorUserId?: string | null;
  layoutType: LdrLayoutId;
  captureMode: LdrCaptureMode;
  themeBgId: LdrThemeId;
  customBgPath: string | null;
  filterPreset: FilterId;
  creatorSlots: LdrSlotRecord[];
  editorState: LdrEditorState;
  expiresAt?: string;
}

export interface UpdateDraftPatch {
  pin_hash?: string | null;
  status?: LdrDraftStatus;
  filter_preset?: FilterId;
  theme_bg_id?: LdrThemeId;
  custom_bg_path?: string | null;
  creator_slots?: LdrSlotRecord[];
  partner_slots?: LdrSlotRecord[];
  editor_state?: LdrEditorState;
}

export function defaultLdrEditorState(partial?: Partial<LdrEditorState>): LdrEditorState {
  return {
    creatorName: partial?.creatorName?.slice(0, 24) ?? "",
    creatorCity: partial?.creatorCity?.slice(0, 24) ?? "",
    partnerName: partial?.partnerName?.slice(0, 24) ?? "",
    partnerCity: partial?.partnerCity?.slice(0, 24) ?? "",
    caption: partial?.caption?.slice(0, 48) ?? "Miles Apart, Hearts Together",
    showTimestamp: partial?.showTimestamp ?? true,
    brightness: Number(partial?.brightness) || 0,
    contrast: Number(partial?.contrast) || 0,
    frameStyle: partial?.frameStyle ?? { ...DEFAULT_FRAME },
    stickers: Array.isArray(partial?.stickers) ? partial.stickers : [],
    catalogBgUrl: typeof partial?.catalogBgUrl === "string" ? partial.catalogBgUrl : null,
  };
}

let supabaseSingleton: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseSingleton;
}

// ============================================================================
// Local Private Storage Fallback (used automatically in local dev when
// SUPABASE_SERVICE_ROLE_KEY is not configured; never exposed under /public)
// ============================================================================
const LOCAL_ROOT = path.join(process.cwd(), ".local-ldr-storage");
const LOCAL_DB_FILE = path.join(LOCAL_ROOT, "ldr_drafts.json");
const LOCAL_OBJECTS_DIR = path.join(LOCAL_ROOT, "objects");

let localWriteChain: Promise<unknown> = Promise.resolve();
function withLocalLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = localWriteChain.then(fn, fn);
  localWriteChain = next.catch(() => undefined);
  return next;
}

async function readLocalDb(): Promise<LdrDraftRow[]> {
  try {
    const raw = await fs.readFile(LOCAL_DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LdrDraftRow[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalDb(rows: LdrDraftRow[]): Promise<void> {
  await fs.mkdir(LOCAL_ROOT, { recursive: true });
  const tmp = `${LOCAL_DB_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(rows, null, 2), "utf8");
  await fs.rename(tmp, LOCAL_DB_FILE);
}

export async function readLocalPrivateObject(storagePath: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const safeRel = storagePath.replace(/\\/g, "/");
  if (safeRel.includes("..")) return null;
  const fullPath = path.join(LOCAL_OBJECTS_DIR, safeRel);
  if (!fullPath.startsWith(LOCAL_OBJECTS_DIR)) return null;
  try {
    const bytes = await fs.readFile(fullPath);
    const mimeType = safeRel.endsWith(".webp") ? "image/webp" : "image/png";
    return { bytes, mimeType };
  } catch {
    return null;
  }
}

// ============================================================================
// Unified Repository Operations (Supabase Primary + Local Dev Fallback)
// ============================================================================

export async function uploadPrivateLdrObject(
  folder: "creator" | "partner" | "bg",
  bytes: Uint8Array,
  mimeType: AllowedUploadMime,
): Promise<string> {
  const ext = mimeType === "image/webp" ? "webp" : "png";
  const storagePath = `${folder}/${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.storage.from(LDR_BUCKET).upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: false,
      cacheControl: "3600",
    });
    if (error) {
      throw new Error(`Gagal menyimpan gambar ke private storage: ${error.message}`);
    }
    return storagePath;
  }

  const dest = path.join(LOCAL_OBJECTS_DIR, storagePath);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, Buffer.from(bytes));
  return storagePath;
}

export async function createPrivateSignedUrl(storagePath: string): Promise<string> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb.storage
      .from(LDR_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) {
      throw new Error(`Gagal membuat Signed URL: ${error?.message ?? "unknown"}`);
    }
    return data.signedUrl;
  }
  return signLocalObjectUrl(storagePath, SIGNED_URL_TTL_SECONDS);
}

export async function deletePrivateLdrObjects(paths: string[]): Promise<number> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  if (unique.length === 0) return 0;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb.storage.from(LDR_BUCKET).remove(unique);
    if (error) {
      throw new Error(`Gagal menghapus objek storage: ${error.message}`);
    }
    return data?.length ?? unique.length;
  }
  let removed = 0;
  for (const rel of unique) {
    const target = path.join(LOCAL_OBJECTS_DIR, rel);
    if (!target.startsWith(LOCAL_OBJECTS_DIR)) continue;
    try {
      await fs.unlink(target);
      removed += 1;
    } catch {
      /* already gone */
    }
  }
  return removed;
}

export async function createLdrDraft(input: CreateDraftInput): Promise<LdrDraftRow> {
  const now = new Date();
  const expiresAt =
    input.expiresAt ?? new Date(now.getTime() + DEFAULT_EXPIRY_HOURS * 3600 * 1000).toISOString();

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("ldr_drafts")
      .insert({
        share_token: input.shareToken,
        pin_hash: input.pinHash,
        creator_user_id: input.creatorUserId ?? null,
        layout_type: input.layoutType,
        capture_mode: input.captureMode,
        theme_bg_id: input.themeBgId,
        custom_bg_path: input.customBgPath,
        filter_preset: input.filterPreset,
        status: "waiting_partner",
        creator_slots: input.creatorSlots,
        partner_slots: [],
        editor_state: input.editorState,
        expires_at: expiresAt,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Gagal membuat draft LDR: ${error?.message ?? "unknown"}`);
    }
    return data as LdrDraftRow;
  }

  return withLocalLock(async () => {
    const rows = await readLocalDb();
    const row: LdrDraftRow = {
      id: crypto.randomUUID(),
      share_token: input.shareToken,
      pin_hash: input.pinHash,
      creator_user_id: input.creatorUserId ?? null,
      layout_type: input.layoutType,
      capture_mode: input.captureMode,
      theme_bg_id: input.themeBgId,
      custom_bg_path: input.customBgPath,
      filter_preset: input.filterPreset,
      status: "waiting_partner",
      creator_slots: input.creatorSlots,
      partner_slots: [],
      editor_state: input.editorState,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      expires_at: expiresAt,
    };
    rows.push(row);
    await writeLocalDb(rows);
    return row;
  });
}

export async function getLdrDraftByToken(shareToken: string): Promise<LdrDraftRow | null> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("ldr_drafts")
      .select("*")
      .eq("share_token", shareToken)
      .maybeSingle();
    if (error || !data) return null;
    return data as LdrDraftRow;
  }
  const rows = await readLocalDb();
  return rows.find((r) => r.share_token === shareToken) ?? null;
}

export async function updateLdrDraftByToken(
  shareToken: string,
  patch: UpdateDraftPatch,
): Promise<LdrDraftRow | null> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("ldr_drafts")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("share_token", shareToken)
      .select("*")
      .single();
    if (error || !data) return null;
    return data as LdrDraftRow;
  }

  return withLocalLock(async () => {
    const rows = await readLocalDb();
    const idx = rows.findIndex((r) => r.share_token === shareToken);
    if (idx === -1) return null;
    const updated: LdrDraftRow = {
      ...rows[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    rows[idx] = updated;
    await writeLocalDb(rows);
    return updated;
  });
}

export function collectDraftStoragePaths(row: LdrDraftRow): string[] {
  const paths: string[] = [];
  if (row.custom_bg_path) paths.push(row.custom_bg_path);
  for (const s of row.creator_slots ?? []) {
    if (s?.storagePath) paths.push(s.storagePath);
  }
  for (const s of row.partner_slots ?? []) {
    if (s?.storagePath) paths.push(s.storagePath);
  }
  return paths;
}

/** Purges all expired storage files in `ldr-drafts` and removes expired DB rows. */
export async function cleanupExpiredLdrDrafts(now = new Date()): Promise<{
  deletedDrafts: number;
  deletedFiles: number;
}> {
  const nowIso = now.toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: expiredRows, error: fetchErr } = await sb
      .from("ldr_drafts")
      .select("*")
      .or(`expires_at.lte.${nowIso},status.eq.expired`);
    if (fetchErr) {
      throw new Error(`Gagal membaca draft kedaluwarsa: ${fetchErr.message}`);
    }
    const rows = (expiredRows ?? []) as LdrDraftRow[];
    if (rows.length === 0) return { deletedDrafts: 0, deletedFiles: 0 };

    const allPaths = rows.flatMap(collectDraftStoragePaths);
    const deletedFiles = await deletePrivateLdrObjects(allPaths);
    const ids = rows.map((r) => r.id);
    const { error: delErr } = await sb.from("ldr_drafts").delete().in("id", ids);
    if (delErr) {
      throw new Error(`Gagal menghapus record draft kedaluwarsa: ${delErr.message}`);
    }
    return { deletedDrafts: rows.length, deletedFiles };
  }

  return withLocalLock(async () => {
    const rows = await readLocalDb();
    const nowMs = now.getTime();
    const expired = rows.filter(
      (r) => r.status === "expired" || new Date(r.expires_at).getTime() <= nowMs,
    );
    if (expired.length === 0) return { deletedDrafts: 0, deletedFiles: 0 };
    const allPaths = expired.flatMap(collectDraftStoragePaths);
    const deletedFiles = await deletePrivateLdrObjects(allPaths);
    const keep = rows.filter(
      (r) => r.status !== "expired" && new Date(r.expires_at).getTime() > nowMs,
    );
    await writeLocalDb(keep);
    return { deletedDrafts: expired.length, deletedFiles };
  });
}

async function signSlots(slots: LdrSlotRecord[]): Promise<LdrSignedSlot[]> {
  return Promise.all(
    (slots ?? []).map(async (s) => ({
      ...s,
      signedUrl: await createPrivateSignedUrl(s.storagePath),
    })),
  );
}

/** Converts a DB row into a client-safe DTO with short-lived Signed URLs (never exposes pin_hash). */
export async function toSignedDraftDTO(row: LdrDraftRow): Promise<LdrDraftDTO> {
  const editor = defaultLdrEditorState(row.editor_state);
  const [creatorSlots, partnerSlots, signedPrivateBg] = await Promise.all([
    signSlots(row.creator_slots ?? []),
    signSlots(row.partner_slots ?? []),
    row.custom_bg_path ? createPrivateSignedUrl(row.custom_bg_path) : Promise.resolve(null),
  ]);
  return {
    id: row.id,
    shareToken: row.share_token,
    hasPin: Boolean(row.pin_hash),
    layoutType: row.layout_type,
    captureMode: row.capture_mode ?? "cutout",
    themeBgId: row.theme_bg_id,
    customBgSignedUrl: signedPrivateBg ?? editor.catalogBgUrl ?? null,
    customBgPath: row.custom_bg_path,
    filterPreset: row.filter_preset,
    status: row.status,
    creatorSlots,
    partnerSlots,
    editorState: editor,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
  };
}

function toAccountDraftItem(row: LdrDraftRow, nowMs = Date.now()): LdrAccountDraftItem {
  const editor = defaultLdrEditorState(row.editor_state);
  const expired =
    row.status === "expired" || new Date(row.expires_at).getTime() <= nowMs;
  return {
    id: row.id,
    shareToken: row.share_token,
    hasPin: Boolean(row.pin_hash),
    layoutType: row.layout_type,
    captureMode: row.capture_mode ?? "cutout",
    themeBgId: row.theme_bg_id,
    status: expired ? "expired" : row.status,
    isExpired: expired,
    creatorName: editor.creatorName,
    creatorCity: editor.creatorCity,
    partnerName: editor.partnerName,
    partnerCity: editor.partnerCity,
    caption: editor.caption,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
  };
}

export async function listLdrDraftsByCreator(
  creatorUserId: string,
): Promise<LdrAccountDraftItem[]> {
  if (!creatorUserId) return [];
  const sb = getSupabaseAdmin();
  const nowMs = Date.now();
  if (sb) {
    const { data, error } = await sb
      .from("ldr_drafts")
      .select("*")
      .eq("creator_user_id", creatorUserId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error || !Array.isArray(data)) return [];
    return (data as LdrDraftRow[]).map((r) => toAccountDraftItem(r, nowMs));
  }

  const rows = await readLocalDb();
  return rows
    .filter((r) => r.creator_user_id === creatorUserId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50)
    .map((r) => toAccountDraftItem(r, nowMs));
}

export async function deleteLdrDraftByCreator(
  shareToken: string,
  userId: string,
  isAdmin = false,
): Promise<boolean> {
  const row = await getLdrDraftByToken(shareToken);
  if (!row) return false;
  if (!isAdmin && row.creator_user_id !== userId) return false;

  const paths = collectDraftStoragePaths(row);
  await deletePrivateLdrObjects(paths);

  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("ldr_drafts").delete().eq("id", row.id);
    return !error;
  }

  return withLocalLock(async () => {
    const rows = await readLocalDb();
    const keep = rows.filter((r) => r.id !== row.id);
    if (keep.length === rows.length) return false;
    await writeLocalDb(keep);
    return true;
  });
}
