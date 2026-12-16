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
  index: { tip: 8, dip: 7, pip: 6, mcp: 5 },
  middle: { tip: 12, dip: 11, pip: 10, mcp: 9 },
  ring: { tip: 16, dip: 15, pip: 14, mcp: 13 },
  pinky: { tip: 20, dip: 19, pip: 18, mcp: 17 },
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
 * Wrist-independent bone-chain straightness ratio in [0..1].
 * Straight finger: ~0.82..1.0. Curled/bent finger: ~0.15..0.72.
 * Works at any 360-degree angle and even when the wrist is clipped at the bottom of the frame.
 */
function fingerStraightness(
  landmarks: Landmarks,
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number,
): number {
  const mcp = landmarks[mcpIdx];
  const pip = landmarks[pipIdx];
  const dip = landmarks[dipIdx];
  const tip = landmarks[tipIdx];
  if (!mcp || !pip || !dip || !tip) return 0;
  const chain = dist(mcp, pip) + dist(pip, dip) + dist(dip, tip);
  if (chain < 1e-5) return 0;
  return dist(tip, mcp) / chain;
}

/**
 * Radial + bone-chain finger extension check.
 * Works whether the hand is held straight up, low near the frame edge, tilted, or sideways.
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
  const dip = landmarks[tipIdx - 1];
  if (!tip || !pip || !mcp) return false;

  if (dip) {
    const straight = fingerStraightness(landmarks, mcpIdx, pipIdx, tipIdx - 1, tipIdx);
    if (straight >= 0.78) {
      if (!wrist) return true;
      return dist(tip, wrist) > dist(mcp, wrist) * 1.02;
    }
    if (straight < 0.62) return false;
  }

  if (!wrist) return tip.y < pip.y;

  const dTipWrist = dist(tip, wrist);
  const dPipWrist = dist(pip, wrist);
  const dMcpWrist = dist(mcp, wrist);
  const dTipMcp = dist(tip, mcp);
  const dPipMcp = Math.max(1e-4, dist(pip, mcp));

  return (
    dTipWrist > dPipWrist * 1.05 &&
    dPipWrist > dMcpWrist * 0.92 &&
    dTipMcp > dPipMcp * 1.22
  );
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
 * Peace / V-sign gesture: index and middle clearly extended while ring and pinky are more curled/shorter.
 * Tolerant to casual Peace poses anywhere in frame (side, chin/shoulder level, far 2-person distance,
 * tilted cheek pose, relaxed thumb, or slight tendon-coupled ring finger lift).
 */
export function isPeaceGesture(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const f = FINGER_IDX;

  const idxStraight = fingerStraightness(landmarks, f.index.mcp, f.index.pip, f.index.dip, f.index.tip);
  const midStraight = fingerStraightness(landmarks, f.middle.mcp, f.middle.pip, f.middle.dip, f.middle.tip);
  const ringStraight = fingerStraightness(landmarks, f.ring.mcp, f.ring.pip, f.ring.dip, f.ring.tip);
  const pnkStraight = fingerStraightness(landmarks, f.pinky.mcp, f.pinky.pip, f.pinky.dip, f.pinky.tip);

  // Both index & middle must be genuinely straightened
  if (idxStraight < 0.7 || midStraight < 0.7) return false;

  const idxReach = dist(landmarks[f.index.tip], landmarks[f.index.mcp]);
  const midReach = dist(landmarks[f.middle.tip], landmarks[f.middle.mcp]);
  const ringReach = dist(landmarks[f.ring.tip], landmarks[f.ring.mcp]);
  const pnkReach = dist(landmarks[f.pinky.tip], landmarks[f.pinky.mcp]);
  const minUpReach = Math.min(idxReach, midReach);

  const wrist = landmarks[0];
  const minUpWrist = wrist
    ? Math.min(dist(landmarks[f.index.tip], wrist), dist(landmarks[f.middle.tip], wrist))
    : minUpReach;

  const ringFolded =
    ringStraight < 0.79 ||
    ringReach < minUpReach * 0.72 ||
    (wrist ? dist(landmarks[f.ring.tip], wrist) < minUpWrist * 0.87 : false);

  const pinkyFolded =
    pnkStraight < 0.79 ||
    pnkReach < minUpReach * 0.7 ||
    (wrist ? dist(landmarks[f.pinky.tip], wrist) < minUpWrist * 0.85 : false);

  if (!ringFolded || !pinkyFolded) return false;

  // Reject an open 4/5-finger palm where ring & pinky are both nearly as straight & long as index/middle
  if (ringStraight >= 0.84 && ringReach >= minUpReach * 0.78) return false;
  if (pnkStraight >= 0.84 && pnkReach >= minUpReach * 0.74) return false;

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
