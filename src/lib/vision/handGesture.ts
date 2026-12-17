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

function palmRefSize(landmarks: Landmarks): number {
  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];
  const d1 = wrist && middleMcp ? dist(wrist, middleMcp) : 0.1;
  const d2 = indexMcp && pinkyMcp ? dist(indexMcp, pinkyMcp) : 0.08;
  return Math.max(0.035, d1, d2);
}

/** Finger curled into the palm: bone-chain bent or tip close to wrist/knuckle. */
function isFingerCurled(landmarks: Landmarks, tipIdx: number, pipIdx: number, mcpIdx: number): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  const dip = landmarks[tipIdx - 1];
  const mcp = landmarks[mcpIdx];
  if (!tip || !pip || !mcp) return false;
  if (dip) {
    const straight = fingerStraightness(landmarks, mcpIdx, pipIdx, tipIdx - 1, tipIdx);
    if (straight < 0.72) return true;
    if (straight >= 0.84) return false;
  }
  if (!wrist) return dist(tip, mcp) < dist(pip, mcp) * 1.18;
  return dist(tip, wrist) < dist(pip, wrist) * 1.08;
}

function areFourFingersCurled(landmarks: Landmarks): boolean {
  const f = FINGER_IDX;
  return (
    isFingerCurled(landmarks, f.index.tip, f.index.pip, f.index.mcp) &&
    isFingerCurled(landmarks, f.middle.tip, f.middle.pip, f.middle.mcp) &&
    isFingerCurled(landmarks, f.ring.tip, f.ring.pip, f.ring.mcp) &&
    isFingerCurled(landmarks, f.pinky.tip, f.pinky.pip, f.pinky.mcp)
  );
}

/** Thumbs up (scale-invariant): thumb pointing up while the four fingers are curled. */
export function isThumbsUp(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const tip = landmarks[4];
  const ip = landmarks[3];
  const mcp = landmarks[2];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];
  if (!tip || !ip || !mcp || !indexMcp || !pinkyMcp) return false;

  const palm = palmRefSize(landmarks);
  const topKnuckleY = Math.min(indexMcp.y, pinkyMcp.y);
  const thumbUp =
    tip.y < ip.y - palm * 0.06 &&
    ip.y <= mcp.y + palm * 0.05 &&
    mcp.y - tip.y > palm * 0.34 &&
    tip.y < topKnuckleY - palm * 0.05;
  if (!thumbUp) return false;
  return areFourFingersCurled(landmarks);
}

/** Thumbs down (scale-invariant): thumb pointing down while the four fingers are curled. */
export function isThumbsDown(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const tip = landmarks[4];
  const ip = landmarks[3];
  const mcp = landmarks[2];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];
  if (!tip || !ip || !mcp || !indexMcp || !pinkyMcp) return false;

  const palm = palmRefSize(landmarks);
  const bottomKnuckleY = Math.max(indexMcp.y, pinkyMcp.y);
  const thumbDown =
    tip.y > ip.y + palm * 0.06 &&
    ip.y >= mcp.y - palm * 0.05 &&
    tip.y - mcp.y > palm * 0.34 &&
    tip.y > bottomKnuckleY + palm * 0.04;
  if (!thumbDown) return false;
  return areFourFingersCurled(landmarks);
}

/**
 * Rock-On / Metal Horns ("rock"): index and pinky extended while middle and ring are curled.
 * Used for iPhone FaceTime Laser Beams reaction.
 */
export function isRockGesture(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const f = FINGER_IDX;
  const idxStraight = fingerStraightness(landmarks, f.index.mcp, f.index.pip, f.index.dip, f.index.tip);
  const midStraight = fingerStraightness(landmarks, f.middle.mcp, f.middle.pip, f.middle.dip, f.middle.tip);
  const ringStraight = fingerStraightness(landmarks, f.ring.mcp, f.ring.pip, f.ring.dip, f.ring.tip);
  const pnkStraight = fingerStraightness(landmarks, f.pinky.mcp, f.pinky.pip, f.pinky.dip, f.pinky.tip);

  if (idxStraight < 0.68 || pnkStraight < 0.65) return false;

  const idxReach = dist(landmarks[f.index.tip], landmarks[f.index.mcp]);
  const midReach = dist(landmarks[f.middle.tip], landmarks[f.middle.mcp]);
  const ringReach = dist(landmarks[f.ring.tip], landmarks[f.ring.mcp]);
  const pnkReach = dist(landmarks[f.pinky.tip], landmarks[f.pinky.mcp]);
  const refReach = Math.min(idxReach, pnkReach);

  const midFolded = midStraight < 0.75 || midReach < refReach * 0.78;
  const ringFolded = ringStraight < 0.75 || ringReach < refReach * 0.78;
  if (!midFolded || !ringFolded) return false;
  if (midStraight >= 0.83 && ringStraight >= 0.83) return false;

  return true;
}

/**
 * Detects a two-hand heart shape (both index tips arching together at top,
 * both thumb tips meeting at the bottom point) and returns the normalized center anchor.
 */
export function detectTwoHandHeart(
  hands: ReadonlyArray<Landmarks>,
): { x: number; y: number } | null {
  if (hands.length < 2) return null;
  for (let i = 0; i < hands.length; i++) {
    for (let j = i + 1; j < hands.length; j++) {
      const a = hands[i];
      const b = hands[j];
      if (a.length < 21 || b.length < 21) continue;

      const avgPalm = (palmRefSize(a) + palmRefSize(b)) * 0.5;
      // Distinct left/right hands
      if (dist(a[0], b[0]) < avgPalm * 0.35) continue;

      const indexTipsDist = Math.min(dist(a[8], b[8]), dist(a[12], b[12]));
      const thumbTipsDist = dist(a[4], b[4]);
      if (indexTipsDist > avgPalm * 1.45 || thumbTipsDist > avgPalm * 1.45) continue;

      const topArchY = Math.min((a[6].y + b[6].y) * 0.5, (a[8].y + b[8].y) * 0.5);
      const bottomPointY = (a[4].y + b[4].y) * 0.5;
      if (bottomPointY < topArchY + avgPalm * 0.14) continue;

      // Outer knuckles form left and right heart lobes
      const lobeSpan = Math.max(Math.abs(a[5].x - b[5].x), Math.abs(a[6].x - b[6].x));
      if (lobeSpan < avgPalm * 0.38) continue;

      return {
        x: (a[8].x + b[8].x + a[4].x + b[4].x) * 0.25,
        y: (a[8].y + b[8].y + a[4].y + b[4].y) * 0.25,
      };
    }
  }
  return null;
}

/** Fist: every finger and the thumb folded in. */
export function isFist(landmarks: Landmarks): boolean {
  if (landmarks.length < 21) return false;
  const s = fingerStates(landmarks);
  if (s.index || s.middle || s.ring || s.pinky || s.thumb) return false;
  if (isThumbsUp(landmarks) || isThumbsDown(landmarks)) return false;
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

export type GestureName =
  | "heart-hands"
  | "peace"
  | "thumbs-up"
  | "thumbs-down"
  | "rock"
  | "open-palm"
  | "fist"
  | "none";

export function classifyHand(landmarks: Landmarks): GestureName {
  if (isPeaceGesture(landmarks)) return "peace";
  if (isRockGesture(landmarks)) return "rock";
  if (isThumbsUp(landmarks)) return "thumbs-up";
  if (isThumbsDown(landmarks)) return "thumbs-down";
  if (isOpenPalm(landmarks)) return "open-palm";
  if (isFist(landmarks)) return "fist";
  return "none";
}

export interface HandsFrameAnalysis {
  handCount: number;
  hasPeace: boolean;
  hasOpenPalm: boolean;
  hasThumbsUp: boolean;
  hasThumbsDown: boolean;
  hasRock: boolean;
  hasFist: boolean;
  hasTwoHandHeart: boolean;
  peaceCount: number;
  thumbsUpCount: number;
  thumbsDownCount: number;
  rockCount: number;
  twoHandHeartAnchor: { x: number; y: number } | null;
  primaryAnchor: { x: number; y: number } | null;
  primaryGesture: GestureName;
  perHandGestures: GestureName[];
}

const PRIORITY: GestureName[] = [
  "heart-hands",
  "peace",
  "rock",
  "thumbs-up",
  "thumbs-down",
  "fist",
  "open-palm",
  "none",
];

function handAnchorPoint(landmarks: Landmarks, gesture: GestureName): { x: number; y: number } {
  if ((gesture === "thumbs-up" || gesture === "thumbs-down") && landmarks[4] && landmarks[5]) {
    return {
      x: (landmarks[4].x + landmarks[5].x) * 0.5,
      y: (landmarks[4].y + landmarks[5].y) * 0.5,
    };
  }
  const p = landmarks[9] ?? landmarks[0] ?? { x: 0.5, y: 0.5 };
  return { x: p.x, y: p.y };
}

export function analyzeHandsFrame(hands: ReadonlyArray<Landmarks>): HandsFrameAnalysis {
  const twoHandHeartAnchor = detectTwoHandHeart(hands);
  const perHandGestures = hands.map(classifyHand);

  const countOf = (g: GestureName) => perHandGestures.filter((x) => x === g).length;
  const peaceCount = countOf("peace");
  const thumbsUpCount = countOf("thumbs-up");
  const thumbsDownCount = countOf("thumbs-down");
  const rockCount = countOf("rock");

  const primaryGesture: GestureName = twoHandHeartAnchor
    ? "heart-hands"
    : (PRIORITY.find((g) => perHandGestures.includes(g)) ?? "none");

  let primaryAnchor: { x: number; y: number } | null = twoHandHeartAnchor;
  if (!primaryAnchor && primaryGesture !== "none") {
    const idx = perHandGestures.indexOf(primaryGesture);
    if (idx >= 0 && hands[idx]) {
      primaryAnchor = handAnchorPoint(hands[idx], primaryGesture);
    }
  }

  return {
    handCount: hands.length,
    hasPeace: peaceCount > 0,
    hasOpenPalm: perHandGestures.includes("open-palm"),
    hasThumbsUp: thumbsUpCount > 0,
    hasThumbsDown: thumbsDownCount > 0,
    hasRock: rockCount > 0,
    hasFist: perHandGestures.includes("fist"),
    hasTwoHandHeart: twoHandHeartAnchor !== null,
    peaceCount,
    thumbsUpCount,
    thumbsDownCount,
    rockCount,
    twoHandHeartAnchor,
    primaryAnchor,
    primaryGesture,
    perHandGestures,
  };
}
