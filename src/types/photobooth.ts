export type LayoutId = "4-cut" | "2x2-grid" | "3-cut" | "polaroid" | "ldr-split";

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutSpec {
  id: LayoutId;
  name: string;
  description: string;
  /** Logical (1x) canvas size. Export uses scale = 2. */
  width: number;
  height: number;
  slots: SlotRect[];
  /** Height of the bottom caption area in logical px. */
  captionArea: number;
}

export type FilterId =
  | "original"
  | "korean-glow"
  | "kodak-warm"
  | "bw-contrast"
  | "y2k-digicam"
  | "vintage-sepia"
  | "cool-matte"
  | "vivid-pop"
  | "dreamy-pastel";

export interface CapturedSlot {
  id: string;
  slotIndex: number;
  rawDataUrl: string;
  isMirrored: boolean;
  /** Blur amount (0..100) active when the photo was captured (Peace gesture). */
  capturedBlurAmount: number;
  capturedAt: number;
  cityTag?: string;
}

export interface PlacedSticker {
  instanceId: string;
  stickerId: string;
  /** Normalized 0..1 center position relative to strip. */
  x: number;
  y: number;
  /** Multiplier relative to base size (strip width * 0.18). */
  scale: number;
  rotation: number;
}

export type PeaceMode = "facetime" | "blur" | "shutter";

export type FaceTimeReactionId =
  | "hearts"
  | "thumbs-up"
  | "thumbs-down"
  | "balloons"
  | "rain"
  | "confetti"
  | "fireworks"
  | "lasers";

export type FrameType = "solid" | "gradient" | "pattern";

export interface FrameStyle {
  type: FrameType;
  /** Color hex for solid, preset id for gradient/pattern. */
  value: string;
  textColor: string;
  /** Optional custom background & motif colors when type === "pattern" (non-club). */
  patternBg?: string;
  patternFg?: string;
  /** Optional logo size (px) & spacing (px) when type === "pattern" (club/hero themes). */
  patternLogoSize?: number;
  patternLogoSpacing?: number;
  customOverlayUrl: string | null;
  customOverlayLayer: "above" | "below";
}

export interface GestureSettings {
  enabled: boolean;
  peaceMode: PeaceMode;
  facetimeReactions: boolean;
  blurIntensity: number;
  showSkeleton: boolean;
  extraGesturesEnabled: boolean;
}

export interface LdrMeta {
  nameA: string;
  cityA: string;
  nameB: string;
  cityB: string;
}

export type StudioStep = "lobby" | "capture" | "edit";

export type CameraModeId =
  | "photobooth"
  | "fotokita-blur"
  | "facetime-reactions"
  | "y2k-digicam"
  | "korean-glow";
export type TimerSeconds = 3 | 5 | 10;
export type CaptureMode = "manual" | "auto";
