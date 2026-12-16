import type { FilterId } from "@/types/photobooth";

export interface FilterDef {
  id: FilterId;
  name: string;
  /** CSS gradient used for the swatch in the UI. */
  swatch: string;
  /** Base CSS filter chain (without user brightness/contrast). */
  base: { brightness: number; contrast: number; saturate: number; sepia: number; grayscale: number; hue: number };
  /** Tonal overlays composited after drawing. */
  overlays: Overlay[];
  vignette?: number;
  grain?: number;
}

export interface Overlay {
  color: string;
  mode: GlobalCompositeOperation;
  alpha: number;
}

export const FILTERS: FilterDef[] = [
  {
    id: "original",
    name: "Original",
    swatch: "linear-gradient(135deg,#e2e8f0,#94a3b8)",
    base: { brightness: 100, contrast: 100, saturate: 100, sepia: 0, grayscale: 0, hue: 0 },
    overlays: [],
  },
  {
    id: "korean-glow",
    name: "Soft Korean Glow",
    swatch: "linear-gradient(135deg,#ffe4ec,#ffd1dc)",
    base: { brightness: 108, contrast: 92, saturate: 105, sepia: 0, grayscale: 0, hue: 0 },
    overlays: [
      { color: "#ffd6e0", mode: "soft-light", alpha: 0.35 },
      { color: "#ffffff", mode: "screen", alpha: 0.1 },
    ],
  },
  {
    id: "kodak-warm",
    name: "Film Kodak Warm",
    swatch: "linear-gradient(135deg,#fcd34d,#f97316)",
    base: { brightness: 103, contrast: 108, saturate: 112, sepia: 18, grayscale: 0, hue: -6 },
    overlays: [{ color: "#ff9a3c", mode: "soft-light", alpha: 0.32 }],
    vignette: 0.25,
    grain: 0.06,
  },
  {
    id: "bw-contrast",
    name: "B&W High Contrast",
    swatch: "linear-gradient(135deg,#f8fafc,#0f172a)",
    base: { brightness: 100, contrast: 145, saturate: 100, sepia: 0, grayscale: 100, hue: 0 },
    overlays: [],
    vignette: 0.2,
  },
  {
    id: "y2k-digicam",
    name: "Y2K Digicam",
    swatch: "linear-gradient(135deg,#a5f3fc,#c4b5fd)",
    base: { brightness: 112, contrast: 112, saturate: 125, sepia: 0, grayscale: 0, hue: 8 },
    overlays: [
      { color: "#7dd3fc", mode: "soft-light", alpha: 0.18 },
      { color: "#fff7d6", mode: "overlay", alpha: 0.12 },
    ],
    vignette: 0.18,
    grain: 0.08,
  },
  {
    id: "vintage-sepia",
    name: "Vintage Sepia",
    swatch: "linear-gradient(135deg,#d6b98c,#7c5a35)",
    base: { brightness: 100, contrast: 105, saturate: 90, sepia: 80, grayscale: 0, hue: 0 },
    overlays: [{ color: "#8b5a2b", mode: "soft-light", alpha: 0.22 }],
    vignette: 0.3,
    grain: 0.07,
  },
  {
    id: "cool-matte",
    name: "Cool Matte",
    swatch: "linear-gradient(135deg,#bfdbfe,#64748b)",
    base: { brightness: 102, contrast: 90, saturate: 88, sepia: 0, grayscale: 0, hue: 10 },
    overlays: [
      { color: "#3b82f6", mode: "soft-light", alpha: 0.2 },
      { color: "#cbd5e1", mode: "lighten", alpha: 0.18 },
    ],
  },
  {
    id: "vivid-pop",
    name: "Vivid Pop",
    swatch: "linear-gradient(135deg,#f472b6,#fbbf24,#34d399)",
    base: { brightness: 104, contrast: 118, saturate: 160, sepia: 0, grayscale: 0, hue: 0 },
    overlays: [],
  },
  {
    id: "dreamy-pastel",
    name: "Dreamy Pastel",
    swatch: "linear-gradient(135deg,#e0e7ff,#fbcfe8)",
    base: { brightness: 110, contrast: 88, saturate: 95, sepia: 0, grayscale: 0, hue: -4 },
    overlays: [
      { color: "#c7d2fe", mode: "soft-light", alpha: 0.3 },
      { color: "#fbcfe8", mode: "screen", alpha: 0.12 },
    ],
  },
];

export const FILTER_MAP: Record<FilterId, FilterDef> = Object.fromEntries(
  FILTERS.map((f) => [f.id, f]),
) as Record<FilterId, FilterDef>;

/** Builds the CSS filter string. User brightness/contrast are -40..40 offsets (%). */
export function buildCssFilter(filterId: FilterId, brightness: number, contrast: number): string {
  const f = FILTER_MAP[filterId] ?? FILTER_MAP.original;
  const b = Math.max(10, f.base.brightness + brightness);
  const c = Math.max(10, f.base.contrast + contrast);
  const parts = [`brightness(${b}%)`, `contrast(${c}%)`, `saturate(${f.base.saturate}%)`];
  if (f.base.sepia) parts.push(`sepia(${f.base.sepia}%)`);
  if (f.base.grayscale) parts.push(`grayscale(${f.base.grayscale}%)`);
  if (f.base.hue) parts.push(`hue-rotate(${f.base.hue}deg)`);
  return parts.join(" ");
}

/** Deterministic pseudo-random for stable grain between preview & export. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let grainTile: HTMLCanvasElement | null = null;
function getGrainTile(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (grainTile) return grainTile;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  const rnd = mulberry32(1337);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rnd() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

/** Draws tonal overlays, vignette and grain within the already-clipped rect. */
export function applyFilterOverlays(
  ctx: CanvasRenderingContext2D,
  filterId: FilterId,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const f = FILTER_MAP[filterId] ?? FILTER_MAP.original;
  if (f.overlays.length === 0 && !f.vignette && !f.grain) return;
  ctx.save();
  ctx.filter = "none";
  for (const o of f.overlays) {
    ctx.globalCompositeOperation = o.mode;
    ctx.globalAlpha = o.alpha;
    ctx.fillStyle = o.color;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalCompositeOperation = "source-over";
  if (f.vignette) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${f.vignette})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  if (f.grain) {
    const tile = getGrainTile();
    if (tile) {
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern) {
        ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = f.grain;
        ctx.fillStyle = pattern;
        ctx.fillRect(x, y, w, h);
      }
    }
  }
  ctx.restore();
}
