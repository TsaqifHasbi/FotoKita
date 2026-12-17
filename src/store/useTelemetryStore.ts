import { create } from "zustand";
import type { GestureName } from "@/lib/vision/handGesture";
import type { FaceTimeReactionId } from "@/types/photobooth";

export type VisionStatus = "off" | "loading" | "ready" | "error";

interface TelemetryState {
  visionStatus: VisionStatus;
  delegate: "GPU" | "CPU" | null;
  gesture: GestureName;
  handCount: number;
  activeReaction: FaceTimeReactionId | null;
  /** Peace hold (hands-free shutter) progress 0..1 */
  holdProgress: number;
  /** Thumbs-up hold progress 0..1 */
  thumbProgress: number;
  /** Currently displayed blur (0..100) */
  blurNow: number;
  set: (patch: Partial<Omit<TelemetryState, "set">>) => void;
}

export const useTelemetryStore = create<TelemetryState>((set) => ({
  visionStatus: "off",
  delegate: null,
  gesture: "none",
  handCount: 0,
  activeReaction: null,
  holdProgress: 0,
  thumbProgress: 0,
  blurNow: 0,
  set: (patch) => set(patch),
}));
