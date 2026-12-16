import type { FilterId } from "@/types/photobooth";
import { computeObjectCoverSourceRect, getSourceSize, type DrawableSource } from "./cropMath";
import { applyFilterOverlays, buildCssFilter } from "./filters";
import { drawBlurredCover } from "./gaussianBlur";

export interface RenderOptions {
  filterId: FilterId;
  /** -40..40 */
  brightness: number;
  /** -40..40 */
  contrast: number;
  isMirrored: boolean;
  /** 0..100. 0 = crisp. */
  blurAmount: number;
  /** Corner radius in ctx units. */
  radius?: number;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Single source of truth for rendering one photo/video frame into a rect.
 * Used by the 60 FPS live preview, the editor preview and the 2x DPR export,
 * so all three are visually identical.
 */
export function renderProcessedFrame(
  ctx: CanvasRenderingContext2D,
  source: DrawableSource,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: RenderOptions,
) {
  const { w: srcW, h: srcH } = getSourceSize(source);
  if (srcW <= 0 || srcH <= 0) return;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, opts.radius ?? 0);
  ctx.clip();

  if (opts.isMirrored) {
    ctx.translate(x + w / 2, 0);
    ctx.scale(-1, 1);
    ctx.translate(-(x + w / 2), 0);
  }

  ctx.filter = buildCssFilter(opts.filterId, opts.brightness, opts.contrast);
  if (opts.blurAmount > 0.5) {
    drawBlurredCover(ctx, source, x, y, w, h, opts.blurAmount);
  } else {
    const c = computeObjectCoverSourceRect(srcW, srcH, w, h);
    ctx.drawImage(source, c.sx, c.sy, c.sw, c.sh, x, y, w, h);
  }
  ctx.filter = "none";
  applyFilterOverlays(ctx, opts.filterId, x, y, w, h);
  ctx.restore();
}
