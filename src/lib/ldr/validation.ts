import type { LdrCaptureMode, LdrLayoutId, LdrSlotRecord, LdrThemeId } from "@/types/ldr";
import type { FilterId } from "@/types/photobooth";
import { FILTER_MAP } from "@/lib/canvas/filters";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_UPLOAD_MIMES = new Set(["image/png", "image/webp"] as const);
export type AllowedUploadMime = "image/png" | "image/webp";

const VALID_LAYOUTS = new Set<LdrLayoutId>(["4-cut", "2x2-grid", "3-cut"]);
const VALID_MODES = new Set<LdrCaptureMode>(["cutout", "split"]);
const VALID_THEMES = new Set<LdrThemeId>([
  "cozy-cafe",
  "sunset-beach",
  "tokyo-neon",
  "minimalist-studio",
  "pastel-room",
  "garden-picnic",
  "custom",
]);

/** Inspects file magic bytes to guarantee real PNG or WebP binary payload. */
export function detectMagicMime(bytes: Uint8Array): AllowedUploadMime | null {
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }
  return null;
}

export interface ValidatedUpload {
  bytes: Uint8Array;
  mimeType: AllowedUploadMime;
  ext: "png" | "webp";
}

export function validateImageUpload(
  bytes: Uint8Array,
  declaredMime: string,
): { ok: true; data: ValidatedUpload } | { ok: false; status: number; error: string } {
  if (bytes.byteLength === 0) {
    return { ok: false, status: 400, error: "File gambar kosong." };
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "Ukuran file melebihi batas maksimal 5MB." };
  }
  if (!ALLOWED_UPLOAD_MIMES.has(declaredMime as AllowedUploadMime)) {
    return { ok: false, status: 415, error: "Format file harus image/png atau image/webp." };
  }
  const magicMime = detectMagicMime(bytes);
  if (!magicMime || magicMime !== declaredMime) {
    return { ok: false, status: 415, error: "Konten biner file bukan PNG/WebP yang valid." };
  }
  return {
    ok: true,
    data: {
      bytes,
      mimeType: magicMime,
      ext: magicMime === "image/png" ? "png" : "webp",
    },
  };
}

export function isValidStoragePath(p: unknown): p is string {
  return (
    typeof p === "string" &&
    p.length >= 10 &&
    p.length <= 180 &&
    !p.includes("..") &&
    /^(creator|partner|bg)\/[a-zA-Z0-9_-]+\.(png|webp)$/.test(p)
  );
}

export function isLdrLayoutId(v: unknown): v is LdrLayoutId {
  return typeof v === "string" && VALID_LAYOUTS.has(v as LdrLayoutId);
}

export function isLdrCaptureMode(v: unknown): v is LdrCaptureMode {
  return typeof v === "string" && VALID_MODES.has(v as LdrCaptureMode);
}

export function isLdrThemeId(v: unknown): v is LdrThemeId {
  return typeof v === "string" && VALID_THEMES.has(v as LdrThemeId);
}

export function isValidFilterId(v: unknown): v is FilterId {
  return typeof v === "string" && v in FILTER_MAP;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function sanitizeSlotsArray(raw: unknown, maxSlots: number): LdrSlotRecord[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxSlots) return null;
  const out: LdrSlotRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const rec = item as Record<string, unknown>;
    const slotIndex = Number(rec.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= maxSlots) return null;
    if (!isValidStoragePath(rec.storagePath)) return null;
    const mimeType = rec.mimeType === "image/webp" ? "image/webp" : "image/png";
    out.push({
      slotIndex,
      storagePath: rec.storagePath,
      mimeType,
      scale: clamp(Number(rec.scale) || 1, 0.35, 2.2),
      x: clamp(Number(rec.x) || 0, -0.65, 0.65),
      y: clamp(Number(rec.y) || 0, -0.65, 0.65),
      flip: Boolean(rec.flip),
      layerOrder: rec.layerOrder === 0 ? 0 : 1,
      blurAmount: clamp(Math.round(Number(rec.blurAmount) || 0), 0, 100),
      bokehAmount: clamp(Math.round(Number(rec.bokehAmount) || 0), 0, 100),
    });
  }
  out.sort((a, b) => a.slotIndex - b.slotIndex);
  return out;
}
