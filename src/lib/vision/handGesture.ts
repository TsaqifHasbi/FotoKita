/**
 * Port of the Python `fotoKitaBlur` hand-gesture logic to TypeScript.
 * Landmarks are MediaPipe normalized coordinates (x→right, y→down, 0..1).
 */

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export type Landmarks = readonly LandmarkPoint[];

export const FINGER_IDX = {
  index: { tip: 8, pip: 6, mcp: 5 },
  middle: { tip: 12, pip: 10, mcp: 9 },
  ring: { tip: 16, pip: 14, mcp: 13 },
  pinky: { tip: 20, pip: 18, mcp: 17 },
} as const;

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

function dist(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Radial + upright finger extension check.
 * Works whether the hand is held straight up, tilted, or sideways (cheek V-pose).
 */
export function isFingerExtended(
  landmarks: Landmarks,
  tipIdx: number,
  pipIdx: number,
  mcpIdx: number,
): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  const mcp = landmarks[mcpIdx];
  if (!tip || !pip || !mcp) return false;
  if (!wrist) return tip.y < pip.y;

  const dTipWrist = dist(tip, wrist);
  const dPipWrist = dist(pip, wrist);
  const dMcpWrist = dist(mcp, wrist);
  const dTipMcp = dist(tip, mcp);
  const dPipMcp = Math.max(1e-4, dist(pip, mcp));

  const radialExtended =
    dTipWrist > dPipWrist * 1.06 &&
    dPipWrist > dMcpWrist * 0.94 &&
    dTipMcp > dPipMcp * 1.2;

  const uprightExtended =
    tip.y < pip.y - 0.015 &&
    pip.y < mcp.y + 0.025 &&
    dTipWrist > dMcpWrist * 1.05;

  return radialExtended || uprightExtended;
}

/**
 * True only when the thumb is stretched OUTWARD away from the palm.
 * Prevents false positives when the thumb folds INWARD across the palm during a Peace sign.
 */
export function isThumbExtended(landmarks: Landmarks): boolean {
  const tip = landmarks[4];
  const ip = landmarks[3];
  const mcp = landmarks[2];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];
  if (!tip || !ip || !mcp) return false;
  if (!indexMcp || !pinkyMcp) {
    return Math.abs(tip.x - mcp.x) > Math.abs(ip.x - mcp.x);
  }

  const palmWidth = Math.max(1e-4, dist(indexMcp, pinkyMcp));
  const dTipPinky = dist(tip, pinkyMcp);
  const dIpPinky = dist(ip, pinkyMcp);
  const dMcpPinky = dist(mcp, pinkyMcp);
  const dTipIndex = dist(tip, indexMcp);

  return (
    dTipPinky > dIpPinky * 1.08 &&
    dTipPinky > dMcpPinky * 1.12 &&
    dTipIndex > palmWidth * 0.62
  );
}

function fingerStates(landmarks: Landmarks) {
  const f = FINGER_IDX;
  return {
    index: isFingerExtended(landmarks, f.index.tip, f.index.pip, f.index.mcp),
    middle: isFingerExtended(landmarks, f.middle.tip, f.middle.pip, f.middle.mcp),
    ring: isFingerExtended(landmarks, f.ring.tip, f.ring.pip, f.ring.mcp),
    pinky: isFingerExtended(landmarks, f.pinky.tip, f.pinky.pip, f.pinky.mcp),
    thumb: isThumbExtended(landmarks),
  };
}

/**
 * Peace / V-sign gesture: index and middle clearly extended while ring and pinky are curled.
 * Accepts natural Peace poses whether the thumb is folded across the palm or resting gently beside the index base.
 */
export function isPeaceGesture(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const s = fingerStates(landmarks);
  if (!s.index || !s.middle || s.ring || s.pinky) return false;

  const wrist = landmarks[0];
  const indexTip = landmarks[FINGER_IDX.index.tip];
  const middleTip = landmarks[FINGER_IDX.middle.tip];
  const ringTip = landmarks[FINGER_IDX.ring.tip];
  const pinkyTip = landmarks[FINGER_IDX.pinky.tip];
  if (!wrist || !indexTip || !middleTip || !ringTip || !pinkyTip) return true;

  const minUp = Math.min(dist(indexTip, wrist), dist(middleTip, wrist));
  const maxDown = Math.max(dist(ringTip, wrist), dist(pinkyTip, wrist));
  if (minUp <= maxDown * 1.1) return false;

  // Reject only if thumb is splayed out wider than an open palm ("3" count)
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];
  if (thumbTip && indexMcp && pinkyMcp) {
    const palmWidth = Math.max(1e-4, dist(indexMcp, pinkyMcp));
    const splayedWide =
      dist(thumbTip, pinkyMcp) > palmWidth * 1.75 &&
      dist(thumbTip, indexMcp) > palmWidth * 0.95;
    if (splayedWide) return false;
  }

  return true;
}

/** Open palm: all four fingers and the thumb extended. */
export function isOpenPalm(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const s = fingerStates(landmarks);
  return s.index && s.middle && s.ring && s.pinky && s.thumb;
}

/** Finger curled into the palm: tip is not farther from the wrist than the PIP joint. */
function isFingerCurled(landmarks: Landmarks, tipIdx: number, pipIdx: number): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  if (!wrist || !tip || !pip) return false;
  return dist(tip, wrist) < dist(pip, wrist) * 1.05;
}

/** Thumbs up: thumb pointing up while the four fingers are curled. */
export function isThumbsUp(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const tip = landmarks[4];
  const ip = landmarks[3];
  const mcp = landmarks[2];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const topKnuckleY = Math.min(indexMcp.y, indexPip.y);
  const thumbUp =
    tip.y < ip.y &&
    ip.y < mcp.y &&
    mcp.y - tip.y > 0.09 &&
    tip.y < topKnuckleY - 0.03;
  if (!thumbUp) return false;
  const f = FINGER_IDX;
  return (
    isFingerCurled(landmarks, f.index.tip, f.index.pip) &&
    isFingerCurled(landmarks, f.middle.tip, f.middle.pip) &&
    isFingerCurled(landmarks, f.ring.tip, f.ring.pip) &&
    isFingerCurled(landmarks, f.pinky.tip, f.pinky.pip)
  );
}

/** Fist: every finger and the thumb folded in. */
export function isFist(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const s = fingerStates(landmarks);
  if (s.index || s.middle || s.ring || s.pinky || s.thumb) return false;
  const wrist = landmarks[0];
  const f = FINGER_IDX;
  return [f.index, f.middle, f.ring, f.pinky].every(
    (fi) => dist(landmarks[fi.tip], wrist) < dist(landmarks[fi.mcp], wrist) * 1.35,
  );
}

/** Mirrors x so overlay lines up with a horizontally flipped video. */
export function mirrorLandmarks(landmarks: Landmarks): LandmarkPoint[] {
  return landmarks.map((lm) => ({ ...lm, x: 1 - lm.x }));
}

/** Draws 21 joints and the skeleton lines on a canvas. */
export function drawHandLandmarks(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmarks,
  width: number,
  height: number,
): void {
  if (landmarks.length < 21) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, width / 280);
  ctx.strokeStyle = "rgba(52, 211, 153, 0.95)";
  ctx.shadowColor = "rgba(56, 189, 248, 0.8)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(landmarks[a].x * width, landmarks[a].y * height);
    ctx.lineTo(landmarks[b].x * width, landmarks[b].y * height);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  const base = Math.max(3, width / 160);
  landmarks.forEach((lm, i) => {
    const tip = FINGERTIPS.has(i);
    ctx.beginPath();
    ctx.arc(lm.x * width, lm.y * height, tip ? base * 1.5 : base, 0, Math.PI * 2);
    ctx.fillStyle = tip ? "#f472b6" : "#38bdf8";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  });
  ctx.restore();
}

export type GestureName = "peace" | "open-palm" | "thumbs-up" | "fist" | "none";

export function classifyHand(landmarks: Landmarks): GestureName {
  if (isPeaceGesture(landmarks)) return "peace";
  if (isThumbsUp(landmarks)) return "thumbs-up";
  if (isOpenPalm(landmarks)) return "open-palm";
  if (isFist(landmarks)) return "fist";
  return "none";
}

export interface HandsFrameAnalysis {
  handCount: number;
  hasPeace: boolean;
  hasOpenPalm: boolean;
  hasThumbsUp: boolean;
  hasFist: boolean;
  primaryGesture: GestureName;
  perHandGestures: GestureName[];
}

const PRIORITY: GestureName[] = ["peace", "thumbs-up", "fist", "open-palm", "none"];

export function analyzeHandsFrame(hands: ReadonlyArray<Landmarks>): HandsFrameAnalysis {
  const perHandGestures = hands.map(classifyHand);
  const primaryGesture = PRIORITY.find((g) => perHandGestures.includes(g)) ?? "none";
  return {
    handCount: hands.length,
    hasPeace: perHandGestures.includes("peace"),
    hasOpenPalm: perHandGestures.includes("open-palm"),
    hasThumbsUp: perHandGestures.includes("thumbs-up"),
    hasFist: perHandGestures.includes("fist"),
    primaryGesture,
    perHandGestures,
  };
}
