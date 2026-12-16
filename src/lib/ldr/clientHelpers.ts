import { segmentStillImageToPngBlob } from "@/lib/vision/selfieSegmenterService";
import type { LdrSlotTransform } from "@/types/ldr";

export function defaultSlotTransform(
  role: "creator" | "partner",
  captureMode: "cutout" | "split",
): LdrSlotTransform {
  if (captureMode === "split") {
    return {
      scale: 1,
      x: 0,
      y: 0,
      flip: true,
      layerOrder: role === "creator" ? 0 : 1,
    };
  }
  // In cutout mode, offset Person A slightly left and Person B slightly right so both fit side-by-side naturally
  return {
    scale: 0.92,
    x: role === "creator" ? -0.18 : 0.18,
    y: 0.04,
    flip: true,
    layerOrder: role === "creator" ? 0 : 1,
  };
}

export async function uploadLdrImageBlob(
  blob: Blob,
  role: "creator" | "partner" | "bg",
): Promise<{ storagePath: string; mimeType: "image/png" | "image/webp" }> {
  let finalBlob = blob;
  // Convert JPEG or non-PNG/WebP custom backgrounds into PNG/WebP <= 5MB on client before uploading
  if (finalBlob.type !== "image/png" && finalBlob.type !== "image/webp") {
    finalBlob = await convertBlobToWebpOrPng(finalBlob);
  }
  if (finalBlob.size > 5 * 1024 * 1024) {
    finalBlob = await convertBlobToWebpOrPng(finalBlob, 1280, "image/webp");
  }

  const ext = finalBlob.type === "image/webp" ? "webp" : "png";
  const file = new File([finalBlob], `${role}-${Date.now()}.${ext}`, {
    type: finalBlob.type,
  });
  const form = new FormData();
  form.append("file", file);
  form.append("role", role);

  const res = await fetch("/api/ldr/upload", {
    method: "POST",
    body: form,
  });
  const json = (await res.json()) as {
    storagePath?: string;
    mimeType?: "image/png" | "image/webp";
    error?: string;
  };
  if (!res.ok || !json.storagePath || !json.mimeType) {
    throw new Error(json.error || "Gagal mengunggah potongan gambar.");
  }
  return { storagePath: json.storagePath, mimeType: json.mimeType };
}

async function convertBlobToWebpOrPng(
  blob: Blob,
  maxDim = 1400,
  targetMime: "image/png" | "image/webp" = "image/png",
): Promise<Blob> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
      el.src = url;
    });
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(2, Math.round(img.naturalWidth * ratio));
    const h = Math.max(2, Math.round(img.naturalHeight * ratio));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia.");
    ctx.drawImage(img, 0, 0, w, h);
    const out = await new Promise<Blob | null>((resolve) =>
      c.toBlob(resolve, targetMime, 0.9),
    );
    c.width = 0;
    c.height = 0;
    if (!out) throw new Error("Gagal mengonversi gambar.");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function galleryFileToCutoutBlob(
  file: File,
  removeBg: boolean,
): Promise<{ blob: Blob; previewUrl: string }> {
  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("File bukan gambar yang valid."));
      el.src = tempUrl;
    });
    const blob = await segmentStillImageToPngBlob(img, removeBg, 960);
    const previewUrl = URL.createObjectURL(blob);
    return { blob, previewUrl };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

/**
 * Generates a true transparent RGBA PNG demo character cutout so users without a webcam
 * can test real-time Ghost Pose Guide alignment & background theme compositing.
 */
export async function makeLdrDemoCutout(
  role: "creator" | "partner",
  slotIndex: number,
  transparent = true,
): Promise<{ blob: Blob; previewUrl: string }> {
  const W = 720;
  const H = 720;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia.");

  if (!transparent) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, role === "creator" ? "#bae6fd" : "#fbcfe8");
    g.addColorStop(1, role === "creator" ? "#c7d2fe" : "#fde68a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const shirtColors =
    role === "creator"
      ? ["#38bdf8", "#6366f1", "#0ea5e9", "#14b8a6"]
      : ["#f472b6", "#fb7185", "#a855f7", "#f97316"];
  const skin = role === "creator" ? "#fcd9b6" : "#f6caa2";
  const hair = role === "creator" ? "#1e293b" : "#3b1d0c";

  // Shoulders & torso
  ctx.fillStyle = shirtColors[slotIndex % shirtColors.length];
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.94, 195, 220, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Arm reaching inward to form a duo heart pose
  ctx.strokeStyle = skin;
  ctx.lineWidth = 34;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (role === "creator") {
    ctx.moveTo(W * 0.62, H * 0.74);
    ctx.quadraticCurveTo(W * 0.78, H * 0.56, W * 0.68, H * 0.44);
  } else {
    ctx.moveTo(W * 0.38, H * 0.74);
    ctx.quadraticCurveTo(W * 0.22, H * 0.56, W * 0.32, H * 0.44);
  }
  ctx.stroke();

  // Neck & head
  ctx.fillStyle = skin;
  ctx.fillRect(W / 2 - 28, H * 0.5, 56, 66);
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.39, 112, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.35, 118, Math.PI * 0.96, Math.PI * 0.04);
  ctx.fill();

  // Eyes & smile
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(W / 2 - 38, H * 0.39, 10, 0, Math.PI * 2);
  ctx.arc(W / 2 + 38, H * 0.39, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#be123c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.42, 42, 0.16 * Math.PI, 0.84 * Math.PI);
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = "rgba(244, 114, 182, 0.45)";
  ctx.beginPath();
  ctx.arc(W / 2 - 68, H * 0.44, 18, 0, Math.PI * 2);
  ctx.arc(W / 2 + 68, H * 0.44, 18, 0, Math.PI * 2);
  ctx.fill();

  const blob = await new Promise<Blob | null>((resolve) =>
    c.toBlob(resolve, "image/png"),
  );
  c.width = 0;
  c.height = 0;
  if (!blob) throw new Error("Gagal membuat foto demo.");
  return { blob, previewUrl: URL.createObjectURL(blob) };
}

export function getSavedPinGrant(shareToken: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(`ldr-pin-grant:${shareToken}`);
  } catch {
    return null;
  }
}

export function savePinGrant(shareToken: string, grant: string | null) {
  if (typeof window === "undefined") return;
  try {
    const key = `ldr-pin-grant:${shareToken}`;
    if (grant) window.sessionStorage.setItem(key, grant);
    else window.sessionStorage.removeItem(key);
  } catch {
    /* ignore storage restrictions */
  }
}
