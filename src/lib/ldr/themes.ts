import type { LdrThemeId } from "@/types/ldr";
import { computeObjectCoverSourceRect, getSourceSize, type DrawableSource } from "@/lib/canvas/cropMath";
import { drawBlurredCover } from "@/lib/canvas/gaussianBlur";

export interface LdrThemeDef {
  id: Exclude<LdrThemeId, "custom">;
  name: string;
  subtitle: string;
  swatch: string;
  defaultFrameColor: string;
  defaultTextColor: string;
}

export const LDR_THEMES: LdrThemeDef[] = [
  {
    id: "cozy-cafe",
    name: "Cozy Cafe",
    subtitle: "Cahaya hangat lampu kafe & jendela sore",
    swatch: "linear-gradient(135deg, #fde68a 0%, #d97706 55%, #78350f 100%)",
    defaultFrameColor: "#fffbeb",
    defaultTextColor: "#78350f",
  },
  {
    id: "sunset-beach",
    name: "Sunset Beach",
    subtitle: "Golden hour pantai & siluet tropis",
    swatch: "linear-gradient(135deg, #fda4af 0%, #fb923c 50%, #312e81 100%)",
    defaultFrameColor: "#fff1f2",
    defaultTextColor: "#881337",
  },
  {
    id: "tokyo-neon",
    name: "Tokyo Neon",
    subtitle: "Lampu neon malam Shibuya & bokeh kota",
    swatch: "linear-gradient(135deg, #0f172a 0%, #6d28d9 52%, #06b6d4 100%)",
    defaultFrameColor: "#0f172a",
    defaultTextColor: "#e0f2fe",
  },
  {
    id: "minimalist-studio",
    name: "Minimalist Studio",
    subtitle: "Backdrop studio foto Korea bersih & lembut",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 55%, #cbd5e1 100%)",
    defaultFrameColor: "#ffffff",
    defaultTextColor: "#1e293b",
  },
  {
    id: "pastel-room",
    name: "Pastel Room",
    subtitle: "Kamar pastel biru-pink cerah & dreamy",
    swatch: "linear-gradient(135deg, #dbeafe 0%, #fce7f3 55%, #ede9fe 100%)",
    defaultFrameColor: "#eff6ff",
    defaultTextColor: "#1e3a8a",
  },
  {
    id: "garden-picnic",
    name: "Garden Picnic",
    subtitle: "Taman hijau cerah & sinar matahari pagi",
    swatch: "linear-gradient(135deg, #fef08a 0%, #86efac 55%, #15803d 100%)",
    defaultFrameColor: "#f0fdf4",
    defaultTextColor: "#14532d",
  },
];

function paintProceduralScene(
  ctx: CanvasRenderingContext2D,
  themeId: Exclude<LdrThemeId, "custom">,
  w: number,
  h: number,
) {
  ctx.save();
  switch (themeId) {
    case "cozy-cafe": {
      const wall = ctx.createLinearGradient(0, 0, w, h);
      wall.addColorStop(0, "#7c3f1d");
      wall.addColorStop(0.55, "#b46939");
      wall.addColorStop(1, "#4a2511");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);

      // Sunlit cafe window on upper-left
      ctx.fillStyle = "rgba(254, 243, 199, 0.28)";
      ctx.fillRect(w * 0.08, h * 0.1, w * 0.34, h * 0.52);
      ctx.strokeStyle = "rgba(120, 53, 15, 0.45)";
      ctx.lineWidth = Math.max(3, w * 0.012);
      ctx.strokeRect(w * 0.08, h * 0.1, w * 0.34, h * 0.52);
      ctx.beginPath();
      ctx.moveTo(w * 0.25, h * 0.1);
      ctx.lineTo(w * 0.25, h * 0.62);
      ctx.moveTo(w * 0.08, h * 0.36);
      ctx.lineTo(w * 0.42, h * 0.36);
      ctx.stroke();

      // Warm pendant lamps & bokeh orbs
      const lampPositions = [
        [w * 0.28, h * 0.18, w * 0.22],
        [w * 0.76, h * 0.22, w * 0.26],
        [w * 0.55, h * 0.32, w * 0.18],
      ];
      for (const [lx, ly, lr] of lampPositions) {
        const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
        glow.addColorStop(0, "rgba(254, 240, 138, 0.85)");
        glow.addColorStop(0.35, "rgba(251, 191, 36, 0.32)");
        glow.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }

      // Wooden counter base
      ctx.fillStyle = "#3b1d0c";
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      break;
    }

    case "sunset-beach": {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#4c1d95");
      sky.addColorStop(0.35, "#f43f5e");
      sky.addColorStop(0.66, "#fb923c");
      sky.addColorStop(0.72, "#fde047");
      sky.addColorStop(0.73, "#0369a1");
      sky.addColorStop(1, "#0f172a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Glowing setting sun
      const sunX = w * 0.5;
      const sunY = h * 0.64;
      const sunR = Math.min(w, h) * 0.22;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 1.9);
      sunGlow.addColorStop(0, "rgba(254, 249, 195, 0.95)");
      sunGlow.addColorStop(0.45, "rgba(251, 146, 60, 0.45)");
      sunGlow.addColorStop(1, "rgba(251, 146, 60, 0)");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, w, h);

      // Shimmering water lines
      ctx.strokeStyle = "rgba(254, 240, 138, 0.45)";
      ctx.lineWidth = Math.max(2, h * 0.006);
      for (let i = 0; i < 6; i++) {
        const wy = h * (0.75 + i * 0.035);
        const span = w * (0.28 - i * 0.03);
        ctx.beginPath();
        ctx.moveTo(sunX - span, wy);
        ctx.lineTo(sunX + span, wy);
        ctx.stroke();
      }
      break;
    }

    case "tokyo-neon": {
      const night = ctx.createLinearGradient(0, 0, w, h);
      night.addColorStop(0, "#090d1f");
      night.addColorStop(0.5, "#1e1b4b");
      night.addColorStop(1, "#0f172a");
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, w, h);

      // Neon vertical signs & ambient glow
      const neons: Array<[number, number, number, string]> = [
        [w * 0.14, h * 0.26, w * 0.34, "rgba(236, 72, 153, 0.55)"],
        [w * 0.86, h * 0.3, w * 0.36, "rgba(34, 211, 238, 0.55)"],
        [w * 0.5, h * 0.18, w * 0.28, "rgba(168, 85, 247, 0.45)"],
      ];
      for (const [nx, ny, nr, col] of neons) {
        const g = ctx.createRadialGradient(nx, ny, 4, nx, ny, nr);
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // Crisp neon bars & bokeh circles
      ctx.strokeStyle = "rgba(244, 114, 182, 0.7)";
      ctx.lineWidth = Math.max(3, w * 0.008);
      ctx.strokeRect(w * 0.06, h * 0.12, w * 0.08, h * 0.32);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
      ctx.strokeRect(w * 0.86, h * 0.14, w * 0.08, h * 0.34);

      const bokehCols = ["#38bdf8", "#f472b6", "#c084fc", "#fde047"];
      for (let i = 0; i < 12; i++) {
        const bx = ((i * 97 + 31) % 100) * 0.01 * w;
        const by = ((i * 53 + 17) % 70) * 0.01 * h + h * 0.1;
        const br = w * (0.025 + (i % 4) * 0.014);
        ctx.fillStyle = bokehCols[i % bokehCols.length];
        ctx.globalAlpha = 0.2;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    case "minimalist-studio": {
      const backdrop = ctx.createLinearGradient(0, 0, w, h);
      backdrop.addColorStop(0, "#f8fafc");
      backdrop.addColorStop(0.55, "#e2e8f0");
      backdrop.addColorStop(1, "#cbd5e1");
      ctx.fillStyle = backdrop;
      ctx.fillRect(0, 0, w, h);

      // Architectural studio arch
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.beginPath();
      const archW = w * 0.72;
      const archX = (w - archW) / 2;
      ctx.arc(w / 2, h * 0.44, archW / 2, Math.PI, 0);
      ctx.lineTo(archX + archW, h);
      ctx.lineTo(archX, h);
      ctx.closePath();
      ctx.fill();

      // Soft studio key-light falloff
      const keyLight = ctx.createRadialGradient(w * 0.35, h * 0.25, 10, w * 0.5, h * 0.5, w * 0.8);
      keyLight.addColorStop(0, "rgba(255,255,255,0.5)");
      keyLight.addColorStop(1, "rgba(100,116,139,0.16)");
      ctx.fillStyle = keyLight;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "pastel-room": {
      const room = ctx.createLinearGradient(0, 0, w, h);
      room.addColorStop(0, "#dbeafe");
      room.addColorStop(0.5, "#f5f3ff");
      room.addColorStop(1, "#fce7f3");
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, w, h);

      // Soft pastel wall grid
      ctx.strokeStyle = "rgba(147, 197, 253, 0.35)";
      ctx.lineWidth = Math.max(1, w * 0.003);
      const step = Math.max(24, Math.round(w / 14));
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Diagonal pastel sunbeam
      ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
      ctx.beginPath();
      ctx.moveTo(w * 0.1, 0);
      ctx.lineTo(w * 0.45, 0);
      ctx.lineTo(w * 0.85, h);
      ctx.lineTo(w * 0.45, h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case "garden-picnic": {
      const meadow = ctx.createLinearGradient(0, 0, 0, h);
      meadow.addColorStop(0, "#e0f2fe");
      meadow.addColorStop(0.38, "#fef9c3");
      meadow.addColorStop(0.68, "#bbf7d0");
      meadow.addColorStop(1, "#4ade80");
      ctx.fillStyle = meadow;
      ctx.fillRect(0, 0, w, h);

      // Golden morning sun flare
      const flare = ctx.createRadialGradient(w * 0.82, h * 0.14, 4, w * 0.82, h * 0.14, w * 0.55);
      flare.addColorStop(0, "rgba(254, 240, 138, 0.9)");
      flare.addColorStop(0.5, "rgba(253, 224, 71, 0.25)");
      flare.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, w, h);

      // Soft botanical canopy bokeh
      const leaves: Array<[number, number, number, string]> = [
        [w * 0.08, h * 0.08, w * 0.2, "#86efac"],
        [w * 0.22, h * 0.04, w * 0.16, "#4ade80"],
        [w * 0.92, h * 0.1, w * 0.2, "#86efac"],
        [w * 0.15, h * 0.92, w * 0.25, "#22c55e"],
        [w * 0.85, h * 0.94, w * 0.26, "#16a34a"],
      ];
      for (const [lx, ly, lr, col] of leaves) {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
  }
  ctx.restore();
}

let themeBuf: HTMLCanvasElement | null = null;

/**
 * Renders an LDR aesthetic theme background (or custom uploaded background image)
 * into `(dx, dy, dw, dh)`, with optional real-time Background Bokeh blur.
 */
export function renderLdrThemeBackground(
  ctx: CanvasRenderingContext2D,
  themeId: LdrThemeId,
  customBg: DrawableSource | null,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  bokehAmount = 0,
) {
  if (themeId === "custom" && customBg) {
    const { w: sw, h: sh } = getSourceSize(customBg);
    if (sw > 0 && sh > 0) {
      if (bokehAmount > 0.5) {
        drawBlurredCover(ctx, customBg, dx, dy, dw, dh, bokehAmount);
      } else {
        const crop = computeObjectCoverSourceRect(sw, sh, dw, dh);
        ctx.drawImage(customBg, crop.sx, crop.sy, crop.sw, crop.sh, dx, dy, dw, dh);
      }
      return;
    }
  }

  const resolvedId: Exclude<LdrThemeId, "custom"> =
    themeId === "custom" ? "pastel-room" : themeId;

  if (bokehAmount > 0.5 && typeof document !== "undefined") {
    if (!themeBuf) themeBuf = document.createElement("canvas");
    const bw = Math.max(120, Math.min(640, Math.round(dw)));
    const bh = Math.max(120, Math.round((bw * dh) / Math.max(1, dw)));
    if (themeBuf.width !== bw || themeBuf.height !== bh) {
      themeBuf.width = bw;
      themeBuf.height = bh;
    }
    const bctx = themeBuf.getContext("2d");
    if (bctx) {
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      paintProceduralScene(bctx, resolvedId, bw, bh);
      drawBlurredCover(ctx, themeBuf, dx, dy, dw, dh, bokehAmount);
      return;
    }
  }

  ctx.save();
  ctx.translate(dx, dy);
  paintProceduralScene(ctx, resolvedId, dw, dh);
  ctx.restore();
}
