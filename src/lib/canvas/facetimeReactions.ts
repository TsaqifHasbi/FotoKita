import type { HandsFrameAnalysis } from "@/lib/vision/handGesture";
import type { FaceTimeReactionId } from "@/types/photobooth";

export interface ReactionMeta {
  id: FaceTimeReactionId;
  label: string;
  gestureHint: string;
  accentColor: string;
}

export const FACETIME_REACTIONS: ReadonlyArray<ReactionMeta> = [
  { id: "hearts", label: "Hati", gestureHint: "Hati 2 tangan", accentColor: "#ff2d55" },
  { id: "balloons", label: "Balon", gestureHint: "1 tangan Peace", accentColor: "#007aff" },
  { id: "confetti", label: "Konfeti", gestureHint: "2 tangan Peace", accentColor: "#ff9500" },
  { id: "thumbs-up", label: "Jempol Naik", gestureHint: "1 jempol naik", accentColor: "#0a84ff" },
  { id: "fireworks", label: "Kembang Api", gestureHint: "2 jempol naik", accentColor: "#ffd60a" },
  { id: "thumbs-down", label: "Jempol Turun", gestureHint: "1 jempol turun", accentColor: "#64748b" },
  { id: "rain", label: "Hujan Badai", gestureHint: "2 jempol turun", accentColor: "#38bdf8" },
  { id: "lasers", label: "Sinar Laser", gestureHint: "2 tangan Rock On", accentColor: "#00f5d4" },
];

export const FACETIME_REACTION_LABEL: Record<FaceTimeReactionId, string> = Object.fromEntries(
  FACETIME_REACTIONS.map((r) => [r.id, r.label]),
) as Record<FaceTimeReactionId, string>;

const DURATION_MS: Record<FaceTimeReactionId, number> = {
  hearts: 3300,
  "thumbs-up": 2500,
  "thumbs-down": 2500,
  balloons: 4100,
  confetti: 3700,
  fireworks: 3900,
  rain: 4100,
  lasers: 3500,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Spring pop curve (0 -> 1.15 -> 0.97 -> 1.0) matching iOS reaction bubbles. */
function springPop(t: number): number {
  const u = clamp01(t);
  return 1 - Math.exp(-6.5 * u) * Math.cos(11 * u);
}

interface ActiveReactionInstance {
  id: FaceTimeReactionId;
  startedAt: number;
  durationMs: number;
  anchorX: number;
  anchorY: number;
  seed: number;
}

const APPLE_PALETTE = [
  "#ff3b30",
  "#007aff",
  "#ffcc00",
  "#34c759",
  "#ff2d55",
  "#af52de",
  "#5ac8fa",
  "#ff9500",
];

function drawGlossyHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  tiltRad: number,
  color: string,
  alpha: number,
) {
  if (alpha <= 0.01 || size <= 1) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);
  const s = size * 0.5;

  ctx.beginPath();
  ctx.moveTo(0, s * 0.82);
  ctx.bezierCurveTo(-s * 1.18, s * 0.14, -s * 1.08, -s * 0.86, -s * 0.48, -s * 0.86);
  ctx.bezierCurveTo(-s * 0.16, -s * 0.86, -s * 0.02, -s * 0.58, 0, -s * 0.42);
  ctx.bezierCurveTo(s * 0.02, -s * 0.58, s * 0.16, -s * 0.86, s * 0.48, -s * 0.86);
  ctx.bezierCurveTo(s * 1.08, -s * 0.86, s * 1.18, s * 0.14, 0, s * 0.82);
  ctx.closePath();

  const grad = ctx.createRadialGradient(-s * 0.28, -s * 0.36, s * 0.08, 0, 0, s * 1.15);
  grad.addColorStop(0, "#ff8fa3");
  grad.addColorStop(0.38, color);
  grad.addColorStop(1, "#9f1239");
  ctx.fillStyle = grad;
  ctx.shadowColor = "rgba(225, 29, 72, 0.35)";
  ctx.shadowBlur = size * 0.25;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Specular iOS 3D highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
  ctx.beginPath();
  ctx.ellipse(-s * 0.42, -s * 0.46, s * 0.2, s * 0.1, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBalloon3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  swayPhase: number,
  alpha: number,
) {
  if (alpha <= 0.01 || radius <= 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  const rx = radius * 0.86;
  const ry = radius * 1.04;

  // Wavy string hanging beneath balloon
  ctx.beginPath();
  ctx.moveTo(0, ry + radius * 0.12);
  const strLen = radius * 1.65;
  const w1 = Math.sin(swayPhase) * radius * 0.28;
  const w2 = Math.cos(swayPhase * 1.3) * radius * 0.24;
  ctx.bezierCurveTo(
    w1,
    ry + strLen * 0.36,
    -w2,
    ry + strLen * 0.72,
    w1 * 0.5,
    ry + strLen,
  );
  ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
  ctx.lineWidth = Math.max(1.4, radius * 0.045);
  ctx.lineCap = "round";
  ctx.stroke();

  // Knot
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, ry - 1);
  ctx.lineTo(-radius * 0.12, ry + radius * 0.13);
  ctx.lineTo(radius * 0.12, ry + radius * 0.13);
  ctx.closePath();
  ctx.fill();

  // Plump balloon body
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(-rx * 0.34, -ry * 0.36, rx * 0.08, 0, 0, ry * 1.15);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.22, color);
  grad.addColorStop(0.85, color);
  grad.addColorStop(1, "rgba(15, 23, 42, 0.55)");
  ctx.fillStyle = grad;
  ctx.shadowColor = "rgba(15, 23, 42, 0.24)";
  ctx.shadowBlur = radius * 0.3;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Curved glossy window reflection
  ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
  ctx.beginPath();
  ctx.ellipse(-rx * 0.38, -ry * 0.34, rx * 0.16, ry * 0.28, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawThumbBubble(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
  isUp: boolean,
) {
  const t = elapsed / inst.durationMs;
  const enter = springPop(Math.min(1, elapsed / 380));
  const exit = t > 0.78 ? 1 - clamp01((t - 0.78) / 0.22) : 1;
  const scale = enter * (0.7 + 0.3 * exit);
  const alpha = clamp01(elapsed / 140) * exit;
  if (alpha <= 0.01) return;

  const minDim = Math.min(W, H);
  const bubbleR = Math.max(40, minDim * 0.105);
  const bx = Math.min(W - bubbleR * 1.3, Math.max(bubbleR * 1.3, inst.anchorX * W));
  const driftY = (isUp ? -1 : 1) * minDim * 0.045 * t + Math.sin(elapsed * 0.006) * 5;
  const by =
    Math.min(H - bubbleR * 1.35, Math.max(bubbleR * 1.35, inst.anchorY * H + (isUp ? -bubbleR * 0.85 : bubbleR * 0.75))) +
    driftY;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(bx, by);
  ctx.scale(scale, scale);

  // Radial pop burst lines on entrance
  if (elapsed < 650) {
    const burstP = elapsed / 650;
    const burstAlpha = (1 - burstP) * 0.85;
    ctx.save();
    ctx.globalAlpha = alpha * burstAlpha;
    ctx.strokeStyle = isUp ? "#38bdf8" : "#94a3b8";
    ctx.lineWidth = Math.max(2.5, bubbleR * 0.07);
    ctx.lineCap = "round";
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const r0 = bubbleR * (1.05 + burstP * 0.35);
      const r1 = bubbleR * (1.22 + burstP * 0.58);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Frosted FaceTime reaction bubble + tail
  ctx.shadowColor = "rgba(15, 23, 42, 0.32)";
  ctx.shadowBlur = bubbleR * 0.45;
  ctx.shadowOffsetY = bubbleR * 0.12;
  const bg = ctx.createLinearGradient(-bubbleR, -bubbleR, bubbleR, bubbleR);
  if (isUp) {
    bg.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    bg.addColorStop(1, "rgba(224, 242, 254, 0.94)");
  } else {
    bg.addColorStop(0, "rgba(248, 250, 252, 0.96)");
    bg.addColorStop(1, "rgba(226, 232, 240, 0.94)");
  }
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, bubbleR, 0, Math.PI * 2);
  ctx.fill();

  // Speech bubble tail dot
  ctx.beginPath();
  ctx.arc(-bubbleR * 0.58, isUp ? bubbleR * 0.78 : -bubbleR * 0.78, bubbleR * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.lineWidth = Math.max(2, bubbleR * 0.055);
  ctx.strokeStyle = isUp ? "rgba(14, 165, 233, 0.5)" : "rgba(100, 116, 139, 0.45)";
  ctx.beginPath();
  ctx.arc(0, 0, bubbleR, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp 3D vector Thumb icon inside bubble
  ctx.save();
  if (!isUp) {
    ctx.scale(1, -1);
  }
  const u = bubbleR * 0.48;
  // Cuff
  ctx.fillStyle = isUp ? "#0284c7" : "#475569";
  ctx.beginPath();
  ctx.roundRect(-u * 0.95, -u * 0.12, u * 0.46, u * 1.02, u * 0.14);
  ctx.fill();

  // Fist + raised thumb silhouette
  const handGrad = ctx.createLinearGradient(-u * 0.4, -u, u * 0.9, u * 0.9);
  handGrad.addColorStop(0, "#fde047");
  handGrad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = handGrad;
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = Math.max(1.8, u * 0.08);
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-u * 0.42, -u * 0.08);
  ctx.lineTo(-u * 0.1, -u * 0.85);
  ctx.quadraticCurveTo(u * 0.16, -u * 1.02, u * 0.24, -u * 0.7);
  ctx.lineTo(u * 0.16, -u * 0.16);
  ctx.lineTo(u * 0.78, -u * 0.16);
  ctx.quadraticCurveTo(u * 1.02, -u * 0.14, u * 0.96, u * 0.14);
  ctx.lineTo(u * 0.84, u * 0.72);
  ctx.quadraticCurveTo(u * 0.78, u * 0.9, u * 0.52, u * 0.9);
  ctx.lineTo(-u * 0.42, u * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function renderHeartsEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const rnd = mulberry32(inst.seed);
  const minDim = Math.min(W, H);
  const count = 28;
  const heartColors = ["#ff2d55", "#ff3b30", "#fb7185", "#e11d48", "#ff6482"];

  // Subtle warm rose glow around the hands
  const glowFade = Math.sin(clamp01(elapsed / inst.durationMs) * Math.PI);
  if (glowFade > 0.02) {
    ctx.save();
    const gx = inst.anchorX * W;
    const gy = inst.anchorY * H;
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, minDim * 0.42);
    g.addColorStop(0, `rgba(255, 45, 85, ${(0.22 * glowFade).toFixed(3)})`);
    g.addColorStop(1, "rgba(255, 45, 85, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  for (let i = 0; i < count; i++) {
    const delay = rnd() * 1450;
    const life = 1550 + rnd() * 650;
    const spreadX = (rnd() - 0.5) * minDim * 0.34;
    const spreadY = (rnd() - 0.5) * minDim * 0.1;
    const riseDist = H * (0.42 + rnd() * 0.36);
    const swayAmp = minDim * (0.025 + rnd() * 0.045);
    const swayFreq = 2.2 + rnd() * 2.4;
    const swayPhase = rnd() * Math.PI * 2;
    const baseSize = minDim * (0.055 + rnd() * 0.055);
    const color = heartColors[Math.floor(rnd() * heartColors.length)];

    const local = elapsed - delay;
    if (local <= 0 || local >= life) continue;
    const p = local / life;
    const pop = springPop(Math.min(1, local / 280));
    const fade = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;

    const x = inst.anchorX * W + spreadX * Math.pow(p, 0.7) + Math.sin(p * swayFreq * Math.PI + swayPhase) * swayAmp;
    const y = inst.anchorY * H + spreadY - riseDist * Math.pow(p, 0.88);
    const tilt = Math.cos(p * swayFreq * Math.PI + swayPhase) * 0.26;
    drawGlossyHeart(ctx, x, y, baseSize * pop, tilt, color, fade);
  }
}

function renderBalloonsEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const rnd = mulberry32(inst.seed);
  const minDim = Math.min(W, H);
  const count = 22;

  for (let i = 0; i < count; i++) {
    const delay = rnd() * 1350;
    const life = 2400 + rnd() * 900;
    const depth = 0.55 + (i / count) * 0.65; // back-to-front painter's order
    const x0 = W * (0.06 + rnd() * 0.88);
    const swayAmp = minDim * (0.02 + rnd() * 0.04);
    const swayPhase = rnd() * Math.PI * 2;
    const color = APPLE_PALETTE[Math.floor(rnd() * APPLE_PALETTE.length)];
    const radius = minDim * 0.068 * depth;

    const local = elapsed - delay;
    if (local <= 0 || local >= life) continue;
    const p = local / life;
    const yStart = H + radius * 2.4;
    const yEnd = -radius * 2.8;
    const y = yStart + (yEnd - yStart) * p;
    const x = x0 + Math.sin(p * Math.PI * 2.6 + swayPhase) * swayAmp;
    const fade = p > 0.88 ? 1 - (p - 0.88) / 0.12 : clamp01(local / 180);

    drawBalloon3D(ctx, x, y, radius, color, p * 7 + swayPhase, fade);
  }
}

function renderConfettiEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const rnd = mulberry32(inst.seed);
  const minDim = Math.min(W, H);
  const count = 135;

  for (let i = 0; i < count; i++) {
    const delay = rnd() * 950;
    const life = 2200 + rnd() * 950;
    const x0 = W * rnd();
    const y0 = -minDim * (0.04 + rnd() * 0.18);
    const driftX = (rnd() - 0.5) * W * 0.28;
    const flutterAmp = minDim * (0.015 + rnd() * 0.035);
    const flutterFreq = 3 + rnd() * 4;
    const spinSpeed = (rnd() - 0.5) * 11;
    const flipSpeed = 6 + rnd() * 10;
    const phase = rnd() * Math.PI * 2;
    const shape = i % 3; // 0: ribbon rect, 1: square tile, 2: circle dot
    const w = minDim * (0.016 + rnd() * 0.016);
    const h = shape === 0 ? w * 2.1 : w * 1.15;
    const color = APPLE_PALETTE[Math.floor(rnd() * APPLE_PALETTE.length)];

    const local = elapsed - delay;
    if (local <= 0 || local >= life) continue;
    const p = local / life;
    // Ease-out air resistance fall
    const y = y0 + (H + minDim * 0.28) * (0.72 * p + 0.28 * p * p);
    const x = x0 + driftX * p + Math.sin(p * flutterFreq * Math.PI + phase) * flutterAmp;
    const fade = p > 0.78 ? 1 - (p - 0.78) / 0.22 : 1;
    const flipScale = Math.max(0.18, Math.abs(Math.cos(p * flipSpeed + phase)));

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.rotate(p * spinSpeed + phase);
    ctx.scale(1, flipScale);
    ctx.fillStyle = color;
    if (shape === 2) {
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    }
    ctx.restore();
  }
}

function renderFireworksEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const rnd = mulberry32(inst.seed);
  const minDim = Math.min(W, H);
  const tAll = clamp01(elapsed / inst.durationMs);

  // Subtle night contrast backdrop so glowing sparks pop just like FaceTime
  const nightAlpha = Math.sin(tAll * Math.PI) * 0.32;
  if (nightAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(6, 11, 28, ${nightAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  const bursts = [
    { at: 180, cx: 0.24, cy: 0.3, color: "#ffd60a", alt: "#ff9f0a" },
    { at: 580, cx: 0.76, cy: 0.26, color: "#ff375f", alt: "#ffd60a" },
    { at: 1020, cx: 0.5, cy: 0.22, color: "#64d2ff", alt: "#ffffff" },
    { at: 1520, cx: 0.28, cy: 0.42, color: "#30d158", alt: "#ffd60a" },
    { at: 1960, cx: 0.73, cy: 0.38, color: "#bf5af2", alt: "#64d2ff" },
  ];

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const b of bursts) {
    const bx = b.cx * W;
    const by = b.cy * H;
    const launchStart = Math.max(0, b.at - 320);

    // Ascending rocket trail
    if (elapsed >= launchStart && elapsed < b.at) {
      const lp = (elapsed - launchStart) / Math.max(1, b.at - launchStart);
      const ry = H * 0.92 + (by - H * 0.92) * (1 - Math.pow(1 - lp, 2));
      const grad = ctx.createLinearGradient(bx, ry + minDim * 0.12, bx, ry);
      grad.addColorStop(0, "rgba(255, 214, 10, 0)");
      grad.addColorStop(1, "#fffbeb");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2.5, minDim * 0.006);
      ctx.beginPath();
      ctx.moveTo(bx, ry + minDim * 0.12);
      ctx.lineTo(bx, ry);
      ctx.stroke();
    }

    const dt = elapsed - b.at;
    if (dt < 0 || dt > 1750) continue;
    const p = dt / 1750;

    // Central burst flash halo
    if (p < 0.35) {
      const fp = 1 - p / 0.35;
      const halo = ctx.createRadialGradient(bx, by, 2, bx, by, minDim * 0.26);
      halo.addColorStop(0, `rgba(255, 255, 255, ${(0.75 * fp).toFixed(3)})`);
      halo.addColorStop(0.35, `${b.color}66`);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bx, by, minDim * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }

    const sparkCount = 44;
    for (let s = 0; s < sparkCount; s++) {
      const ang = (s / sparkCount) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
      const speed = minDim * (0.14 + rnd() * 0.2);
      const reach = speed * (1 - Math.pow(1 - p, 2.4));
      const gravity = minDim * 0.16 * p * p;
      const sx = bx + Math.cos(ang) * reach;
      const sy = by + Math.sin(ang) * reach + gravity;
      const prevReach = speed * (1 - Math.pow(1 - Math.max(0, p - 0.07), 2.4));
      const prevGravity = minDim * 0.16 * Math.max(0, p - 0.07) ** 2;
      const px = bx + Math.cos(ang) * prevReach;
      const py = by + Math.sin(ang) * prevReach + prevGravity;

      const fade = p > 0.55 ? 1 - (p - 0.55) / 0.45 : 1;
      const twinkle = p > 0.62 ? 0.55 + 0.45 * Math.sin(dt * 0.045 + s) : 1;
      ctx.globalAlpha = clamp01(fade * twinkle);
      ctx.strokeStyle = s % 3 === 0 ? b.alt : b.color;
      ctx.lineWidth = Math.max(2, minDim * 0.0055 * (1 - p * 0.5));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.3, minDim * 0.004 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function renderRainEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const rnd = mulberry32(inst.seed);
  const minDim = Math.min(W, H);
  const tAll = clamp01(elapsed / inst.durationMs);
  const envFade = tAll < 0.1 ? tAll / 0.1 : tAll > 0.85 ? (1 - tAll) / 0.15 : 1;

  ctx.save();
  // Moody stormy overcast tint
  ctx.fillStyle = `rgba(15, 23, 42, ${(0.32 * envFade).toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);

  // Two brief lightning flashes illuminating the storm clouds (~0.95s and ~2.35s)
  const flash1 = Math.max(0, 1 - Math.abs(elapsed - 950) / 110);
  const flash2 = Math.max(0, 1 - Math.abs(elapsed - 2350) / 130);
  const flash = Math.max(flash1, flash2) * envFade;
  if (flash > 0.05) {
    ctx.fillStyle = `rgba(224, 242, 254, ${(0.36 * flash).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);

    // Crisp lightning bolt under the storm cloud
    const lx = flash1 >= flash2 ? W * 0.34 : W * 0.68;
    ctx.strokeStyle = `rgba(240, 249, 255, ${(0.92 * flash).toFixed(3)})`;
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 18;
    ctx.lineWidth = Math.max(2.5, minDim * 0.007);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lx, H * 0.11);
    ctx.lineTo(lx - minDim * 0.04, H * 0.24);
    ctx.lineTo(lx + minDim * 0.02, H * 0.25);
    ctx.lineTo(lx - minDim * 0.05, H * 0.42);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Falling slanted raindrop streaks
  ctx.strokeStyle = "rgba(186, 230, 253, 0.72)";
  ctx.lineWidth = Math.max(1.4, minDim * 0.003);
  ctx.lineCap = "round";
  const dropCount = 105;
  const slantX = -minDim * 0.032;
  const streakY = minDim * 0.085;

  for (let i = 0; i < dropCount; i++) {
    const xBase = rnd() * (W + minDim * 0.2);
    const speed = 1.35 + rnd() * 0.95;
    const offset = rnd();
    const prog = ((elapsed * 0.001 * speed + offset) % 1);
    const y = prog * (H + streakY) - streakY;
    const x = xBase + slantX * prog * 3;
    ctx.globalAlpha = envFade * (0.4 + (i % 4) * 0.14);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + slantX, y + streakY);
    ctx.stroke();
  }

  // Billowing dark storm clouds across the top edge
  ctx.globalAlpha = envFade * 0.94;
  const cloudDrift = (elapsed * 0.025) % (minDim * 0.4);
  const puffs = 9;
  for (let c = -1; c <= puffs; c++) {
    const cx = (c / puffs) * W + (cloudDrift - minDim * 0.2);
    const cy = H * 0.03 + (c % 2) * minDim * 0.025;
    const r = minDim * (0.13 + (c % 3) * 0.035);
    const cg = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
    cg.addColorStop(0, flash > 0.1 ? "#94a3b8" : "#475569");
    cg.addColorStop(1, "#1e293b");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderLasersEffect(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inst: ActiveReactionInstance,
  elapsed: number,
) {
  const tAll = clamp01(elapsed / inst.durationMs);
  const envFade = tAll < 0.08 ? tAll / 0.08 : tAll > 0.84 ? (1 - tAll) / 0.16 : 1;
  const minDim = Math.min(W, H);

  ctx.save();
  // Club concert dark-violet stage tint
  ctx.fillStyle = `rgba(9, 6, 26, ${(0.34 * envFade).toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = "lighter";

  const laserColors = [
    "#00f5d4",
    "#ff007f",
    "#39ff14",
    "#00bbf9",
    "#c77dff",
    "#00f5d4",
    "#ff007f",
    "#39ff14",
  ];

  // Sweeping laser fan emitters from left-bottom, right-bottom, and upper corners
  const emitters = [
    { ox: 0, oy: H * 0.92, baseAng: -0.62 },
    { ox: W, oy: H * 0.92, baseAng: -Math.PI + 0.62 },
    { ox: W * 0.12, oy: 0, baseAng: 0.95 },
    { ox: W * 0.88, oy: 0, baseAng: Math.PI - 0.95 },
  ];

  const diag = Math.hypot(W, H) * 1.3;
  const sec = elapsed * 0.001;

  emitters.forEach((em, eIdx) => {
    for (let b = 0; b < 3; b++) {
      const color = laserColors[(eIdx * 3 + b) % laserColors.length];
      const sweep = Math.sin(sec * (2.6 + b * 0.7) + eIdx * 1.7 + b) * 0.42;
      const ang = em.baseAng + (b - 1) * 0.18 + sweep;
      const tx = em.ox + Math.cos(ang) * diag;
      const ty = em.oy + Math.sin(ang) * diag;
      const pulse = 0.65 + 0.35 * Math.sin(sec * 14 + eIdx * 2 + b * 3);

      // Wide neon outer aura
      ctx.globalAlpha = envFade * 0.34 * pulse;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(8, minDim * 0.022);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(em.ox, em.oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Medium neon beam
      ctx.globalAlpha = envFade * 0.72 * pulse;
      ctx.lineWidth = Math.max(3.5, minDim * 0.0085);
      ctx.beginPath();
      ctx.moveTo(em.ox, em.oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // White-hot laser core
      ctx.globalAlpha = envFade * 0.95 * pulse;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1.5, minDim * 0.003);
      ctx.beginPath();
      ctx.moveTo(em.ox, em.oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // Emitter lens flare
    const flare = ctx.createRadialGradient(em.ox, em.oy, 2, em.ox, em.oy, minDim * 0.11);
    flare.addColorStop(0, `rgba(255, 255, 255, ${(0.85 * envFade).toFixed(3)})`);
    flare.addColorStop(0.4, `${laserColors[eIdx * 2]}88`);
    flare.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(em.ox, em.oy, minDim * 0.11, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

export class FaceTimeReactionEngine {
  private active: ActiveReactionInstance[] = [];
  private seq = 1;

  trigger(
    id: FaceTimeReactionId,
    anchor?: { x: number; y: number } | null,
    nowMs = typeof performance !== "undefined" ? performance.now() : Date.now(),
  ): void {
    this.prune(nowMs);
    this.seq += 1;
    // Replace existing effect of the exact same type if triggered within 350ms, cap queue to 3
    this.active = this.active
      .filter((inst) => !(inst.id === id && nowMs - inst.startedAt < 350))
      .slice(-2);
    this.active.push({
      id,
      startedAt: nowMs,
      durationMs: DURATION_MS[id],
      anchorX: clamp01(anchor?.x ?? 0.5),
      anchorY: clamp01(anchor?.y ?? 0.55),
      seed: this.seq * 2654435761,
    });
  }

  clear(): void {
    this.active = [];
  }

  private prune(nowMs: number): void {
    if (this.active.length === 0) return;
    this.active = this.active.filter((inst) => nowMs - inst.startedAt < inst.durationMs);
  }

  getActiveId(nowMs: number): FaceTimeReactionId | null {
    this.prune(nowMs);
    return this.active.length > 0 ? this.active[this.active.length - 1].id : null;
  }

  hasActive(nowMs: number): boolean {
    this.prune(nowMs);
    return this.active.length > 0;
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    nowMs: number,
  ): void {
    this.prune(nowMs);
    if (this.active.length === 0 || width <= 2 || height <= 2) return;

    for (const inst of this.active) {
      const elapsed = Math.max(0, nowMs - inst.startedAt);
      switch (inst.id) {
        case "hearts":
          renderHeartsEffect(ctx, width, height, inst, elapsed);
          break;
        case "thumbs-up":
          drawThumbBubble(ctx, width, height, inst, elapsed, true);
          break;
        case "thumbs-down":
          drawThumbBubble(ctx, width, height, inst, elapsed, false);
          break;
        case "balloons":
          renderBalloonsEffect(ctx, width, height, inst, elapsed);
          break;
        case "confetti":
          renderConfettiEffect(ctx, width, height, inst, elapsed);
          break;
        case "fireworks":
          renderFireworksEffect(ctx, width, height, inst, elapsed);
          break;
        case "rain":
          renderRainEffect(ctx, width, height, inst, elapsed);
          break;
        case "lasers":
          renderLasersEffect(ctx, width, height, inst, elapsed);
          break;
      }
    }
  }
}

function isTwoHandReaction(id: FaceTimeReactionId): boolean {
  return (
    id === "hearts" ||
    id === "confetti" ||
    id === "fireworks" ||
    id === "rain" ||
    id === "lasers"
  );
}

/**
 * Temporal gesture recognizer matching iOS FaceTime Reactions:
 * - Two-hand gestures fire fast (~140ms) and smoothly supersede single-hand build-up.
 * - Single-hand gestures wait briefly (~360ms) so raising a second hand upgrades to the 2-hand effect.
 * - Re-arms naturally once hands relax or switch to a different gesture.
 */
export class FaceTimeGestureTracker {
  private candidateId: FaceTimeReactionId | null = null;
  private candidateSince = 0;
  private lockedId: FaceTimeReactionId | null = null;
  private lockedAt = 0;
  private idleSince = 0;

  reset(): void {
    this.candidateId = null;
    this.candidateSince = 0;
    this.lockedId = null;
    this.lockedAt = 0;
    this.idleSince = 0;
  }

  update(
    analysis: HandsFrameAnalysis,
    options: {
      allowPeaceBalloon: boolean;
      mapPoint?: (pt: { x: number; y: number }) => { x: number; y: number };
    },
    nowMs: number,
  ): { reaction: FaceTimeReactionId; anchor: { x: number; y: number } } | null {
    let next: FaceTimeReactionId | null = null;
    let rawAnchor: { x: number; y: number } | null = analysis.primaryAnchor;
    let requiredHoldMs = 360;

    if (analysis.hasTwoHandHeart) {
      next = "hearts";
      rawAnchor = analysis.twoHandHeartAnchor;
      requiredHoldMs = 140;
    } else if (analysis.peaceCount >= 2) {
      next = "confetti";
      requiredHoldMs = 140;
    } else if (analysis.thumbsUpCount >= 2) {
      next = "fireworks";
      requiredHoldMs = 140;
    } else if (analysis.thumbsDownCount >= 2) {
      next = "rain";
      requiredHoldMs = 140;
    } else if (analysis.rockCount >= 2) {
      next = "lasers";
      requiredHoldMs = 140;
    } else if (analysis.peaceCount === 1 && options.allowPeaceBalloon) {
      next = "balloons";
      requiredHoldMs = 340;
    } else if (analysis.thumbsUpCount === 1) {
      next = "thumbs-up";
      requiredHoldMs = 360;
    } else if (analysis.thumbsDownCount === 1) {
      next = "thumbs-down";
      requiredHoldMs = 360;
    } else if (analysis.rockCount === 1) {
      next = "lasers";
      requiredHoldMs = 580;
    }

    if (!next) {
      this.candidateId = null;
      this.candidateSince = 0;
      if (this.idleSince === 0) this.idleSince = nowMs;
      if (this.lockedId && nowMs - this.idleSince >= 320) {
        this.lockedId = null;
      }
      return null;
    }

    this.idleSince = 0;

    if (next !== this.candidateId) {
      this.candidateId = next;
      this.candidateSince = nowMs;
      return null;
    }

    if (nowMs - this.candidateSince < requiredHoldMs) {
      return null;
    }

    // Prevent re-firing the exact same held gesture until hands release or 3.3s cooldown elapses,
    // UNLESS upgrading from a 1-hand reaction to a 2-hand reaction.
    if (this.lockedId === next && nowMs - this.lockedAt < 3300) {
      return null;
    }
    if (
      this.lockedId &&
      this.lockedId !== next &&
      !isTwoHandReaction(next) &&
      nowMs - this.lockedAt < 700
    ) {
      return null;
    }

    this.lockedId = next;
    this.lockedAt = nowMs;
    const basePt = rawAnchor ?? { x: 0.5, y: 0.5 };
    const anchor = options.mapPoint ? options.mapPoint(basePt) : basePt;
    return { reaction: next, anchor };
  }
}

export const studioReactionEngine = new FaceTimeReactionEngine();
export const ldrReactionEngine = new FaceTimeReactionEngine();
