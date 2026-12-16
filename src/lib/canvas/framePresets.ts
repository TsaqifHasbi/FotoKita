import type { SlotRect } from "@/types/photobooth";

export interface SolidPreset {
  id: string;
  name: string;
  color: string;
  text: string;
}

export const SOLID_PRESETS: SolidPreset[] = [
  { id: "white", name: "Putih", color: "#ffffff", text: "#334155" },
  { id: "sky", name: "Sky", color: "#dbeafe", text: "#1e3a8a" },
  { id: "baby-blue", name: "Baby Blue", color: "#bfdbfe", text: "#1e40af" },
  { id: "pink", name: "Pink", color: "#fce7f3", text: "#9d174d" },
  { id: "lilac", name: "Lilac", color: "#ede9fe", text: "#5b21b6" },
  { id: "mint", name: "Mint", color: "#d1fae5", text: "#065f46" },
  { id: "butter", name: "Butter", color: "#fef9c3", text: "#854d0e" },
  { id: "peach", name: "Peach", color: "#ffedd5", text: "#9a3412" },
  { id: "black", name: "Hitam", color: "#0f172a", text: "#f8fafc" },
  { id: "navy", name: "Navy", color: "#1e293b", text: "#e0f2fe" },
  { id: "kodak", name: "Kodak", color: "#facc15", text: "#1c1917" },
  { id: "red", name: "Merah", color: "#e11d48", text: "#fff1f2" },
];

export function normalizeHexColor(raw: string): string | null {
  const s = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    const expanded = s
      .split("")
      .map((c) => c + c)
      .join("");
    return `#${expanded.toLowerCase()}`;
  }
  return null;
}

export function autoContrastTextColor(hex: string): string {
  const clean = normalizeHexColor(hex);
  if (!clean) return "#0f172a";
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.34 ? "#0f172a" : "#f8fafc";
}

export interface GradientPreset {
  id: string;
  name: string;
  stops: string[];
  text: string;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: "sunrise", name: "Sunrise", stops: ["#fecdd3", "#fde68a"], text: "#7c2d12" },
  { id: "ocean", name: "Ocean", stops: ["#bae6fd", "#c7d2fe"], text: "#1e3a8a" },
  { id: "cotton", name: "Cotton Candy", stops: ["#fbcfe8", "#bfdbfe"], text: "#701a75" },
  { id: "matcha", name: "Matcha", stops: ["#d9f99d", "#a7f3d0"], text: "#14532d" },
  { id: "dusk", name: "Dusk", stops: ["#312e81", "#be185d"], text: "#ffffff" },
  { id: "midnight", name: "Midnight", stops: ["#0f172a", "#334155"], text: "#e2e8f0" },
];

export type ClubAnthemId =
  | "fcb-blaugrana"
  | "mu-red-devils"
  | "rm-los-blancos"
  | "dr-doom";

export interface PatternPreset {
  id: string;
  name: string;
  bg: string;
  fg: string;
  text: string;
  anthemId?: ClubAnthemId;
  clubTitle?: string;
  logoUrl?: string;
  logoCredit?: { label: string; url: string };
}

export const PATTERN_PRESETS: PatternPreset[] = [
  { id: "pastel-grid", name: "Pastel Grid", bg: "#f0f7ff", fg: "#bfdbfe", text: "#1e3a8a" },
  { id: "polka", name: "Polka Dots", bg: "#fff1f2", fg: "#fda4af", text: "#9f1239" },
  { id: "checker", name: "Y2K Checker", bg: "#ede9fe", fg: "#c4b5fd", text: "#4c1d95" },
  { id: "stripes", name: "Candy Stripes", bg: "#fefce8", fg: "#fbcfe8", text: "#831843" },
  { id: "confetti", name: "Starry Confetti", bg: "#0f172a", fg: "#fde68a", text: "#f8fafc" },
  {
    id: "fcb-blaugrana",
    name: "Barcelona",
    bg: "#004d98",
    fg: "#a50044",
    text: "#fef08a",
    anthemId: "fcb-blaugrana",
    clubTitle: "Barcelona (Blaugrana)",
    logoUrl: "/clubs/fcb-blaugrana.png",
    logoCredit: {
      label: "Barcelona FC icon by Icons8",
      url: "https://icons8.com/icon/21578/barcelona-fc",
    },
  },
  {
    id: "mu-red-devils",
    name: "Man. United",
    bg: "#b91c1c",
    fg: "#facc15",
    text: "#fef9c3",
    anthemId: "mu-red-devils",
    clubTitle: "Manchester United",
    logoUrl: "/clubs/mu-red-devils.png",
    logoCredit: {
      label: "Manchester United icon by Icons8",
      url: "https://icons8.com/icon/21736/manchester-united",
    },
  },
  {
    id: "rm-los-blancos",
    name: "Real Madrid",
    bg: "#f8fafc",
    fg: "#d97706",
    text: "#1e3a8a",
    anthemId: "rm-los-blancos",
    clubTitle: "Real Madrid",
    logoUrl: "/clubs/rm-los-blancos.png",
  },
  {
    id: "dr-doom",
    name: "Dr. Doom",
    bg: "#14532d",
    fg: "#94a3b8",
    text: "#fef08a",
    anthemId: "dr-doom",
    clubTitle: "Dr. Doom (Latveria)",
    logoUrl: "/clubs/dr-doom.png",
  },
];

function drawShieldPath(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, -r * 0.85);
  ctx.lineTo(r * 0.85, -r * 0.85);
  ctx.lineTo(r * 0.85, r * 0.05);
  ctx.quadraticCurveTo(r * 0.8, r * 0.72, 0, r);
  ctx.quadraticCurveTo(-r * 0.8, r * 0.72, -r * 0.85, r * 0.05);
  ctx.closePath();
}

function drawBarcelonaCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  drawShieldPath(ctx, r);
  ctx.fillStyle = "#edbb00";
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.strokeStyle = "#0b132b";
  ctx.stroke();

  ctx.save();
  drawShieldPath(ctx, r * 0.86);
  ctx.clip();

  // Top halves (cross + Catalan-style gold & crimson stripes)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-r, -r, r, r * 0.92);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(-r * 0.14, -r, r * 0.28, r * 0.92);
  ctx.fillRect(-r, -r * 0.56, r, r * 0.24);

  ctx.fillStyle = "#facc15";
  ctx.fillRect(0, -r, r, r * 0.92);
  ctx.fillStyle = "#dc2626";
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(r * (0.08 + i * 0.22), -r, r * 0.1, r * 0.92);
  }

  // Lower Blaugrana stripes
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#004d98" : "#a50044";
    ctx.fillRect(-r + i * r * 0.4, r * 0.02, r * 0.41, r);
  }

  // Gold horizontal ribbon
  ctx.fillStyle = "#edbb00";
  ctx.fillRect(-r, -r * 0.16, r * 2, r * 0.22);
  ctx.fillStyle = "#0f172a";
  ctx.font = `900 ${Math.round(r * 0.22)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FCB", 0, -r * 0.05);

  // Classic ball emblem
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(0, r * 0.48, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawUnitedCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  drawShieldPath(ctx, r);
  ctx.fillStyle = "#facc15";
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  drawShieldPath(ctx, r * 0.82);
  ctx.fillStyle = "#b91c1c";
  ctx.fill();

  // Top gold sash
  ctx.fillStyle = "#facc15";
  ctx.fillRect(-r * 0.68, -r * 0.65, r * 1.36, r * 0.24);
  ctx.fillStyle = "#111827";
  ctx.font = `900 ${Math.round(r * 0.2)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MUFC", 0, -r * 0.53);

  // Golden trident emblem
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.2);
  ctx.lineTo(0, r * 0.62);
  ctx.moveTo(-r * 0.28, r * 0.14);
  ctx.quadraticCurveTo(-r * 0.28, r * 0.34, 0, r * 0.34);
  ctx.quadraticCurveTo(r * 0.28, r * 0.34, r * 0.28, r * 0.14);
  ctx.moveTo(-r * 0.28, r * 0.14);
  ctx.lineTo(-r * 0.28, -r * 0.08);
  ctx.moveTo(r * 0.28, r * 0.14);
  ctx.lineTo(r * 0.28, -r * 0.08);
  ctx.stroke();
  ctx.restore();
}

function drawMadridCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);

  // Crown silhouette above ring
  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.72);
  ctx.lineTo(-r * 0.52, -r * 1.02);
  ctx.lineTo(-r * 0.18, -r * 0.85);
  ctx.lineTo(0, -r * 1.12);
  ctx.lineTo(r * 0.18, -r * 0.85);
  ctx.lineTo(r * 0.52, -r * 1.02);
  ctx.lineTo(r * 0.42, -r * 0.72);
  ctx.closePath();
  ctx.fill();

  // Outer gold medallion
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = "#f59e0b";
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.strokeStyle = "#1e3a8a";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, r * 0.08, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Diagonal royal navy sash
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r * 0.62, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(-Math.PI / 5);
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(-r, -r * 0.12, r * 2, r * 0.34);
  ctx.restore();

  ctx.fillStyle = "#0f172a";
  ctx.font = `900 ${Math.round(r * 0.34)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("RM", 0, r * 0.09);
  ctx.restore();
}

function drawClubImageStamp(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  targetSize: number,
) {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (nw <= 0 || nh <= 0) return;
  const ratio = Math.min(targetSize / nw, targetSize / nh);
  const dw = nw * ratio;
  const dh = nh * ratio;
  ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
}

function stampPlacement(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  drawCrest: (cx: number, cy: number, r: number) => void,
  clubLogo?: HTMLImageElement | null,
  tiltRad = 0,
) {
  ctx.save();
  if (tiltRad !== 0) {
    ctx.translate(x, y);
    ctx.rotate(tiltRad);
    if (clubLogo && clubLogo.naturalWidth > 0) {
      drawClubImageStamp(ctx, clubLogo, 0, 0, size);
    } else {
      drawCrest(0, 0, size * 0.48);
    }
  } else if (clubLogo && clubLogo.naturalWidth > 0) {
    drawClubImageStamp(ctx, clubLogo, x, y, size);
  } else {
    drawCrest(x, y, size * 0.48);
  }
  ctx.restore();
}

function tileClubCrests(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  drawCrest: (cx: number, cy: number, r: number) => void,
  clubLogo?: HTMLImageElement | null,
  slots?: SlotRect[],
  borderInset = 14,
) {
  ctx.save();

  if (slots && slots.length > 0) {
    const minX = Math.min(...slots.map((s) => s.x));
    const maxX = Math.max(...slots.map((s) => s.x + s.w));
    const minY = Math.min(...slots.map((s) => s.y));
    const maxY = Math.max(...slots.map((s) => s.y + s.h));

    const leftSpace = minX - borderInset;
    const rightSpace = W - maxX - borderInset;
    const topSpace = minY - borderInset;
    const topY = borderInset + topSpace / 2;

    const hitsAnySlot = (cx: number, cy: number, halfBox: number) =>
      slots.some(
        (s) =>
          cx + halfBox > s.x - 3 &&
          cx - halfBox < s.x + s.w + 3 &&
          cy + halfBox > s.y - 3 &&
          cy - halfBox < s.y + s.h + 3,
      );

    // Subtle rotated diagonal pattern weave around visible margins & gaps
    ctx.globalAlpha = 0.62;

    // 1. Collect unique row bands & horizontal gaps
    const rowRanges: Array<{ top: number; bottom: number }> = [];
    for (const s of [...slots].sort((a, b) => a.y - b.y)) {
      const prev = rowRanges[rowRanges.length - 1];
      if (!prev || s.y >= prev.bottom - 4) {
        rowRanges.push({ top: s.y, bottom: s.y + s.h });
      } else {
        prev.bottom = Math.max(prev.bottom, s.y + s.h);
      }
    }

    // Horizontal bands: top margin + gaps between rows, alternating X offsets diagonally
    const horizBands: Array<{ y: number; size: number }> = [];
    if (topSpace >= 36) {
      horizBands.push({ y: topY, size: Math.min(36, topSpace - 10) });
    }
    for (let i = 0; i < rowRanges.length - 1; i++) {
      const gap = rowRanges[i + 1].top - rowRanges[i].bottom;
      if (gap >= 32) {
        horizBands.push({
          y: (rowRanges[i].bottom + rowRanges[i + 1].top) / 2,
          size: Math.min(34, gap - 8),
        });
      }
    }

    horizBands.forEach((band, bandIdx) => {
      // Alternate diagonally between 2 off-center crests and centered + wide triad
      const fracXs =
        W > 800
          ? bandIdx % 2 === 0
            ? [0.22, 0.5, 0.78]
            : [0.34, 0.66]
          : bandIdx % 2 === 0
            ? [0.3, 0.7]
            : [0.5];
      for (const fx of fracXs) {
        const cx = W * fx;
        if (!hitsAnySlot(cx, band.y, band.size / 2)) {
          stampPlacement(
            ctx,
            cx,
            band.y,
            band.size,
            drawCrest,
            clubLogo,
            bandIdx % 2 === 0 ? -0.14 : 0.14,
          );
        }
      }
    });

    // 2. Side rails: single clean emblem aligned diagonally mid-slot
    if (leftSpace >= 36 && rightSpace >= 36) {
      const sideSize = Math.min(36, Math.min(leftSpace, rightSpace) - 10);
      const lx = borderInset + leftSpace / 2;
      const rx = W - borderInset - rightSpace / 2;
      rowRanges.forEach((row, rIdx) => {
        const cy = (row.top + row.bottom) / 2;
        if (!hitsAnySlot(lx, cy, sideSize / 2)) {
          stampPlacement(ctx, lx, cy, sideSize, drawCrest, clubLogo, rIdx % 2 === 0 ? -0.15 : 0.15);
        }
        if (!hitsAnySlot(rx, cy, sideSize / 2)) {
          stampPlacement(ctx, rx, cy, sideSize, drawCrest, clubLogo, rIdx % 2 === 0 ? 0.15 : -0.15);
        }
      });
    }

    // 3. Vertical center gap (for 2x2-grid & ldr-split)
    const colRanges: Array<{ left: number; right: number }> = [];
    for (const s of [...slots].sort((a, b) => a.x - b.x)) {
      const prev = colRanges[colRanges.length - 1];
      if (!prev || s.x >= prev.right - 4) {
        colRanges.push({ left: s.x, right: s.x + s.w });
      } else {
        prev.right = Math.max(prev.right, s.x + s.w);
      }
    }
    for (let i = 0; i < colRanges.length - 1; i++) {
      const gapW = colRanges[i + 1].left - colRanges[i].right;
      if (gapW >= 36) {
        const gx = (colRanges[i].right + colRanges[i + 1].left) / 2;
        const vSize = Math.min(34, gapW - 10);
        rowRanges.forEach((row, rIdx) => {
          const cy = (row.top + row.bottom) / 2;
          if (!hitsAnySlot(gx, cy, vSize / 2)) {
            stampPlacement(ctx, gx, cy, vSize, drawCrest, clubLogo, rIdx % 2 === 0 ? 0.12 : -0.12);
          }
        });
      }
    }

    // 4. Two bold hero badges flanking caption/timestamp in footer
    ctx.globalAlpha = 0.98;
    const footerH = H - maxY;
    if (footerH >= 80) {
      const footerY = H - Math.min(72, Math.max(54, footerH * 0.42));
      const cornerX = Math.max(58, minX + 6);
      const badgeSize = Math.min(58, footerH * 0.36);
      stampPlacement(ctx, cornerX, footerY, badgeSize, drawCrest, clubLogo);
      stampPlacement(ctx, W - cornerX, footerY, badgeSize, drawCrest, clubLogo);
    }

    ctx.restore();
    return;
  }

  // Fallback uniform tile when called without slot bounds
  const stepX = 160;
  const stepY = 175;
  ctx.globalAlpha = 0.62;
  for (let row = 0, y = 75; y < H + stepY; row++, y += stepY) {
    for (let x = (row % 2) * (stepX / 2) + 45; x < W + stepX; x += stepX) {
      stampPlacement(ctx, x, y, 48, drawCrest, clubLogo, row % 2 === 0 ? -0.14 : 0.14);
    }
  }
  ctx.restore();
}

export function drawPattern(
  ctx: CanvasRenderingContext2D,
  preset: PatternPreset,
  W: number,
  H: number,
  clubLogo?: HTMLImageElement | null,
  slots?: SlotRect[],
) {
  ctx.save();
  ctx.fillStyle = preset.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = preset.fg;
  ctx.strokeStyle = preset.fg;
  switch (preset.id) {
    case "pastel-grid": {
      ctx.lineWidth = 2;
      const step = 40;
      ctx.beginPath();
      for (let x = 0; x <= W; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = 0; y <= H; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      break;
    }
    case "polka": {
      const step = 56;
      for (let y = 0, row = 0; y < H + step; y += step, row++) {
        for (let x = (row % 2) * (step / 2); x < W + step; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "checker": {
      const s = 44;
      for (let y = 0; y < H; y += s) {
        for (let x = 0; x < W; x += s) {
          if (((x / s) + (y / s)) % 2 === 0) ctx.fillRect(x, y, s, s);
        }
      }
      break;
    }
    case "stripes": {
      ctx.lineWidth = 18;
      ctx.beginPath();
      for (let k = -H; k < W + H; k += 56) {
        ctx.moveTo(k, 0);
        ctx.lineTo(k + H, H);
      }
      ctx.stroke();
      break;
    }
    case "confetti": {
      let seed = 42;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const count = Math.floor((W * H) / 9000);
      for (let i = 0; i < count; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const r = 3 + rnd() * 6;
        ctx.globalAlpha = 0.35 + rnd() * 0.6;
        ctx.beginPath();
        for (let p = 0; p < 10; p++) {
          const ang = (Math.PI / 5) * p - Math.PI / 2;
          const rad = p % 2 === 0 ? r : r * 0.45;
          const px = x + Math.cos(ang) * rad;
          const py = y + Math.sin(ang) * rad;
          if (p === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "fcb-blaugrana": {
      const band = Math.max(96, Math.round(W / 7));
      for (let i = 0, x = 0; x < W; i++, x += band) {
        ctx.fillStyle = i % 2 === 0 ? "#004d98" : "#a50044";
        ctx.fillRect(x, 0, band + 1, H);
      }
      ctx.fillStyle = "rgba(15, 23, 42, 0.2)";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#edbb00";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, W - 14, H - 14);
      tileClubCrests(
        ctx,
        W,
        H,
        (cx, cy, r) => drawBarcelonaCrest(ctx, cx, cy, r),
        clubLogo,
        slots,
        14,
      );
      break;
    }
    case "mu-red-devils": {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(17, 24, 39, 0.25)";
      for (let k = -H; k < W + H; k += 160) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k + 54, 0);
        ctx.lineTo(k + 54 + H, H);
        ctx.lineTo(k + H, H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, W - 14, H - 14);
      tileClubCrests(
        ctx,
        W,
        H,
        (cx, cy, r) => drawUnitedCrest(ctx, cx, cy, r),
        clubLogo,
        slots,
        14,
      );
      break;
    }
    case "rm-los-blancos": {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, W, H);
      // Subtle royal blue & gold diagonal sash accent
      ctx.fillStyle = "rgba(30, 58, 138, 0.08)";
      ctx.beginPath();
      ctx.moveTo(0, H * 0.14);
      ctx.lineTo(W, H * 0.04);
      ctx.lineTo(W, H * 0.12);
      ctx.lineTo(0, H * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, W - 14, H - 14);
      tileClubCrests(
        ctx,
        W,
        H,
        (cx, cy, r) => drawMadridCrest(ctx, cx, cy, r),
        clubLogo,
        slots,
        14,
      );
      break;
    }
    case "dr-doom": {
      ctx.fillStyle = "#14532d";
      ctx.fillRect(0, 0, W, H);
      tileClubCrests(ctx, W, H, () => undefined, clubLogo, slots, 6);
      break;
    }
  }
  ctx.restore();
}

export function findPattern(id: string): PatternPreset {
  return PATTERN_PRESETS.find((p) => p.id === id) ?? PATTERN_PRESETS[0];
}

export function findGradient(id: string): GradientPreset {
  return GRADIENT_PRESETS.find((g) => g.id === id) ?? GRADIENT_PRESETS[0];
}

/** CSS background string for UI swatches. */
export function frameCss(type: "solid" | "gradient" | "pattern", value: string): string {
  if (type === "solid") return value;
  if (type === "gradient") {
    const g = findGradient(value);
    return `linear-gradient(135deg, ${g.stops.join(", ")})`;
  }
  if (value === "fcb-blaugrana") {
    return "linear-gradient(90deg, #004d98 0%, #004d98 50%, #a50044 50%, #a50044 100%)";
  }
  if (value === "mu-red-devils") {
    return "linear-gradient(135deg, #b91c1c 0%, #991b1b 70%, #111827 100%)";
  }
  if (value === "rm-los-blancos") {
    return "linear-gradient(135deg, #ffffff 0%, #f8fafc 75%, #fde68a 100%)";
  }
  if (value === "dr-doom") {
    return "linear-gradient(135deg, #14532d 0%, #166534 62%, #334155 100%)";
  }
  const p = findPattern(value);
  return p.bg;
}
