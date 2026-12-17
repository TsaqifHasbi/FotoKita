import type {
  CapturedSlot,
  FilterId,
  FrameStyle,
  LayoutId,
  LdrMeta,
  PlacedSticker,
  SlotRect,
} from "@/types/photobooth";
import { loadImage, loadSticker } from "@/lib/stickers/stickerCatalog";
import {
  drawPattern,
  findGradient,
  findPattern,
  normalizeHexColor,
} from "./framePresets";
import { LAYOUTS } from "./layouts";
import { renderProcessedFrame } from "./renderPipeline";

export interface StripOptions {
  layoutId: LayoutId;
  slots: Array<CapturedSlot | null>;
  filterId: FilterId;
  brightness: number;
  contrast: number;
  frameStyle: FrameStyle;
  caption: string;
  showTimestamp: boolean;
  stickers: PlacedSticker[];
  ldrMeta: LdrMeta;
  /** Draw placeholders for empty slots (editor preview) */
  showPlaceholders?: boolean;
  /** Draws subtle FotoKita watermark for Guest and Free tiers */
  includeWatermark?: boolean;
}

export const SLOT_RADIUS = 18;
export const EXPORT_SCALE = 2;

function formatTimestamp(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} • ${p(d.getHours())}:${p(d.getMinutes())} • FOTOKITA`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startSize: number, weight: string, family: string): number {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > 12) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function textColorFor(frame: FrameStyle): string {
  return frame.textColor;
}

export function drawSubtleFotoKitaWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
) {
  const sans = `"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
  const label = "FotoKita";
  ctx.save();
  ctx.font = `700 16px ${sans}`;
  const textW = ctx.measureText(label).width;
  const padX = 12;
  const pillW = textW + padX * 2;
  const pillH = 26;
  const x = W - pillW - 18;
  const y = H - pillH - 14;

  ctx.globalAlpha = 0.52;
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 8);
  ctx.fill();

  ctx.globalAlpha = 0.88;
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + pillW / 2, y + pillH / 2 + 0.5);
  ctx.restore();
}

export async function preloadFramePatternAsset(
  frame: FrameStyle,
): Promise<HTMLImageElement | null> {
  if (frame.type !== "pattern") return null;
  const preset = findPattern(frame.value);
  if (!preset.logoUrl) return null;
  return loadImage(preset.logoUrl).catch(() => null);
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  frame: FrameStyle,
  W: number,
  H: number,
  patternImg?: HTMLImageElement | null,
  slots?: SlotRect[],
) {
  if (frame.type === "solid") {
    ctx.fillStyle = frame.value;
    ctx.fillRect(0, 0, W, H);
  } else if (frame.type === "gradient") {
    const g = findGradient(frame.value);
    const grad = ctx.createLinearGradient(0, 0, W, H);
    g.stops.forEach((c, i) => grad.addColorStop(g.stops.length === 1 ? 0 : i / (g.stops.length - 1), c));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    const base = findPattern(frame.value);
    const resolved = base.anthemId
      ? base
      : {
          ...base,
          bg: normalizeHexColor(frame.patternBg ?? "") ?? base.bg,
          fg: normalizeHexColor(frame.patternFg ?? "") ?? base.fg,
        };
    drawPattern(ctx, resolved, W, H, patternImg, slots, {
      logoSize: frame.patternLogoSize,
      logoSpacing: frame.patternLogoSpacing,
    });
  }
}

/**
 * Renders the full strip into `canvas` at `scale` (1 = editor preview, 2 = HD export).
 * Uses the same `renderProcessedFrame` as the live camera preview.
 */
export async function renderStrip(
  canvas: HTMLCanvasElement,
  opts: StripOptions,
  scale: number,
  isStale?: () => boolean,
): Promise<void> {
  const layout = LAYOUTS[opts.layoutId];
  const W = layout.width;
  const H = layout.height;

  // Preload everything first so the canvas is only touched once, synchronously.
  const [slotImgs, overlayImg, stickerImgs, patternImg] = await Promise.all([
    Promise.all(opts.slots.map((s) => (s ? loadImage(s.rawDataUrl).catch(() => null) : Promise.resolve(null)))),
    opts.frameStyle.customOverlayUrl ? loadImage(opts.frameStyle.customOverlayUrl).catch(() => null) : Promise.resolve(null),
    Promise.all(opts.stickers.map((st) => loadSticker(st.stickerId).catch(() => null))),
    preloadFramePatternAsset(opts.frameStyle),
  ]);

  if (isStale?.()) return;

  const pxW = Math.round(W * scale);
  const pxH = Math.round(H * scale);
  if (canvas.width !== pxW) canvas.width = pxW;
  if (canvas.height !== pxH) canvas.height = pxH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pxW, pxH);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx, opts.frameStyle, W, H, patternImg, layout.slots);
  if (overlayImg && opts.frameStyle.customOverlayLayer === "below") {
    ctx.drawImage(overlayImg, 0, 0, W, H);
  }

  const textColor = textColorFor(opts.frameStyle);
  const sans = `"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;

  // Slots
  layout.slots.forEach((r, i) => {
    const slot = opts.slots[i];
    const img = slotImgs[i];

    if (slot && img) {
      renderProcessedFrame(ctx, img, r.x, r.y, r.w, r.h, {
        filterId: opts.filterId,
        brightness: opts.brightness,
        contrast: opts.contrast,
        isMirrored: slot.isMirrored,
        blurAmount: slot.capturedBlurAmount,
        radius: SLOT_RADIUS,
      });
    } else if (opts.showPlaceholders) {
      ctx.save();
      ctx.fillStyle = "rgba(100,116,139,0.18)";
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, SLOT_RADIUS);
      ctx.fill();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = "rgba(100,116,139,0.55)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(71,85,105,0.8)";
      ctx.font = `700 ${Math.min(r.w, r.h) * 0.3}px ${sans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + r.h / 2);
      ctx.restore();
    }
  });

  if (overlayImg && opts.frameStyle.customOverlayLayer === "above") {
    ctx.drawImage(overlayImg, 0, 0, W, H);
  }

  // Caption area
  const capTop = H - layout.captionArea;
  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const isLdr = opts.layoutId === "ldr-split";
  const { cityA, cityB, nameA, nameB } = opts.ldrMeta;
  const hasLdr = !!(cityA || cityB || nameA || nameB);

  if (isLdr || hasLdr) {
    const labelA = [nameA, cityA].filter(Boolean).join(" · ");
    const labelB = [nameB, cityB].filter(Boolean).join(" · ");
    ctx.font = `700 22px ${sans}`;
    if (isLdr) {
      const [s0, s1] = layout.slots;
      if (labelA) ctx.fillText(labelA, s0.x + s0.w / 2, s0.y + s0.h + 36);
      if (labelB) ctx.fillText(labelB, s1.x + s1.w / 2, s1.y + s1.h + 36);
      ctx.font = `700 30px ${sans}`;
      ctx.fillText("♥", W / 2, s0.y + s0.h + 38);
    } else if (labelA || labelB) {
      const line = [labelA, labelB].filter(Boolean).join("  ♥  ");
      const size = fitText(ctx, line, W - 80, 24, "700", sans);
      ctx.font = `700 ${size}px ${sans}`;
      ctx.globalAlpha = 0.85;
      ctx.fillText(line, W / 2, capTop + 38);
      ctx.globalAlpha = 1;
    }
  }

  const baseY = isLdr ? H - 56 : capTop + (hasLdr ? 88 : 66);
  if (opts.caption.trim()) {
    const size = fitText(ctx, opts.caption.trim(), W - 80, 44, "800", sans);
    ctx.font = `800 ${size}px ${sans}`;
    ctx.fillText(opts.caption.trim(), W / 2, baseY);
  }
  if (opts.showTimestamp) {
    const ts = formatTimestamp(opts.slots.find((s) => s)?.capturedAt ?? Date.now());
    ctx.font = `600 20px ${sans}`;
    ctx.globalAlpha = 0.7;
    ctx.fillText(ts, W / 2, opts.caption.trim() ? baseY + 38 : baseY + 10);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Stickers
  opts.stickers.forEach((st, i) => {
    const img = stickerImgs[i];
    if (!img) return;
    const size = W * 0.18 * st.scale;
    ctx.save();
    ctx.translate(st.x * W, st.y * H);
    ctx.rotate((st.rotation * Math.PI) / 180);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  });

  if (opts.includeWatermark !== false) {
    drawSubtleFotoKitaWatermark(ctx, W, H);
  }
}

export async function downloadStripPng(opts: StripOptions): Promise<void> {
  const canvas = document.createElement("canvas");
  await renderStrip(canvas, { ...opts, showPlaceholders: false }, EXPORT_SCALE);
  let blob: Blob | null = null;
  try {
    blob = await new Promise<Blob | null>((resolve, reject) => {
      try {
        canvas.toBlob(resolve, "image/png");
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    canvas.width = 0;
    canvas.height = 0;
    if (err instanceof Error && err.name === "SecurityError") {
      throw new Error(
        "Browser memblokir ekspor gambar lintas domain. Coba muat ulang halaman dan ulangi unduh PNG.",
      );
    }
    throw err;
  }
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("Gagal membuat PNG");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fotokita-${opts.layoutId}-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
