import { create } from "zustand";
import { LAYOUTS } from "@/lib/canvas/layouts";
import { CAMERA_MODE_MAP } from "@/lib/studio/cameraModes";
import type {
  CameraModeId,
  CaptureMode,
  CapturedSlot,
  FilterId,
  FrameStyle,
  GestureSettings,
  LayoutId,
  LdrMeta,
  PlacedSticker,
  StudioStep,
  TimerSeconds,
} from "@/types/photobooth";

export const DEFAULT_FRAME: FrameStyle = {
  type: "solid",
  value: "#ffffff",
  textColor: "#334155",
  customOverlayUrl: null,
  customOverlayLayer: "above",
};

interface PhotoboothState {
  cameraMode: CameraModeId;
  layoutId: LayoutId;
  step: StudioStep;

  selectedDeviceId: string | null;
  isMirrored: boolean;
  timerSeconds: TimerSeconds;
  captureMode: CaptureMode;
  isMuted: boolean;

  filterId: FilterId;
  brightness: number;
  contrast: number;

  slots: Array<CapturedSlot | null>;
  /** Slot index to (re)shoot next. */
  activeSlotIndex: number;

  frameStyle: FrameStyle;
  caption: string;
  showTimestamp: boolean;
  stickers: PlacedSticker[];
  selectedStickerId: string | null;

  ldrMeta: LdrMeta;
  gesture: GestureSettings;

  enterCameraMode: (modeId: CameraModeId, layoutOverride?: LayoutId) => void;
  setLayout: (id: LayoutId) => void;
  setStep: (s: StudioStep) => void;
  setDevice: (id: string | null) => void;
  setMirrored: (v: boolean) => void;
  setTimer: (t: TimerSeconds) => void;
  setCaptureMode: (m: CaptureMode) => void;
  setMuted: (v: boolean) => void;
  setFilter: (f: FilterId) => void;
  setBrightness: (v: number) => void;
  setContrast: (v: number) => void;
  resetAdjust: () => void;
  setSlot: (index: number, slot: CapturedSlot) => void;
  clearSlot: (index: number) => void;
  clearAllSlots: () => void;
  setActiveSlot: (i: number) => void;
  setFrameStyle: (patch: Partial<FrameStyle>) => void;
  setCaption: (c: string) => void;
  setShowTimestamp: (v: boolean) => void;
  addSticker: (stickerId: string) => void;
  updateSticker: (instanceId: string, patch: Partial<PlacedSticker>) => void;
  removeSticker: (instanceId: string) => void;
  selectSticker: (id: string | null) => void;
  setLdrMeta: (patch: Partial<LdrMeta>) => void;
  setGesture: (patch: Partial<GestureSettings>) => void;
}

const emptySlots = (id: LayoutId) => Array.from({ length: LAYOUTS[id].slots.length }, () => null as CapturedSlot | null);

let stickerCounter = 0;

export const usePhotoboothStore = create<PhotoboothState>((set, get) => ({
  cameraMode: "photobooth",
  layoutId: "4-cut",
  step: "lobby",

  selectedDeviceId: null,
  isMirrored: true,
  timerSeconds: 3,
  captureMode: "manual",
  isMuted: false,

  filterId: "original",
  brightness: 0,
  contrast: 0,

  slots: emptySlots("4-cut"),
  activeSlotIndex: 0,

  frameStyle: DEFAULT_FRAME,
  caption: "",
  showTimestamp: true,
  stickers: [],
  selectedStickerId: null,

  ldrMeta: { nameA: "", cityA: "", nameB: "", cityB: "" },
  gesture: {
    enabled: false,
    peaceMode: "facetime",
    facetimeReactions: true,
    blurIntensity: 68,
    showSkeleton: false,
    extraGesturesEnabled: false,
  },

  enterCameraMode: (modeId, layoutOverride) => {
    const spec = CAMERA_MODE_MAP[modeId];
    const targetLayout = layoutOverride ?? spec.defaultLayout;
    const prev = get();
    const layoutChanged = prev.layoutId !== targetLayout;
    set({
      cameraMode: modeId,
      layoutId: targetLayout,
      step: "capture",
      filterId: spec.defaultFilter,
      brightness: spec.defaultBrightness,
      contrast: spec.defaultContrast,
      frameStyle: {
        ...DEFAULT_FRAME,
        type: spec.defaultFrame.type,
        value: spec.defaultFrame.value,
        textColor: spec.defaultFrame.textColor,
      },
      caption: spec.defaultCaption,
      slots: layoutChanged ? emptySlots(targetLayout) : prev.slots,
      activeSlotIndex: layoutChanged ? 0 : prev.activeSlotIndex,
      stickers: layoutChanged ? [] : prev.stickers,
      selectedStickerId: layoutChanged ? null : prev.selectedStickerId,
      gesture: {
        ...prev.gesture,
        ...spec.gesturePreset,
      },
    });
  },
  setLayout: (id) => {
    if (get().layoutId === id) return;
    set({ layoutId: id, slots: emptySlots(id), activeSlotIndex: 0, stickers: [], selectedStickerId: null });
  },
  setStep: (step) => set({ step }),
  setDevice: (selectedDeviceId) => set({ selectedDeviceId }),
  setMirrored: (isMirrored) => set({ isMirrored }),
  setTimer: (timerSeconds) => set({ timerSeconds }),
  setCaptureMode: (captureMode) => set({ captureMode }),
  setMuted: (isMuted) => set({ isMuted }),
  setFilter: (filterId) => set({ filterId }),
  setBrightness: (brightness) => set({ brightness }),
  setContrast: (contrast) => set({ contrast }),
  resetAdjust: () => set({ brightness: 0, contrast: 0, filterId: "original" }),
  setSlot: (index, slot) =>
    set((s) => {
      const slots = s.slots.slice();
      slots[index] = slot;
      // Move to the next empty slot, otherwise stay.
      const nextEmpty = slots.findIndex((x) => x === null);
      return { slots, activeSlotIndex: nextEmpty === -1 ? index : nextEmpty };
    }),
  clearSlot: (index) =>
    set((s) => {
      const slots = s.slots.slice();
      slots[index] = null;
      return { slots, activeSlotIndex: index };
    }),
  clearAllSlots: () => set((s) => ({ slots: emptySlots(s.layoutId), activeSlotIndex: 0 })),
  setActiveSlot: (activeSlotIndex) => set({ activeSlotIndex }),
  setFrameStyle: (patch) => set((s) => ({ frameStyle: { ...s.frameStyle, ...patch } })),
  setCaption: (caption) => set({ caption }),
  setShowTimestamp: (showTimestamp) => set({ showTimestamp }),
  addSticker: (stickerId) =>
    set((s) => {
      stickerCounter += 1;
      const instanceId = `st-${Date.now()}-${stickerCounter}`;
      const offset = ((s.stickers.length % 5) - 2) * 0.05;
      return {
        stickers: [...s.stickers, { instanceId, stickerId, x: 0.5 + offset, y: 0.45 + offset, scale: 1, rotation: 0 }],
        selectedStickerId: instanceId,
      };
    }),
  updateSticker: (instanceId, patch) =>
    set((s) => ({ stickers: s.stickers.map((st) => (st.instanceId === instanceId ? { ...st, ...patch } : st)) })),
  removeSticker: (instanceId) =>
    set((s) => ({
      stickers: s.stickers.filter((st) => st.instanceId !== instanceId),
      selectedStickerId: s.selectedStickerId === instanceId ? null : s.selectedStickerId,
    })),
  selectSticker: (selectedStickerId) => set({ selectedStickerId }),
  setLdrMeta: (patch) => set((s) => ({ ldrMeta: { ...s.ldrMeta, ...patch } })),
  setGesture: (patch) => set((s) => ({ gesture: { ...s.gesture, ...patch } })),
}));
