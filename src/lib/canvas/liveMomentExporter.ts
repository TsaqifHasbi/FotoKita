import { computeObjectCoverSourceRect, getSourceSize, type DrawableSource } from "./cropMath";
import { encodeAnimatedGif89a } from "./gifEncoder";

export interface LiveMomentExportInput {
  sources: DrawableSource[];
  accentBg: string;
  caption: string;
  format: "gif" | "webm";
  filenameBase: string;
}

export interface StripCycleExportInput {
  /** Renders step `stepIdx` (out of `frameCount`) onto the supplied canvas at `scale`. */
  renderStep: (canvas: HTMLCanvasElement, stepIdx: number, scale: number) => Promise<void>;
  baseWidth: number;
  baseHeight: number;
  frameCount: number;
  format: "gif" | "webm";
  filenameBase: string;
  delayMs?: number;
}

function isLightHexColor(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

function drawSlideFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: DrawableSource,
  zoom: number,
  accentBg: string,
  caption: string,
  slideIdx: number,
  totalSlides: number,
) {
  ctx.fillStyle = accentBg || "#0f172a";
  ctx.fillRect(0, 0, w, h);

  const pad = Math.round(w * 0.065);
  const footerH = Math.round(h * 0.14);
  const boxW = w - pad * 2;
  const boxH = h - pad - footerH;

  const { w: sw, h: sh } = getSourceSize(source);
  if (sw > 0 && sh > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, boxH, 18);
    ctx.clip();

    const crop = computeObjectCoverSourceRect(sw, sh, boxW, boxH);
    const zw = boxW * zoom;
    const zh = boxH * zoom;
    const zx = pad - (zw - boxW) / 2;
    const zy = pad - (zh - boxH) / 2;
    ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, zx, zy, zw, zh);
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = isLightHexColor(accentBg) ? "#0f172a" : "#f8fafc";
  ctx.font = `800 ${Math.round(w * 0.046)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(caption.trim() || "FotoKita Live Moment", w / 2, h - footerH * 0.46);

  // Slide progress dots
  const dotGap = 14;
  const startX = w / 2 - ((totalSlides - 1) * dotGap) / 2;
  for (let i = 0; i < totalSlides; i++) {
    ctx.globalAlpha = i === slideIdx ? 0.95 : 0.3;
    ctx.beginPath();
    ctx.arc(startX + i * dotGap, h - footerH * 0.18, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function pickWebmMime(): string {
  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

export async function exportLiveMoment(input: LiveMomentExportInput): Promise<void> {
  if (input.sources.length === 0) {
    throw new Error("Belum ada slot foto untuk diekspor sebagai Live Moment.");
  }

  const W = 540;
  const H = 680;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: input.format === "gif" });
  if (!ctx) throw new Error("Canvas 2D tidak tersedia.");

  if (input.format === "gif") {
    const frames: ImageData[] = [];
    const subFramesPerSlide = 3;
    input.sources.forEach((src, sIdx) => {
      for (let k = 0; k < subFramesPerSlide; k++) {
        const zoom = 1 + k * 0.025;
        drawSlideFrame(ctx, W, H, src, zoom, input.accentBg, input.caption, sIdx, input.sources.length);
        frames.push(ctx.getImageData(0, 0, W, H));
      }
    });
    const gifBlob = encodeAnimatedGif89a(frames, 260);
    canvas.width = 0;
    canvas.height = 0;
    triggerDownload(gifBlob, `${input.filenameBase}.gif`);
    return;
  }

  if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
    // Fallback to GIF if browser lacks MediaRecorder WebM support
    canvas.width = 0;
    return exportLiveMoment({ ...input, format: "gif" });
  }

  const supportedMime = pickWebmMime();
  let stream: MediaStream;
  try {
    stream = canvas.captureStream(30);
  } catch {
    canvas.width = 0;
    canvas.height = 0;
    return exportLiveMoment({ ...input, format: "gif" });
  }
  const recorder = supportedMime
    ? new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 2_500_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("Gagal merekam video WebM."));
  });

  recorder.start();
  const msPerSlide = 850;
  const totalMs = input.sources.length * msPerSlide;
  const start = performance.now();

  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsed = performance.now() - start;
      const slideIdx = Math.min(
        input.sources.length - 1,
        Math.floor(elapsed / msPerSlide),
      );
      const localProgress = (elapsed % msPerSlide) / msPerSlide;
      const zoom = 1 + localProgress * 0.06;
      drawSlideFrame(
        ctx,
        W,
        H,
        input.sources[slideIdx],
        zoom,
        input.accentBg,
        input.caption,
        slideIdx,
        input.sources.length,
      );
      if (elapsed < totalMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    step();
  });

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  const webmBlob = await done;
  canvas.width = 0;
  canvas.height = 0;
  triggerDownload(webmBlob, `${input.filenameBase}.webm`);
}

/**
 * Exports the complete photobooth strip card (frame, caption, stickers, watermark)
 * while cycling the photos inside its slots across steps as GIF or WebM.
 */
export async function exportStripCycleMoment(input: StripCycleExportInput): Promise<void> {
  const stepCount = Math.max(2, input.frameCount);
  const maxDim = Math.max(input.baseWidth, input.baseHeight, 1);
  // Scale strip cleanly to <= 960px max dimension so GIF/WebM stays crisp and fast to encode.
  const scale = Math.min(0.65, 960 / maxDim);
  const W = Math.max(2, Math.round(input.baseWidth * scale));
  const H = Math.max(2, Math.round(input.baseHeight * scale));

  const workCanvas = document.createElement("canvas");
  workCanvas.width = W;
  workCanvas.height = H;
  const ctx = workCanvas.getContext("2d", { willReadFrequently: input.format === "gif" });
  if (!ctx) throw new Error("Canvas 2D tidak tersedia.");

  // Pre-render every cycle step once so both GIF and WebM playback run smoothly with zero stutter.
  const stepBitmaps: ImageData[] = [];
  for (let s = 0; s < stepCount; s++) {
    await input.renderStep(workCanvas, s, scale);
    stepBitmaps.push(ctx.getImageData(0, 0, W, H));
  }

  if (input.format === "gif") {
    const blob = encodeAnimatedGif89a(stepBitmaps, input.delayMs ?? 480);
    workCanvas.width = 0;
    workCanvas.height = 0;
    triggerDownload(blob, `${input.filenameBase}-strip-cycle.gif`);
    return;
  }

  if (typeof MediaRecorder === "undefined" || typeof workCanvas.captureStream !== "function") {
    const blob = encodeAnimatedGif89a(stepBitmaps, input.delayMs ?? 480);
    workCanvas.width = 0;
    workCanvas.height = 0;
    triggerDownload(blob, `${input.filenameBase}-strip-cycle.gif`);
    return;
  }

  const supportedMime = pickWebmMime();
  let stream: MediaStream;
  try {
    stream = workCanvas.captureStream(30);
  } catch {
    const blob = encodeAnimatedGif89a(stepBitmaps, input.delayMs ?? 480);
    workCanvas.width = 0;
    workCanvas.height = 0;
    triggerDownload(blob, `${input.filenameBase}-strip-cycle.gif`);
    return;
  }
  const recorder = supportedMime
    ? new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 2_800_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("Gagal merekam strip WebM."));
  });

  recorder.start();
  const msPerStep = input.delayMs ?? 520;
  const loopRepeats = 2;
  const totalMs = stepCount * loopRepeats * msPerStep;
  const start = performance.now();
  let lastPainted = -1;

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = performance.now() - start;
      const stepIdx = Math.floor(elapsed / msPerStep) % stepCount;
      if (stepIdx !== lastPainted) {
        ctx.putImageData(stepBitmaps[stepIdx], 0, 0);
        lastPainted = stepIdx;
      }
      if (elapsed < totalMs) {
        requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };
    tick();
  });

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  const webmBlob = await done;
  workCanvas.width = 0;
  workCanvas.height = 0;
  triggerDownload(webmBlob, `${input.filenameBase}-strip-cycle.webm`);
}
