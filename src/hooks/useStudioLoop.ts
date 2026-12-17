"use client";

import { useEffect, type MutableRefObject, type RefObject } from "react";
import { computeObjectCoverSourceRect } from "@/lib/canvas/cropMath";
import {
  FaceTimeGestureTracker,
  studioReactionEngine,
} from "@/lib/canvas/facetimeReactions";
import { renderProcessedFrame } from "@/lib/canvas/renderPipeline";
import { disposeBlurBuffers } from "@/lib/canvas/gaussianBlur";
import {
  analyzeHandsFrame,
  drawHandLandmarks,
  mirrorLandmarks,
  type GestureName,
  type LandmarkPoint,
} from "@/lib/vision/handGesture";
import { detectHands, disposeHandLandmarker, getActiveDelegate, initHandLandmarker } from "@/lib/vision/handLandmarkerService";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import { useTelemetryStore } from "@/store/useTelemetryStore";

export interface LoopCallbacks {
  /** True while a countdown / capture sequence is running. */
  isBusy: () => boolean;
  onShutterGesture: () => void;
  onNextSlotGesture: () => void;
  onCancelGesture: () => void;
}

interface Params {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  hudRef: RefObject<HTMLCanvasElement | null>;
  /** Camera is running and the loop should paint video frames. */
  cameraReady: boolean;
  callbacksRef: MutableRefObject<LoopCallbacks>;
  /** Written every frame with the currently displayed (smoothed) blur 0..100. */
  blurRef: MutableRefObject<number>;
}

export const PEACE_HOLD_MS = 1500;
const THUMB_HOLD_MS = 800;
const FIST_HOLD_MS = 300;
const INFER_INTERVAL_MS = 33;

/**
 * Unified 60 FPS loop: paints the live preview (shared render pipeline), runs MediaPipe hand
 * detection, drives the Peace-blur / hands-free-shutter state machine and draws the skeleton HUD.
 * Everything is cleaned up on unmount.
 */
export function useStudioLoop({ videoRef, canvasRef, hudRef, cameraReady, callbacksRef, blurRef }: Params) {
  const gestureEnabled = usePhotoboothStore((s) => s.gesture.enabled);

  // MediaPipe lifecycle
  useEffect(() => {
    const tel = useTelemetryStore.getState();
    if (!gestureEnabled || !cameraReady) {
      tel.set({
        visionStatus: "off",
        delegate: null,
        gesture: "none",
        handCount: 0,
        activeReaction: null,
        holdProgress: 0,
        thumbProgress: 0,
      });
      return;
    }
    let cancelled = false;
    tel.set({ visionStatus: "loading" });
    initHandLandmarker()
      .then(() => {
        if (!cancelled) useTelemetryStore.getState().set({ visionStatus: "ready", delegate: getActiveDelegate() });
      })
      .catch(() => {
        if (!cancelled) useTelemetryStore.getState().set({ visionStatus: "error" });
      });
    return () => {
      cancelled = true;
      disposeHandLandmarker();
    };
  }, [gestureEnabled, cameraReady]);

  // Render + gesture loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const reactionTracker = new FaceTimeGestureTracker();
    const st = {
      peaceStreak: 0,
      peaceMiss: 0,
      peaceOn: false,
      holdStart: 0,
      lockShutter: false,
      thumbStart: 0,
      lockThumb: false,
      fistStart: 0,
      lockFist: false,
      lastInfer: 0,
      lastVideoTime: -1,
      hands: [] as LandmarkPoint[][],
      handsAt: 0,
      lastUi: 0,
      holdProgress: 0,
      thumbProgress: 0,
      gesture: "none" as GestureName,
      handCount: 0,
    };

    const resetGestureState = () => {
      st.peaceStreak = 0;
      st.peaceMiss = 0;
      st.peaceOn = false;
      st.holdStart = 0;
      st.lockShutter = false;
      st.thumbStart = 0;
      st.lockThumb = false;
      st.fistStart = 0;
      st.lockFist = false;
      st.holdProgress = 0;
      st.thumbProgress = 0;
      st.gesture = "none";
      st.handCount = 0;
      st.hands = [];
      reactionTracker.reset();
    };

    const processGestures = (now: number, cw: number, ch: number, video: HTMLVideoElement | null) => {
      const s = usePhotoboothStore.getState();
      const g = s.gesture;
      const a = analyzeHandsFrame(st.hands);
      st.gesture = a.primaryGesture;
      st.handCount = a.handCount;

      if (a.hasPeace) {
        st.peaceStreak += 1;
        st.peaceMiss = 0;
      } else {
        st.peaceMiss += 1;
        st.peaceStreak = 0;
      }
      if (!st.peaceOn && st.peaceStreak >= 1) st.peaceOn = true;
      if (st.peaceOn && st.peaceMiss >= 6) st.peaceOn = false;
      if (st.peaceOn && st.gesture === "none") st.gesture = "peace";

      // iPhone FaceTime 8-gesture reaction recognizer
      if (g.facetimeReactions) {
        const sw = video?.videoWidth || cw;
        const sh = video?.videoHeight || ch;
        const crop = computeObjectCoverSourceRect(sw, sh, cw, ch);
        const hit = reactionTracker.update(
          a,
          {
            allowPeaceBalloon: g.peaceMode === "facetime",
            mapPoint: (pt) => {
              const nx = (pt.x * sw - crop.sx) / Math.max(1, crop.sw);
              const ny = (pt.y * sh - crop.sy) / Math.max(1, crop.sh);
              return { x: s.isMirrored ? 1 - nx : nx, y: ny };
            },
          },
          now,
        );
        if (hit) {
          studioReactionEngine.trigger(hit.reaction, hit.anchor, now);
        }
      } else {
        reactionTracker.reset();
      }

      // Hands-free shutter: hold Peace for 1.5s
      if (g.peaceMode === "shutter" && st.peaceOn) {
        if (st.holdStart === 0) st.holdStart = now;
        st.holdProgress = Math.min(1, (now - st.holdStart) / PEACE_HOLD_MS);
        if (st.holdProgress >= 1 && !st.lockShutter) {
          st.lockShutter = true;
          if (!callbacksRef.current.isBusy()) callbacksRef.current.onShutterGesture();
        }
      } else {
        st.holdStart = 0;
        st.holdProgress = 0;
        st.lockShutter = false;
      }

      if (g.extraGesturesEnabled) {
        if (a.hasThumbsUp && !g.facetimeReactions && !st.peaceOn) {
          if (st.thumbStart === 0) st.thumbStart = now;
          st.thumbProgress = Math.min(1, (now - st.thumbStart) / THUMB_HOLD_MS);
          if (st.thumbProgress >= 1 && !st.lockThumb) {
            st.lockThumb = true;
            callbacksRef.current.onNextSlotGesture();
          }
        } else {
          st.thumbStart = 0;
          st.thumbProgress = 0;
          st.lockThumb = false;
        }
        if (a.hasFist && !st.peaceOn) {
          if (st.fistStart === 0) st.fistStart = now;
          if (now - st.fistStart >= FIST_HOLD_MS && !st.lockFist) {
            st.lockFist = true;
            if (callbacksRef.current.isBusy()) callbacksRef.current.onCancelGesture();
          }
        } else {
          st.fistStart = 0;
          st.lockFist = false;
        }
      } else {
        st.thumbProgress = 0;
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = usePhotoboothStore.getState();
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const hud = hudRef.current;
      if (!canvas) return;

      // Size backing store to the CSS box (capped DPR) – no layout stretching.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(2, Math.round(canvas.clientWidth * dpr));
      const ch = Math.max(2, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      if (hud && (hud.width !== cw || hud.height !== ch)) {
        hud.width = cw;
        hud.height = ch;
      }

      const videoReady = !!video && cameraReady && video.readyState >= 2 && video.videoWidth > 0;

      // Inference (~30 Hz, once per new video frame)
      if (s.gesture.enabled && videoReady && video) {
        if (now - st.lastInfer >= INFER_INTERVAL_MS && video.currentTime !== st.lastVideoTime) {
          const res = detectHands(video, now);
          if (res) {
            st.lastInfer = now;
            st.lastVideoTime = video.currentTime;
            st.hands = res.landmarks.map((h) => h.map((p) => ({ x: p.x, y: p.y, z: p.z })));
            st.handsAt = now;
            processGestures(now, cw, ch, video);
          }
        }
        if (now - st.handsAt > 500 && st.hands.length > 0) {
          st.hands = [];
          processGestures(now, cw, ch, video);
        }
      } else if (st.gesture !== "none" || st.peaceOn || st.hands.length) {
        resetGestureState();
      }

      // Smooth blur transition
      const g = s.gesture;
      const target = g.enabled && g.peaceMode === "blur" && st.peaceOn ? g.blurIntensity : 0;
      const k = 1 - Math.exp(-dt * 18);
      let cur = blurRef.current + (target - blurRef.current) * k;
      if (Math.abs(target - cur) < 0.4) cur = target;
      blurRef.current = cur;

      // Paint preview
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (videoReady && video) {
          renderProcessedFrame(ctx, video, 0, 0, cw, ch, {
            filterId: s.filterId,
            brightness: s.brightness,
            contrast: s.contrast,
            isMirrored: s.isMirrored,
            blurAmount: cur,
          });
          studioReactionEngine.render(ctx, cw, ch, now);
        } else {
          ctx.fillStyle = "#0b1220";
          ctx.fillRect(0, 0, cw, ch);
        }
      }

      // HUD skeleton
      if (hud) {
        const hctx = hud.getContext("2d");
        if (hctx) {
          hctx.setTransform(1, 0, 0, 1, 0, 0);
          hctx.clearRect(0, 0, cw, ch);
          if (g.enabled && g.showSkeleton && videoReady && video && st.hands.length) {
            const sw = video.videoWidth;
            const sh = video.videoHeight;
            const crop = computeObjectCoverSourceRect(sw, sh, cw, ch);
            for (const hand of st.hands) {
              const mapped: LandmarkPoint[] = hand.map((p) => ({
                x: (p.x * sw - crop.sx) / crop.sw,
                y: (p.y * sh - crop.sy) / crop.sh,
                z: p.z,
              }));
              drawHandLandmarks(hctx, s.isMirrored ? mirrorLandmarks(mapped) : mapped, cw, ch);
            }
          }
        }
      }

      // Throttled telemetry for the React UI
      if (now - st.lastUi > 90) {
        st.lastUi = now;
        const tel = useTelemetryStore.getState();
        const blurRounded = Math.round(cur);
        const hp = Math.round(st.holdProgress * 100) / 100;
        const tp = Math.round(st.thumbProgress * 100) / 100;
        const activeReaction = studioReactionEngine.getActiveId(now);
        if (
          tel.gesture !== st.gesture ||
          tel.handCount !== st.handCount ||
          tel.activeReaction !== activeReaction ||
          tel.holdProgress !== hp ||
          tel.thumbProgress !== tp ||
          tel.blurNow !== blurRounded
        ) {
          tel.set({
            gesture: st.gesture,
            handCount: st.handCount,
            activeReaction,
            holdProgress: hp,
            thumbProgress: tp,
            blurNow: blurRounded,
          });
        }
      }
    };

    raf = requestAnimationFrame(tick);
    const blurSnapshot = blurRef;
    return () => {
      cancelAnimationFrame(raf);
      blurSnapshot.current = 0;
      studioReactionEngine.clear();
      disposeBlurBuffers();
    };
  }, [videoRef, canvasRef, hudRef, cameraReady, callbacksRef, blurRef]);
}
