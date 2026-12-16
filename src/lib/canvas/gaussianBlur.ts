import { computeObjectCoverSourceRect, type DrawableSource, getSourceSize } from "./cropMath";

/**
 * Strong Gaussian blur equivalent to OpenCV `cv2.GaussianBlur(frame, (51, 51), 0)`.
 *
 * OpenCV derives sigma from the kernel size: sigma = 0.3 * ((51 - 1) * 0.5 - 1) + 0.8 = 8.3 px
 * on a ~640 px wide frame. We normalise that to a fraction of the destination width so that the
 * 60 FPS preview and the 2x DPR export produce the same look. The slider (20..100) scales sigma:
 * sigma(640px) = intensity * 0.183  →  intensity ≈ 45 equals the OpenCV 51x51 kernel exactly,
 * the default of 68 is a bit stronger.
 *
 * To stay fast the blur runs on a small pooled buffer (~1/3 size) with edge replication
 * (OpenCV BORDER_REPLICATE) so no dark/transparent halo appears at the borders.
 */
const SIGMA_AT_640_PER_INTENSITY = 0.183;
const DOWNSCALE = 3;

let bufA: HTMLCanvasElement | null = null;
let bufB: HTMLCanvasElement | null = null;

function getBuffers(w: number, h: number): { a: CanvasRenderingContext2D; b: CanvasRenderingContext2D; ca: HTMLCanvasElement; cb: HTMLCanvasElement } | null {
  if (typeof document === "undefined") return null;
  if (!bufA) bufA = document.createElement("canvas");
  if (!bufB) bufB = document.createElement("canvas");
  if (bufA.width !== w || bufA.height !== h) {
    bufA.width = w;
    bufA.height = h;
  }
  if (bufB.width !== w || bufB.height !== h) {
    bufB.width = w;
    bufB.height = h;
  }
  const a = bufA.getContext("2d");
  const b = bufB.getContext("2d");
  if (!a || !b) return null;
  return { a, b, ca: bufA, cb: bufB };
}

export function disposeBlurBuffers() {
  if (bufA) {
    bufA.width = 0;
    bufA.height = 0;
  }
  if (bufB) {
    bufB.width = 0;
    bufB.height = 0;
  }
  bufA = null;
  bufB = null;
}

/** Draws `source` (object-cover cropped) into destination rect with strong Gaussian blur. */
export function drawBlurredCover(
  ctx: CanvasRenderingContext2D,
  source: DrawableSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  blurIntensity: number,
) {
  const { w: srcW, h: srcH } = getSourceSize(source);
  if (srcW <= 0 || srcH <= 0) return;
  const crop = computeObjectCoverSourceRect(srcW, srcH, dw, dh);

  const t = ctx.getTransform();
  const pxScale = Math.hypot(t.a, t.b) || 1;
  const pxW = dw * pxScale;
  const wS = Math.max(48, Math.min(480, Math.round(pxW / DOWNSCALE)));
  const hS = Math.max(48, Math.round((wS * dh) / dw));
  const sigmaFrac = (blurIntensity * SIGMA_AT_640_PER_INTENSITY) / 640;
  // sigmaFrac is relative to a 640px frame; scale to the small buffer width.
  const sigma = Math.max(0.5, sigmaFrac * wS);
  const pad = Math.ceil(sigma * 3);
  const W = wS + pad * 2;
  const H = hS + pad * 2;

  const bufs = getBuffers(W, H);
  if (!bufs) return;
  const { a, b, ca, cb } = bufs;

  a.setTransform(1, 0, 0, 1, 0, 0);
  a.filter = "none";
  a.clearRect(0, 0, W, H);
  a.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, pad, pad, wS, hS);
  // BORDER_REPLICATE: stretch the outermost pixel rows/columns into the padding.
  a.drawImage(ca, pad, pad, 1, hS, 0, pad, pad, hS);
  a.drawImage(ca, pad + wS - 1, pad, 1, hS, pad + wS, pad, pad, hS);
  a.drawImage(ca, 0, pad, W, 1, 0, 0, W, pad);
  a.drawImage(ca, 0, pad + hS - 1, W, 1, 0, pad + hS, W, pad);

  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, W, H);
  b.filter = `blur(${sigma.toFixed(2)}px)`;
  b.drawImage(ca, 0, 0);
  b.filter = "none";

  ctx.drawImage(cb, pad, pad, wS, hS, dx, dy, dw, dh);
}
