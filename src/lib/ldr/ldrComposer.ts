import { computeObjectCoverSourceRect, getSourceSize, type DrawableSource } from "@/lib/canvas/cropMath";
import { applyFilterOverlays, buildCssFilter } from "@/lib/canvas/filters";
import { drawBlurredCover } from "@/lib/canvas/gaussianBlur";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  drawBackground,
  drawSubtleFotoKitaWatermark,
  EXPORT_SCALE,
  preloadFramePatternAsset,
  SLOT_RADIUS,
} from "@/lib/canvas/stripComposer";
import { loadImage, loadSticker } from "@/lib/stickers/stickerCatalog";
import type {
  LdrCaptureMode,
  LdrEditorState,
  LdrLayoutId,
  LdrSlotTransform,
  LdrThemeId,
} from "@/types/ldr";
import type { FilterId } from "@/types/photobooth";
import { renderLdrThemeBackground } from "./themes";

export interface LdrLayerInput {
  source: DrawableSource;
  transform: LdrSlotTransform;
  blurAmount?: number;
  bokehAmount?: number;
  /** Optional Ghost Pose Guide opacity (0..1, defaults to 1) */
  opacity?: number;
  role: "creator" | "partner";
}

export interface ComposeLdrSlotParams {
  captureMode: LdrCaptureMode;
  themeBgId: LdrThemeId;
  customBg: DrawableSource | null;
  personA: LdrLayerInput | null;
  personB: LdrLayerInput | null;
  filterPreset: FilterId;
  brightness: number;
  contrast: number;
  radius?: number;
  /** Optional alignment centerline guide for Ghost Pose Guide */
  showPoseGuideGrid?: boolean;
}

let slotComposeBuf: HTMLCanvasElement | null = null;
let personTempBuf: HTMLCanvasElement | null = null;

function drawSubjectInCutoutSpace(
  ctx: CanvasRenderingContext2D,
  layer: LdrLayerInput,
  slotW: number,
  slotH: number,
) {
  const { w: sw, h: sh } = getSourceSize(layer.source);
  if (sw <= 0 || sh <= 0) return;

  // Scale person proportionally to fit slot height cleanly, then apply user's scale & x/y offsets
  const baseScale = Math.max(slotW / sw, slotH / sh);
  const drawW = sw * baseScale * layer.transform.scale;
  const drawH = sh * baseScale * layer.transform.scale;
  const centerX = slotW * (0.5 + layer.transform.x);
  const centerY = slotH * (0.5 + layer.transform.y);

  ctx.save();
  ctx.globalAlpha = layer.opacity ?? 1;
  ctx.translate(centerX, centerY);
  if (layer.transform.flip) {
    ctx.scale(-1, 1);
  }
  // Subtle contact drop-shadow so Person A & Person B feel grounded in the same room
  ctx.shadowColor = "rgba(15, 23, 42, 0.24)";
  ctx.shadowBlur = Math.max(6, slotW * 0.02);
  ctx.shadowOffsetY = Math.max(2, slotH * 0.008);

  if ((layer.blurAmount ?? 0) > 0.5 && typeof document !== "undefined") {
    if (!personTempBuf) personTempBuf = document.createElement("canvas");
    const pw = Math.max(64, Math.min(640, Math.round(drawW)));
    const ph = Math.max(64, Math.round((pw * drawH) / Math.max(1, drawW)));
    if (personTempBuf.width !== pw || personTempBuf.height !== ph) {
      personTempBuf.width = pw;
      personTempBuf.height = ph;
    }
    const pctx = personTempBuf.getContext("2d");
    if (pctx) {
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, pw, ph);
      drawBlurredCover(pctx, layer.source, 0, 0, pw, ph, layer.blurAmount ?? 0);
      ctx.drawImage(personTempBuf, -drawW / 2, -drawH / 2, drawW, drawH);
    }
  } else {
    ctx.drawImage(layer.source, -drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();
}

function drawSubjectInSplitHalf(
  ctx: CanvasRenderingContext2D,
  layer: LdrLayerInput,
  hx: number,
  hy: number,
  hw: number,
  hh: number,
) {
  const { w: sw, h: sh } = getSourceSize(layer.source);
  if (sw <= 0 || sh <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(hx, hy, hw, hh);
  ctx.clip();
  ctx.globalAlpha = layer.opacity ?? 1;

  const cx = hx + hw * (0.5 + layer.transform.x);
  const cy = hy + hh * (0.5 + layer.transform.y);
  const dw = hw * layer.transform.scale;
  const dh = hh * layer.transform.scale;

  ctx.translate(cx, cy);
  if (layer.transform.flip) {
    ctx.scale(-1, 1);
  }

  if ((layer.blurAmount ?? 0) > 0.5) {
    drawBlurredCover(ctx, layer.source, -dw / 2, -dh / 2, dw, dh, layer.blurAmount ?? 0);
  } else {
    const crop = computeObjectCoverSourceRect(sw, sh, hw, hh);
    ctx.drawImage(layer.source, crop.sx, crop.sy, crop.sw, crop.sh, -dw / 2, -dh / 2, dw, dh);
  }
  ctx.restore();
}

/**
 * Composites Theme Background + Person A + Person B into a single slot and applies
 * unified global color grading so both subjects share identical lighting & film tone.
 */
export function composeLdrSlot(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  params: ComposeLdrSlotParams,
) {
  if (dw <= 0 || dh <= 0) return;

  const t = ctx.getTransform();
  const pxScale = Math.min(3, Math.max(1, Math.hypot(t.a, t.b) || 1));
  const bw = Math.max(2, Math.round(dw * pxScale));
  const bh = Math.max(2, Math.round(dh * pxScale));

  if (typeof document !== "undefined") {
    if (!slotComposeBuf) slotComposeBuf = document.createElement("canvas");
    if (slotComposeBuf.width !== bw || slotComposeBuf.height !== bh) {
      slotComposeBuf.width = bw;
      slotComposeBuf.height = bh;
    }
  }

  const sctx = slotComposeBuf?.getContext("2d");
  if (!sctx || !slotComposeBuf) return;

  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, bw, bh);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";

  const bokeh = Math.max(
    params.personA?.bokehAmount ?? 0,
    params.personB?.bokehAmount ?? 0,
  );

  renderLdrThemeBackground(
    sctx,
    params.themeBgId,
    params.customBg,
    0,
    0,
    bw,
    bh,
    bokeh,
  );

  if (params.captureMode === "split") {
    const halfW = bw / 2;
    if (params.personA) {
      drawSubjectInSplitHalf(sctx, params.personA, 0, 0, halfW, bh);
    }
    if (params.personB) {
      drawSubjectInSplitHalf(sctx, params.personB, halfW, 0, halfW, bh);
    }
    // Soft vertical split divider line
    sctx.save();
    sctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    sctx.lineWidth = Math.max(2, bw * 0.004);
    sctx.setLineDash([8 * pxScale, 6 * pxScale]);
    sctx.beginPath();
    sctx.moveTo(halfW, 0);
    sctx.lineTo(halfW, bh);
    sctx.stroke();
    sctx.restore();
  } else {
    const layers: LdrLayerInput[] = [];
    if (params.personA) layers.push(params.personA);
    if (params.personB) layers.push(params.personB);
    layers.sort((a, b) => {
      if (a.transform.layerOrder !== b.transform.layerOrder) {
        return a.transform.layerOrder - b.transform.layerOrder;
      }
      return a.role === "creator" ? -1 : 1;
    });
    for (const layer of layers) {
      drawSubjectInCutoutSpace(sctx, layer, bw, bh);
    }
  }

  // Unified global color grading across Background + Person A + Person B
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(dx, dy, dw, dh, params.radius ?? 0);
  ctx.clip();

  ctx.filter = buildCssFilter(params.filterPreset, params.brightness, params.contrast);
  ctx.drawImage(slotComposeBuf, 0, 0, bw, bh, dx, dy, dw, dh);
  ctx.filter = "none";
  applyFilterOverlays(ctx, params.filterPreset, dx, dy, dw, dh);

  if (params.showPoseGuideGrid) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(dx + dw / 2, dy);
    ctx.lineTo(dx + dw / 2, dy + dh);
    ctx.moveTo(dx, dy + dh * 0.38);
    ctx.lineTo(dx + dw, dy + dh * 0.38);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export interface RenderLdrStripOptions {
  layoutType: LdrLayoutId;
  captureMode: LdrCaptureMode;
  themeBgId: LdrThemeId;
  customBgUrl: string | null;
  filterPreset: FilterId;
  creatorSlots: Array<{
    slotIndex: number;
    url: string;
    transform: LdrSlotTransform;
    blurAmount: number;
    bokehAmount: number;
  } | null>;
  partnerSlots: Array<{
    slotIndex: number;
    url: string;
    transform: LdrSlotTransform;
    blurAmount: number;
    bokehAmount: number;
  } | null>;
  editorState: LdrEditorState;
  renderStickersInCanvas?: boolean;
  includeWatermark?: boolean;
}

/**
 * Renders the complete merged Async LDR photo strip (at 1x for editor preview, 2x DPR for PNG HD download).
 */
export async function renderLdrCompositeStrip(
  canvas: HTMLCanvasElement,
  opts: RenderLdrStripOptions,
  scale = 1,
  isStale?: () => boolean,
): Promise<void> {
  const layout = LAYOUTS[opts.layoutType];
  const W = layout.width;
  const H = layout.height;

  const [creatorImgs, partnerImgs, customBgImg, overlayImg, stickerImgs, patternImg] = await Promise.all([
    Promise.all(
      layout.slots.map((_, i) => {
        const s = opts.creatorSlots[i];
        return s?.url ? loadImage(s.url).catch(() => null) : Promise.resolve(null);
      }),
    ),
    Promise.all(
      layout.slots.map((_, i) => {
        const s = opts.partnerSlots[i];
        return s?.url ? loadImage(s.url).catch(() => null) : Promise.resolve(null);
      }),
    ),
    opts.customBgUrl ? loadImage(opts.customBgUrl).catch(() => null) : Promise.resolve(null),
    opts.editorState.frameStyle.customOverlayUrl
      ? loadImage(opts.editorState.frameStyle.customOverlayUrl).catch(() => null)
      : Promise.resolve(null),
    opts.renderStickersInCanvas
      ? Promise.all(opts.editorState.stickers.map((st) => loadSticker(st.stickerId).catch(() => null)))
      : Promise.resolve([]),
    preloadFramePatternAsset(opts.editorState.frameStyle),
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

  drawBackground(ctx, opts.editorState.frameStyle, W, H, patternImg, layout.slots);
  if (overlayImg && opts.editorState.frameStyle.customOverlayLayer === "below") {
    ctx.drawImage(overlayImg, 0, 0, W, H);
  }

  layout.slots.forEach((rect, i) => {
    const cSlot = opts.creatorSlots[i];
    const pSlot = opts.partnerSlots[i];
    const cImg = creatorImgs[i];
    const pImg = partnerImgs[i];

    composeLdrSlot(ctx, rect.x, rect.y, rect.w, rect.h, {
      captureMode: opts.captureMode,
      themeBgId: opts.themeBgId,
      customBg: customBgImg,
      personA:
        cSlot && cImg
          ? {
              source: cImg,
              transform: cSlot.transform,
              blurAmount: cSlot.blurAmount,
              bokehAmount: cSlot.bokehAmount,
              role: "creator",
            }
          : null,
      personB:
        pSlot && pImg
          ? {
              source: pImg,
              transform: pSlot.transform,
              blurAmount: pSlot.blurAmount,
              bokehAmount: pSlot.bokehAmount,
              role: "partner",
            }
          : null,
      filterPreset: opts.filterPreset,
      brightness: opts.editorState.brightness,
      contrast: opts.editorState.contrast,
      radius: SLOT_RADIUS,
    });
  });

  if (overlayImg && opts.editorState.frameStyle.customOverlayLayer === "above") {
    ctx.drawImage(overlayImg, 0, 0, W, H);
  }

  // Footer: Dual-city names + caption + timestamp
  const sans = `"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
  const capTop = H - layout.captionArea;
  ctx.save();
  ctx.fillStyle = opts.editorState.frameStyle.textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const labelA = [opts.editorState.creatorName, opts.editorState.creatorCity]
    .filter(Boolean)
    .join(" · ");
  const labelB = [opts.editorState.partnerName, opts.editorState.partnerCity]
    .filter(Boolean)
    .join(" · ");
  const hasCityLine = Boolean(labelA || labelB);

  if (hasCityLine) {
    const cityLine = [labelA, labelB].filter(Boolean).join("  ♥  ");
    ctx.font = `700 22px ${sans}`;
    ctx.globalAlpha = 0.86;
    ctx.fillText(cityLine, W / 2, capTop + 38);
    ctx.globalAlpha = 1;
  }

  const baseY = capTop + (hasCityLine ? 88 : 66);
  const captionText = opts.editorState.caption.trim();
  if (captionText) {
    let size = 40;
    ctx.font = `800 ${size}px ${sans}`;
    while (ctx.measureText(captionText).width > W - 80 && size > 14) {
      size -= 2;
      ctx.font = `800 ${size}px ${sans}`;
    }
    ctx.fillText(captionText, W / 2, baseY);
  }

  if (opts.editorState.showTimestamp) {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    const ts = `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} • FOTOKITA LDR`;
    ctx.font = `600 19px ${sans}`;
    ctx.globalAlpha = 0.72;
    ctx.fillText(ts, W / 2, captionText ? baseY + 36 : baseY + 10);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (opts.renderStickersInCanvas) {
    opts.editorState.stickers.forEach((st, idx) => {
      const img = stickerImgs[idx];
      if (!img) return;
      const size = W * 0.18 * st.scale;
      ctx.save();
      ctx.translate(st.x * W, st.y * H);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.restore();
    });
  }

  if (opts.includeWatermark !== false) {
    drawSubtleFotoKitaWatermark(ctx, W, H);
  }
}

export async function renderLdrSlotsToCanvases(
  opts: RenderLdrStripOptions,
): Promise<HTMLCanvasElement[]> {
  const layout = LAYOUTS[opts.layoutType];
  const [creatorImgs, partnerImgs, customBgImg] = await Promise.all([
    Promise.all(
      layout.slots.map((_, i) => {
        const s = opts.creatorSlots[i];
        return s?.url ? loadImage(s.url).catch(() => null) : Promise.resolve(null);
      }),
    ),
    Promise.all(
      layout.slots.map((_, i) => {
        const s = opts.partnerSlots[i];
        return s?.url ? loadImage(s.url).catch(() => null) : Promise.resolve(null);
      }),
    ),
    opts.customBgUrl ? loadImage(opts.customBgUrl).catch(() => null) : Promise.resolve(null),
  ]);

  return layout.slots.map((rect, i) => {
    const c = document.createElement("canvas");
    c.width = rect.w;
    c.height = rect.h;
    const ctx = c.getContext("2d");
    const cSlot = opts.creatorSlots[i];
    const pSlot = opts.partnerSlots[i];
    if (ctx) {
      composeLdrSlot(ctx, 0, 0, rect.w, rect.h, {
        captureMode: opts.captureMode,
        themeBgId: opts.themeBgId,
        customBg: customBgImg,
        personA:
          cSlot && creatorImgs[i]
            ? {
                source: creatorImgs[i]!,
                transform: cSlot.transform,
                blurAmount: cSlot.blurAmount,
                bokehAmount: cSlot.bokehAmount,
                role: "creator",
              }
            : null,
        personB:
          pSlot && partnerImgs[i]
            ? {
                source: partnerImgs[i]!,
                transform: pSlot.transform,
                blurAmount: pSlot.blurAmount,
                bokehAmount: pSlot.bokehAmount,
                role: "partner",
              }
            : null,
        filterPreset: opts.filterPreset,
        brightness: opts.editorState.brightness,
        contrast: opts.editorState.contrast,
      });
    }
    return c;
  });
}

export async function downloadLdrCompositePng(
  opts: RenderLdrStripOptions,
  shareToken: string,
): Promise<void> {
  const canvas = document.createElement("canvas");
  await renderLdrCompositeStrip(
    canvas,
    { ...opts, renderStickersInCanvas: true },
    EXPORT_SCALE,
  );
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
  if (!blob) throw new Error("Gagal mengekspor PNG HD.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fotokita-ldr-${opts.layoutType}-${shareToken.slice(0, 6)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
