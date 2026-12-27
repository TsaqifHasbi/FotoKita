import type { FilterId, FrameStyle, PlacedSticker } from "./photobooth";

export type LdrLayoutId = "4-cut" | "2x2-grid" | "3-cut";
export type LdrCaptureMode = "cutout" | "split";
export type LdrThemeId =
  | "cozy-cafe"
  | "sunset-beach"
  | "tokyo-neon"
  | "minimalist-studio"
  | "pastel-room"
  | "garden-picnic"
  | "custom";

export type LdrDraftStatus = "waiting_partner" | "completed" | "expired";
export type LdrPeaceAction = "facetime" | "bokeh" | "blur" | "shutter";

export interface LdrSlotTransform {
  /** Zoom multiplier 0.45 .. 1.9 */
  scale: number;
  /** Normalized offset -0.55 .. 0.55 relative to slot width/height */
  x: number;
  y: number;
  flip: boolean;
  /** 0 = back layer, 1 = front layer */
  layerOrder: 0 | 1;
}

export interface LdrSlotRecord extends LdrSlotTransform {
  slotIndex: number;
  storagePath: string;
  mimeType: "image/png" | "image/webp";
  /** Full-frame FotoKitaBlur intensity (0..100) captured if shot while holding Peace in blur mode */
  blurAmount: number;
  /** Background bokeh intensity (0..100) captured if shot while holding Peace in bokeh mode */
  bokehAmount: number;
}

export interface LdrSignedSlot extends LdrSlotRecord {
  signedUrl: string;
}

export interface LdrEditorState {
  creatorName: string;
  creatorCity: string;
  partnerName: string;
  partnerCity: string;
  caption: string;
  showTimestamp: boolean;
  brightness: number;
  contrast: number;
  frameStyle: FrameStyle;
  stickers: PlacedSticker[];
  catalogBgUrl?: string | null;
}

export interface LdrDraftRow {
  id: string;
  share_token: string;
  pin_hash: string | null;
  creator_user_id: string | null;
  layout_type: LdrLayoutId;
  capture_mode: LdrCaptureMode;
  theme_bg_id: LdrThemeId;
  custom_bg_path: string | null;
  filter_preset: FilterId;
  status: LdrDraftStatus;
  creator_slots: LdrSlotRecord[];
  partner_slots: LdrSlotRecord[];
  editor_state: LdrEditorState;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

export interface LdrDraftDTO {
  id: string;
  shareToken: string;
  hasPin: boolean;
  layoutType: LdrLayoutId;
  captureMode: LdrCaptureMode;
  themeBgId: LdrThemeId;
  customBgSignedUrl: string | null;
  customBgPath: string | null;
  filterPreset: FilterId;
  status: LdrDraftStatus;
  creatorSlots: LdrSignedSlot[];
  partnerSlots: LdrSignedSlot[];
  editorState: LdrEditorState;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface LdrAccountDraftItem {
  id: string;
  shareToken: string;
  hasPin: boolean;
  layoutType: LdrLayoutId;
  captureMode: LdrCaptureMode;
  themeBgId: LdrThemeId;
  status: LdrDraftStatus;
  isExpired: boolean;
  creatorName: string;
  creatorCity: string;
  partnerName: string;
  partnerCity: string;
  caption: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}
