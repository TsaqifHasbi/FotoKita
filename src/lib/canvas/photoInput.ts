/** Helpers for gallery uploads and synthetic demo photos. */

const MAX_DIM = 1600;

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("Canvas tidak tersedia"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const out = c.toDataURL("image/jpeg", 0.92);
      c.width = 0;
      c.height = 0;
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("File bukan gambar yang valid"));
    };
    img.src = url;
  });
}

const PALETTES: Array<[string, string, string]> = [
  ["#fbcfe8", "#a5b4fc", "#fef3c7"],
  ["#bae6fd", "#c4b5fd", "#fde68a"],
  ["#bbf7d0", "#7dd3fc", "#fecdd3"],
  ["#fed7aa", "#f9a8d4", "#bfdbfe"],
];

/** Generates a 1280x720 illustrated placeholder photo (a smiling figure) as JPEG data URL. */
export function makeDemoPhoto(index: number): string {
  const W = 1280;
  const H = 720;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  const [a, b, d] = PALETTES[index % PALETTES.length];
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, a);
  bg.addColorStop(1, b);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // soft grid for visible crop/stretch checking
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.fillStyle = d;
  ctx.beginPath();
  ctx.arc(W * 0.8, H * 0.22, 70, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.ellipse(W / 2, H + 40, 260, 250, 0, Math.PI, 0);
  ctx.fill();
  // neck + head
  ctx.fillStyle = "#fcd9b6";
  ctx.fillRect(W / 2 - 34, H * 0.56, 68, 70);
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.44, 130, 0, Math.PI * 2);
  ctx.fill();
  // hair
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.4, 138, Math.PI, 0);
  ctx.fill();
  // face
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(W / 2 - 46, H * 0.43, 12, 0, Math.PI * 2);
  ctx.arc(W / 2 + 46, H * 0.43, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#be123c";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.47, 50, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = "rgba(244,114,182,0.45)";
  ctx.beginPath();
  ctx.arc(W / 2 - 86, H * 0.5, 22, 0, Math.PI * 2);
  ctx.arc(W / 2 + 86, H * 0.5, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(15,23,42,0.55)";
  ctx.font = "700 34px sans-serif";
  ctx.fillText(`DEMO ${index + 1}`, 36, 62);
  const out = c.toDataURL("image/jpeg", 0.9);
  c.width = 0;
  c.height = 0;
  return out;
}

/** Loads one of the 4 admin-only studio demo photos via authenticated API route as JPEG data URL. */
export async function loadAdminDemoPhoto(index: number): Promise<string> {
  const slot = ((index % 4) + 4) % 4;
  const res = await fetch(`/api/admin/demo-photos/${slot}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Foto demo khusus administrator gagal dimuat.");
  }
  const blob = await res.blob();
  const file = new File([blob], `demo-${slot + 1}.jpg`, { type: "image/jpeg" });
  return fileToDataUrl(file);
}
