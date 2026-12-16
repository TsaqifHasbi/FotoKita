export interface SourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Equivalent of CSS `object-fit: cover`: returns the source rectangle that
 * fills the destination aspect ratio without any distortion.
 */
export function computeObjectCoverSourceRect(
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
): SourceRect {
  if (srcW <= 0 || srcH <= 0 || destW <= 0 || destH <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(srcW, 1), sh: Math.max(srcH, 1) };
  }
  const srcRatio = srcW / srcH;
  const destRatio = destW / destH;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > destRatio) {
    sw = srcH * destRatio;
  } else {
    sh = srcW / destRatio;
  }
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

export type DrawableSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export function getSourceSize(source: DrawableSource): { w: number; h: number } {
  if (typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement) {
    return { w: source.videoWidth, h: source.videoHeight };
  }
  if (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement) {
    return { w: source.naturalWidth, h: source.naturalHeight };
  }
  return { w: (source as HTMLCanvasElement | ImageBitmap).width, h: (source as HTMLCanvasElement | ImageBitmap).height };
}
