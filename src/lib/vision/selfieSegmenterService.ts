import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import type { HandDelegate } from "./handLandmarkerService";

const WASM_LOCAL = "/wasm";
const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const SEGMENTER_MODEL_PATH = "/models/selfie_segmenter.tflite";

let videoSegmenter: ImageSegmenter | null = null;
let segmenterDelegate: HandDelegate | null = null;
let loadingPromise: Promise<ImageSegmenter> | null = null;
let generation = 0;
let lastVideoTimestamp = -1;

// Pooled offscreen buffers for zero-GC 60 FPS alpha matting & edge feathering
let rawMaskCanvas: HTMLCanvasElement | null = null;
let rawMaskData: ImageData | null = null;
let featheredMaskCanvas: HTMLCanvasElement | null = null;
let hasValidMask = false;

export function getSegmenterDelegate(): HandDelegate | null {
  return segmenterDelegate;
}

async function createSegmenterInstance(
  runningMode: "VIDEO" | "IMAGE",
  delegate: HandDelegate,
  wasmPath: string,
): Promise<ImageSegmenter> {
  const { FilesetResolver, ImageSegmenter: IS } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(wasmPath);
  return IS.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: SEGMENTER_MODEL_PATH,
      delegate,
    },
    runningMode,
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

async function loadWithFallback(
  runningMode: "VIDEO" | "IMAGE",
): Promise<{ seg: ImageSegmenter; delegate: HandDelegate }> {
  const attempts: Array<[HandDelegate, string]> = [
    ["GPU", WASM_LOCAL],
    ["CPU", WASM_LOCAL],
    ["CPU", WASM_CDN],
  ];
  let lastError: unknown;
  for (const [delegate, wasm] of attempts) {
    try {
      const seg = await createSegmenterInstance(runningMode, delegate, wasm);
      return { seg, delegate };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal memuat MediaPipe SelfieSegmenter.");
}

/** Lazily initializes the VIDEO-mode SelfieSegmenter (GPU delegate with CPU fallback). */
export function initSelfieSegmenter(): Promise<ImageSegmenter> {
  if (videoSegmenter) return Promise.resolve(videoSegmenter);
  if (loadingPromise) return loadingPromise;
  const myGen = generation;
  const p: Promise<ImageSegmenter> = loadWithFallback("VIDEO")
    .then(({ seg, delegate }) => {
      if (myGen !== generation) {
        seg.close();
        throw new Error("SelfieSegmenter dibatalkan saat inisialisasi.");
      }
      videoSegmenter = seg;
      segmenterDelegate = delegate;
      lastVideoTimestamp = -1;
      hasValidMask = false;
      return seg;
    })
    .finally(() => {
      if (loadingPromise === p) loadingPromise = null;
    });
  loadingPromise = p;
  return p;
}

function writeSoftMaskAndFeather(
  probs: Float32Array,
  mw: number,
  mh: number,
  featherPx: number,
) {
  if (typeof document === "undefined" || mw <= 0 || mh <= 0) return;
  if (!rawMaskCanvas) rawMaskCanvas = document.createElement("canvas");
  if (!featheredMaskCanvas) featheredMaskCanvas = document.createElement("canvas");
  if (rawMaskCanvas.width !== mw || rawMaskCanvas.height !== mh) {
    rawMaskCanvas.width = mw;
    rawMaskCanvas.height = mh;
    rawMaskData = null;
  }
  if (featheredMaskCanvas.width !== mw || featheredMaskCanvas.height !== mh) {
    featheredMaskCanvas.width = mw;
    featheredMaskCanvas.height = mh;
  }

  const rctx = rawMaskCanvas.getContext("2d");
  const fctx = featheredMaskCanvas.getContext("2d");
  if (!rctx || !fctx) return;

  if (!rawMaskData || rawMaskData.width !== mw || rawMaskData.height !== mh) {
    rawMaskData = rctx.createImageData(mw, mh);
    const d = rawMaskData.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
    }
  }

  // Smoothstep S-curve (0.30..0.72) removes faint background noise while keeping soft hair/shoulder gradients
  const data = rawMaskData.data;
  const low = 0.3;
  const invSpan = 1 / (0.72 - low);
  const total = Math.min(probs.length, mw * mh);
  for (let i = 0; i < total; i++) {
    let t = (probs[i] - low) * invSpan;
    if (t <= 0) {
      data[i * 4 + 3] = 0;
    } else if (t >= 1) {
      data[i * 4 + 3] = 255;
    } else {
      t = t * t * (3 - 2 * t);
      data[i * 4 + 3] = Math.round(t * 255);
    }
  }
  rctx.putImageData(rawMaskData, 0, 0);

  // Hardware-accelerated Gaussian edge feathering
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.clearRect(0, 0, mw, mh);
  fctx.filter = featherPx > 0 ? `blur(${featherPx.toFixed(1)}px)` : "none";
  fctx.drawImage(rawMaskCanvas, 0, 0);
  fctx.filter = "none";
  hasValidMask = true;
}

/**
 * Updates the internal feathered person mask for the current video frame.
 * Uses the callback overload of `segmentForVideo` so C++ WASM mask memory is freed immediately.
 */
export function updateVideoSegmentationMask(
  video: HTMLVideoElement,
  nowMs: number,
  featherPx = 2.4,
): boolean {
  if (!videoSegmenter || video.readyState < 2 || video.videoWidth === 0) return false;
  // Normalize to integer ms before comparing so sub-ms clock deltas (rAF vs performance.now)
  // cannot round back down to an already-consumed microsecond packet in MediaPipe.
  const floored = Number.isFinite(nowMs) ? Math.floor(nowMs) : lastVideoTimestamp + 1;
  const ts = Math.max(0, floored <= lastVideoTimestamp ? lastVideoTimestamp + 1 : floored);
  lastVideoTimestamp = ts;
  try {
    videoSegmenter.segmentForVideo(video, ts, (result) => {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return;
      // selfie_segmenter outputs 1 foreground mask; 2-class models output [bg, person]
      const personMask = masks.length >= 2 ? masks[1] : masks[0];
      const probs = personMask.getAsFloat32Array();
      writeSoftMaskAndFeather(probs, personMask.width, personMask.height, featherPx);
    });
    return hasValidMask;
  } catch {
    return hasValidMask;
  }
}

/**
 * Renders `video` onto `targetCanvas` with the latest feathered person mask applied
 * (`destination-in`), yielding a true RGBA transparent cutout canvas.
 */
export function renderVideoCutoutToCanvas(
  video: HTMLVideoElement,
  targetCanvas: HTMLCanvasElement,
  maxWidth = 960,
): boolean {
  if (video.readyState < 2 || video.videoWidth === 0) return false;
  const scale = Math.min(1, maxWidth / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.max(2, Math.round(video.videoWidth * scale));
  const h = Math.max(2, Math.round(video.videoHeight * scale));
  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return false;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(video, 0, 0, w, h);

  if (hasValidMask && featheredMaskCanvas) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(featheredMaskCanvas, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }
  return true;
}

/**
 * Segments a static uploaded image (e.g. from Gallery) into a transparent PNG Blob
 * with smooth edge feathering. Falls back to unsegmented PNG if WASM fails.
 */
export async function segmentStillImageToPngBlob(
  img: HTMLImageElement,
  removeBg: boolean,
  maxDim = 1080,
): Promise<Blob> {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(2, Math.round((img.naturalWidth || 640) * scale));
  const h = Math.max(2, Math.round((img.naturalHeight || 480) * scale));

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia.");
  ctx.drawImage(img, 0, 0, w, h);

  if (removeBg) {
    let tempSeg: ImageSegmenter | null = null;
    try {
      const { seg } = await loadWithFallback("IMAGE");
      tempSeg = seg;
      seg.segment(out, (result) => {
        const masks = result.confidenceMasks;
        if (!masks || masks.length === 0) return;
        const personMask = masks.length >= 2 ? masks[1] : masks[0];
        const mw = personMask.width;
        const mh = personMask.height;
        const probs = personMask.getAsFloat32Array();

        const rawC = document.createElement("canvas");
        rawC.width = mw;
        rawC.height = mh;
        const rctx = rawC.getContext("2d");
        const fC = document.createElement("canvas");
        fC.width = mw;
        fC.height = mh;
        const fctx = fC.getContext("2d");
        if (!rctx || !fctx) return;

        const imgData = rctx.createImageData(mw, mh);
        const d = imgData.data;
        const low = 0.3;
        const inv = 1 / (0.72 - low);
        for (let i = 0; i < Math.min(probs.length, mw * mh); i++) {
          d[i * 4] = 255;
          d[i * 4 + 1] = 255;
          d[i * 4 + 2] = 255;
          let t = (probs[i] - low) * inv;
          t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
          d[i * 4 + 3] = Math.round(t * 255);
        }
        rctx.putImageData(imgData, 0, 0);
        fctx.filter = "blur(2.4px)";
        fctx.drawImage(rawC, 0, 0);
        fctx.filter = "none";

        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(fC, 0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
        rawC.width = 0;
        fC.width = 0;
      });
    } catch {
      /* keep original image if segmentation unavailable */
    } finally {
      try {
        tempSeg?.close();
      } catch {
        /* ignore */
      }
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  out.width = 0;
  out.height = 0;
  if (!blob) throw new Error("Gagal membuat PNG transparan.");
  return blob;
}

/** Releases all WASM, WebGL, and Canvas buffer memory held by SelfieSegmenter. */
export function disposeSelfieSegmenter() {
  generation += 1;
  loadingPromise = null;
  if (videoSegmenter) {
    try {
      videoSegmenter.close();
    } catch {
      /* already closed */
    }
  }
  videoSegmenter = null;
  segmenterDelegate = null;
  lastVideoTimestamp = -1;
  hasValidMask = false;
  if (rawMaskCanvas) {
    rawMaskCanvas.width = 0;
    rawMaskCanvas.height = 0;
  }
  if (featheredMaskCanvas) {
    featheredMaskCanvas.width = 0;
    featheredMaskCanvas.height = 0;
  }
  rawMaskCanvas = null;
  featheredMaskCanvas = null;
  rawMaskData = null;
}
