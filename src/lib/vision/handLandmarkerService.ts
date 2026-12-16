import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";

export type HandDelegate = "GPU" | "CPU";

const WASM_LOCAL = "/wasm";
const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const MODEL_PATH = "/models/hand_landmarker.task";

let instance: HandLandmarker | null = null;
let activeDelegate: HandDelegate | null = null;
let loading: Promise<HandLandmarker> | null = null;
let generation = 0;
let lastTimestamp = -1;

export function getActiveDelegate(): HandDelegate | null {
  return activeDelegate;
}

async function createWith(delegate: HandDelegate, wasmPath: string): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker: HL } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(wasmPath);
  return HL.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.42,
  });
}

async function createLandmarker(): Promise<{ lm: HandLandmarker; delegate: HandDelegate }> {
  const attempts: Array<[HandDelegate, string]> = [
    ["GPU", WASM_LOCAL],
    ["CPU", WASM_LOCAL],
    ["CPU", WASM_CDN],
  ];
  let lastErr: unknown;
  for (const [delegate, wasm] of attempts) {
    try {
      return { lm: await createWith(delegate, wasm), delegate };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Gagal memuat HandLandmarker");
}

/** Lazily creates the HandLandmarker (GPU delegate, CPU fallback). Safe to call repeatedly. */
export function initHandLandmarker(): Promise<HandLandmarker> {
  if (instance) return Promise.resolve(instance);
  if (loading) return loading;
  const myGen = generation;
  const p: Promise<HandLandmarker> = createLandmarker()
    .then(({ lm, delegate }) => {
      if (myGen !== generation) {
        // Disposed while loading: do not leak.
        lm.close();
        throw new Error("HandLandmarker dibatalkan");
      }
      instance = lm;
      activeDelegate = delegate;
      lastTimestamp = -1;
      return lm;
    })
    .finally(() => {
      if (loading === p) loading = null;
    });
  loading = p;
  return p;
}

export interface DetectResult {
  landmarks: NormalizedLandmark[][];
}

/** Runs detection for the current video frame with a strictly monotonic timestamp. */
export function detectHands(video: HTMLVideoElement, nowMs: number): DetectResult | null {
  if (!instance) return null;
  if (video.readyState < 2 || video.videoWidth === 0) return null;
  // Normalize to integer ms before comparing so sub-ms deltas remain strictly monotonic in MediaPipe.
  const floored = Number.isFinite(nowMs) ? Math.floor(nowMs) : lastTimestamp + 1;
  const ts = Math.max(0, floored <= lastTimestamp ? lastTimestamp + 1 : floored);
  lastTimestamp = ts;
  try {
    const res = instance.detectForVideo(video, ts);
    return { landmarks: res.landmarks };
  } catch {
    return null;
  }
}

export function disposeHandLandmarker() {
  generation += 1;
  loading = null;
  if (instance) {
    try {
      instance.close();
    } catch {
      /* already closed */
    }
  }
  instance = null;
  activeDelegate = null;
  lastTimestamp = -1;
}
