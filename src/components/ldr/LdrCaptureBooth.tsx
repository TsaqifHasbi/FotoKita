"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  FlipHorizontal2,
  Grid,
  Hand,
  ImagePlus,
  Layers,
  Loader2,
  Move,
  RefreshCw,
  SlidersHorizontal,
  Timer,
  Trash2,
  VideoOff,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from "lucide-react";
import StudioPopover from "@/components/common/StudioPopover";
import { useCameraStream } from "@/hooks/useCameraStream";
import { closeAudioEngine, playShutter, playTick, unlockAudio } from "@/lib/audio/shutterSound";
import { computeObjectCoverSourceRect } from "@/lib/canvas/cropMath";
import { FILTER_MAP, FILTERS } from "@/lib/canvas/filters";
import { disposeBlurBuffers } from "@/lib/canvas/gaussianBlur";
import {
  FACETIME_REACTIONS,
  FaceTimeGestureTracker,
  ldrReactionEngine,
} from "@/lib/canvas/facetimeReactions";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  defaultSlotTransform,
  galleryFileToCutoutBlob,
  makeLdrDemoCutout,
} from "@/lib/ldr/clientHelpers";
import { composeLdrSlot } from "@/lib/ldr/ldrComposer";
import { loadImage } from "@/lib/stickers/stickerCatalog";
import {
  analyzeHandsFrame,
  drawHandLandmarks,
  mirrorLandmarks,
  type GestureName,
  type LandmarkPoint,
} from "@/lib/vision/handGesture";
import {
  detectHands,
  disposeHandLandmarker,
  getActiveDelegate,
  initHandLandmarker,
} from "@/lib/vision/handLandmarkerService";
import {
  disposeSelfieSegmenter,
  getSegmenterDelegate,
  initSelfieSegmenter,
  renderVideoCutoutToCanvas,
  updateVideoSegmentationMask,
} from "@/lib/vision/selfieSegmenterService";
import type {
  LdrCaptureMode,
  LdrLayoutId,
  LdrPeaceAction,
  LdrSignedSlot,
  LdrSlotTransform,
  LdrThemeId,
} from "@/types/ldr";
import type { FilterId, TimerSeconds } from "@/types/photobooth";

export interface LocalCapturedLdrSlot {
  slotIndex: number;
  blob: Blob;
  previewUrl: string;
  transform: LdrSlotTransform;
  blurAmount: number;
  bokehAmount: number;
}

interface LdrCaptureBoothProps {
  role: "creator" | "partner";
  layoutType: LdrLayoutId;
  captureMode: LdrCaptureMode;
  onCaptureModeChange?: (mode: LdrCaptureMode) => void;
  themeBgId: LdrThemeId;
  customBgUrl: string | null;
  filterPreset: FilterId;
  onFilterPresetChange: (f: FilterId) => void;
  /** Person A's signed cutouts passed when role === "partner" for Ghost Pose Guide */
  ghostCreatorSlots?: LdrSignedSlot[];
  canUseBokeh?: boolean;
  submitting: boolean;
  submitLabel: string;
  onSubmitSlots: (slots: LocalCapturedLdrSlot[]) => Promise<void> | void;
  onBack?: () => void;
}

const PEACE_HOLD_MS = 1500;
const THUMB_HOLD_MS = 800;
const FIST_HOLD_MS = 300;

export default function LdrCaptureBooth({
  role,
  layoutType,
  captureMode,
  onCaptureModeChange,
  themeBgId,
  customBgUrl,
  filterPreset,
  onFilterPresetChange,
  ghostCreatorSlots = [],
  canUseBokeh = false,
  submitting,
  submitLabel,
  onSubmitSlots,
  onBack,
}: LdrCaptureBoothProps) {
  const layout = LAYOUTS[layoutType];
  const slotCount = layout.slots.length;

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const cutoutBufRef = useRef<HTMLCanvasElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<TimerSeconds>(3);
  const [isMuted, setIsMuted] = useState(false);
  const [activeSlot, setActiveSlot] = useState(0);

  const [slots, setSlots] = useState<Array<LocalCapturedLdrSlot | null>>(() =>
    Array.from({ length: slotCount }, () => null),
  );
  const [transforms, setTransforms] = useState<LdrSlotTransform[]>(() =>
    Array.from({ length: slotCount }, () => defaultSlotTransform(role, captureMode)),
  );

  // Ghost Pose Guide options (for Person B)
  const [ghostOpacity, setGhostOpacity] = useState(0.92);
  const [showPoseGrid, setShowPoseGrid] = useState(role === "partner");

  // AI Segmenter & Gesture Magic states
  const [featherPx, setFeatherPx] = useState(2.4);
  const [segStatus, setSegStatus] = useState<"off" | "loading" | "ready" | "error">("off");
  const [segDelegate, setSegDelegate] = useState<"GPU" | "CPU" | null>(null);

  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [peaceAction, setPeaceAction] = useState<LdrPeaceAction>("facetime");
  const [blurIntensity, setBlurIntensity] = useState(68);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [extraGestures, setExtraGestures] = useState(false);
  const [handDelegate, setHandDelegate] = useState<"GPU" | "CPU" | null>(null);
  const [detectedGesture, setDetectedGesture] = useState<GestureName>("none");
  const [holdProgress, setHoldProgress] = useState(0);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"kamera" | "pose" | "filter" | "gesture">("kamera");
  const settingsBtnRef = useRef<HTMLButtonElement>(null);

  const camera = useCameraStream(videoRef, deviceId, true);
  const cameraReady = camera.status === "ready";

  // Preload custom background & Person A Ghost Pose Guide images
  const customBgImgRef = useRef<HTMLImageElement | null>(null);
  const ghostImgsRef = useRef<Array<HTMLImageElement | null>>([]);
  const slotPreviewImgsRef = useRef<Array<HTMLImageElement | null>>([]);

  useEffect(() => {
    let cancelled = false;
    if (!customBgUrl) {
      customBgImgRef.current = null;
      return;
    }
    loadImage(customBgUrl)
      .then((img) => {
        if (!cancelled) customBgImgRef.current = img;
      })
      .catch(() => {
        if (!cancelled) customBgImgRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [customBgUrl]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      Array.from({ length: slotCount }, (_, i) => {
        const g = ghostCreatorSlots.find((s) => s.slotIndex === i);
        return g?.signedUrl ? loadImage(g.signedUrl).catch(() => null) : Promise.resolve(null);
      }),
    ).then((imgs) => {
      if (!cancelled) ghostImgsRef.current = imgs;
    });
    return () => {
      cancelled = true;
    };
  }, [ghostCreatorSlots, slotCount]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      slots.map((s) => (s?.previewUrl ? loadImage(s.previewUrl).catch(() => null) : Promise.resolve(null))),
    ).then((imgs) => {
      if (!cancelled) slotPreviewImgsRef.current = imgs;
    });
    return () => {
      cancelled = true;
    };
  }, [slots]);

  // Reset default X offsets when switching between AI Cutout and Split Screen
  const handleModeSwitch = (nextMode: LdrCaptureMode) => {
    onCaptureModeChange?.(nextMode);
    setTransforms(Array.from({ length: slotCount }, () => defaultSlotTransform(role, nextMode)));
  };

  // Lifecycle: SelfieSegmenter (active when captureMode === "cutout" & cameraReady)
  const segActive = captureMode === "cutout" && cameraReady;
  useEffect(() => {
    if (!segActive) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (!cancelled) setSegStatus("loading");
        return initSelfieSegmenter();
      })
      .then(() => {
        if (!cancelled) {
          setSegStatus("ready");
          setSegDelegate(getSegmenterDelegate());
        }
      })
      .catch(() => {
        if (!cancelled) setSegStatus("error");
      });
    return () => {
      cancelled = true;
      disposeSelfieSegmenter();
    };
  }, [segActive]);

  // Lifecycle: HandLandmarker (active when gestureEnabled & cameraReady)
  const handActive = gestureEnabled && cameraReady;
  useEffect(() => {
    if (!handActive) return;
    let cancelled = false;
    initHandLandmarker()
      .then(() => {
        if (!cancelled) setHandDelegate(getActiveDelegate());
      })
      .catch(() => {
        if (!cancelled) setHandDelegate(null);
      });
    return () => {
      cancelled = true;
      disposeHandLandmarker();
    };
  }, [handActive]);

  const effectiveSegStatus = segActive ? segStatus : "off";
  const effectiveSegDelegate = segActive ? segDelegate : null;
  const effectiveHandDelegate = handActive ? handDelegate : null;

  // Revoke object URLs and close audio on unmount
  const slotsUnmountRef = useRef(slots);
  useEffect(() => {
    slotsUnmountRef.current = slots;
  }, [slots]);

  useEffect(() => {
    return () => {
      slotsUnmountRef.current.forEach((s) => s && URL.revokeObjectURL(s.previewUrl));
      closeAudioEngine();
      disposeSelfieSegmenter();
      disposeHandLandmarker();
      disposeBlurBuffers();
      ldrReactionEngine.clear();
    };
  }, []);

  // Mutable live state refs read by the 60 FPS rAF loop without restarting the loop
  const liveBlurRef = useRef(0);
  const liveBokehRef = useRef(0);
  const timerIdRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  const curTransform = transforms[activeSlot] ?? defaultSlotTransform(role, captureMode);

  const liveConfigRef = useRef({
    activeSlot,
    captureMode,
    themeBgId,
    filterPreset,
    curTransform,
    ghostCreatorSlots,
    ghostOpacity,
    showPoseGrid,
    featherPx,
    gestureEnabled,
    peaceAction,
    blurIntensity,
    showSkeleton,
    extraGestures,
    isMuted,
    timerSeconds,
  });
  useEffect(() => {
    liveConfigRef.current = {
      activeSlot,
      captureMode,
      themeBgId,
      filterPreset,
      curTransform,
      ghostCreatorSlots,
      ghostOpacity,
      showPoseGrid,
      featherPx,
      gestureEnabled,
      peaceAction,
      blurIntensity,
      showSkeleton,
      extraGestures,
      isMuted,
      timerSeconds,
    };
  });

  const updateActiveTransform = (patch: Partial<LdrSlotTransform>) => {
    setTransforms((prev) =>
      prev.map((t, idx) => (idx === activeSlot ? { ...t, ...patch } : t)),
    );
    setSlots((prev) =>
      prev.map((s, idx) =>
        idx === activeSlot && s ? { ...s, transform: { ...s.transform, ...patch } } : s,
      ),
    );
  };

  const clearActiveTimer = () => {
    if (timerIdRef.current !== null) {
      window.clearInterval(timerIdRef.current);
      timerIdRef.current = null;
    }
  };

  const cancelCountdown = useCallback(() => {
    clearActiveTimer();
    busyRef.current = false;
    setBusy(false);
    setCountdown(null);
  }, []);

  const captureLiveCutoutToSlot = useCallback(async () => {
    const video = videoRef.current;
    const cfg = liveConfigRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      setNotice("Frame kamera belum siap.");
      return;
    }

    const tempCanvas = document.createElement("canvas");
    if (cfg.captureMode === "cutout") {
      updateVideoSegmentationMask(video, performance.now(), cfg.featherPx);
      renderVideoCutoutToCanvas(video, tempCanvas, 960);
    } else {
      const ratio = Math.min(1, 1080 / Math.max(video.videoWidth, video.videoHeight));
      tempCanvas.width = Math.round(video.videoWidth * ratio);
      tempCanvas.height = Math.round(video.videoHeight * ratio);
      const ctx = tempCanvas.getContext("2d");
      ctx?.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
    }

    const snapNow = performance.now();
    if (ldrReactionEngine.hasActive(snapNow)) {
      const rCtx = tempCanvas.getContext("2d");
      if (rCtx) {
        rCtx.save();
        if (cfg.curTransform.flip) {
          rCtx.translate(tempCanvas.width, 0);
          rCtx.scale(-1, 1);
        }
        ldrReactionEngine.render(rCtx, tempCanvas.width, tempCanvas.height, snapNow);
        rCtx.restore();
      }
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      tempCanvas.toBlob(resolve, "image/png"),
    );
    tempCanvas.width = 0;
    tempCanvas.height = 0;
    if (!blob) {
      setNotice("Gagal merekam potongan PNG.");
      return;
    }

    const previewUrl = URL.createObjectURL(blob);
    const idx = cfg.activeSlot;
    const capturedBlur = Math.round(liveBlurRef.current);
    const capturedBokeh = Math.round(liveBokehRef.current);
    const transformSnap = { ...cfg.curTransform };

    playShutter(cfg.isMuted);
    setFlashKey((k) => k + 1);

    setSlots((prev) => {
      const next = prev.slice();
      if (next[idx]) URL.revokeObjectURL(next[idx]!.previewUrl);
      next[idx] = {
        slotIndex: idx,
        blob,
        previewUrl,
        transform: transformSnap,
        blurAmount: capturedBlur,
        bokehAmount: capturedBokeh,
      };
      const nextEmpty = next.findIndex((x) => x === null);
      if (nextEmpty !== -1) {
        setTimeout(() => setActiveSlot(nextEmpty), 80);
      }
      return next;
    });
  }, []);

  const triggerCountdownRef = useRef<() => void>(() => undefined);
  const startCountdown = useCallback(() => {
    if (busyRef.current) return;
    if (!cameraReady) {
      setNotice("Kamera belum aktif. Gunakan Upload Galeri atau Isi Demo Cutout.");
      return;
    }
    setNotice(null);
    unlockAudio();
    const cfg = liveConfigRef.current;
    busyRef.current = true;
    setBusy(true);
    let rem = cfg.timerSeconds;
    setCountdown(rem);
    playTick(cfg.isMuted, false);
    clearActiveTimer();

    timerIdRef.current = window.setInterval(() => {
      rem -= 1;
      if (rem > 0) {
        setCountdown(rem);
        playTick(liveConfigRef.current.isMuted, rem === 1);
        return;
      }
      clearActiveTimer();
      setCountdown(null);
      void captureLiveCutoutToSlot().finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
    }, 1000);
  }, [cameraReady, captureLiveCutoutToSlot]);

  useEffect(() => {
    triggerCountdownRef.current = startCountdown;
  }, [startCountdown]);

  // Spacebar shortcut: press Space to shoot (or cancel active countdown) when not focused on a form control
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code !== "Space" && ev.key !== " ") return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;

      const active = document.activeElement as HTMLElement | null;
      if (active) {
        const tag = active.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          tag === "BUTTON" ||
          tag === "A" ||
          active.isContentEditable
        ) {
          return;
        }
      }
      if (document.querySelector('[role="dialog"]')) return;

      ev.preventDefault();
      if (busyRef.current) {
        cancelCountdown();
      } else {
        startCountdown();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startCountdown, cancelCountdown]);

  // Unified 60 FPS Live Viewfinder + SelfieSegmenter + Ghost Pose Guide + HandLandmarker loop
  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();
    if (!cutoutBufRef.current && typeof document !== "undefined") {
      cutoutBufRef.current = document.createElement("canvas");
    }

    const st = {
      lastSegAt: 0,
      lastSegVideoTime: -1,
      lastHandAt: 0,
      lastHandVideoTime: -1,
      hands: [] as LandmarkPoint[][],
      peaceStreak: 0,
      peaceMiss: 0,
      peaceOn: false,
      holdStart: 0,
      lockShutter: false,
      thumbStart: 0,
      lockThumb: false,
      fistStart: 0,
      lockFist: false,
      lastUiSync: 0,
      gesture: "none" as GestureName,
      holdPct: 0,
    };
    const ftTracker = new FaceTimeGestureTracker();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const cfg = liveConfigRef.current;
      const canvas = canvasRef.current;
      const hud = hudRef.current;
      const video = videoRef.current;
      if (!canvas) return;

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

      const videoReady =
        Boolean(video) && cameraReady && (video?.readyState ?? 0) >= 2 && (video?.videoWidth ?? 0) > 0;

      // 1. Real-time Selfie Segmentation (~30 FPS)
      if (cfg.captureMode === "cutout" && videoReady && video && cutoutBufRef.current) {
        if (now - st.lastSegAt >= 33 && video.currentTime !== st.lastSegVideoTime) {
          st.lastSegAt = now;
          st.lastSegVideoTime = video.currentTime;
          updateVideoSegmentationMask(video, now, cfg.featherPx);
        }
        renderVideoCutoutToCanvas(video, cutoutBufRef.current, 720);
      }

      // 2. Real-time Hand Gesture Inference (~30 FPS)
      if (cfg.gestureEnabled && videoReady && video) {
        if (now - st.lastHandAt >= 34 && video.currentTime !== st.lastHandVideoTime) {
          const res = detectHands(video, now);
          if (res) {
            st.lastHandAt = now;
            st.lastHandVideoTime = video.currentTime;
            st.hands = res.landmarks.map((h) => h.map((p) => ({ x: p.x, y: p.y, z: p.z })));
            const analysis = analyzeHandsFrame(st.hands);
            st.gesture = analysis.primaryGesture;

            if (analysis.hasPeace) {
              st.peaceStreak += 1;
              st.peaceMiss = 0;
            } else {
              st.peaceMiss += 1;
              st.peaceStreak = 0;
            }
            if (!st.peaceOn && st.peaceStreak >= 1) st.peaceOn = true;
            if (st.peaceOn && st.peaceMiss >= 6) st.peaceOn = false;
            if (st.peaceOn) st.gesture = "peace";

            const triggered = ftTracker.update(
              analysis,
              { allowPeaceBalloon: cfg.peaceAction === "facetime" },
              now,
            );
            if (triggered) {
              const sw = video.videoWidth;
              const sh = video.videoHeight;
              const crop = computeObjectCoverSourceRect(sw, sh, cw, ch);
              const rawAx = (triggered.anchor.x * sw - crop.sx) / crop.sw;
              const rawAy = (triggered.anchor.y * sh - crop.sy) / crop.sh;
              const ax = Math.min(0.92, Math.max(0.08, cfg.curTransform.flip ? 1 - rawAx : rawAx));
              const ay = Math.min(0.88, Math.max(0.12, rawAy));
              ldrReactionEngine.trigger(triggered.reaction, { x: ax, y: ay }, now);
            }

            if (cfg.peaceAction === "shutter" && st.peaceOn) {
              if (st.holdStart === 0) st.holdStart = now;
              st.holdPct = Math.min(1, (now - st.holdStart) / PEACE_HOLD_MS);
              if (st.holdPct >= 1 && !st.lockShutter) {
                st.lockShutter = true;
                if (!busyRef.current) triggerCountdownRef.current();
              }
            } else {
              st.holdStart = 0;
              st.holdPct = 0;
              st.lockShutter = false;
            }

            if (cfg.extraGestures) {
              if (analysis.hasThumbsUp && !st.peaceOn) {
                if (st.thumbStart === 0) st.thumbStart = now;
                if (now - st.thumbStart >= THUMB_HOLD_MS && !st.lockThumb) {
                  st.lockThumb = true;
                  setActiveSlot((prev) => (prev + 1) % slotCount);
                }
              } else {
                st.thumbStart = 0;
                st.lockThumb = false;
              }

              if (analysis.hasFist && !st.peaceOn) {
                if (st.fistStart === 0) st.fistStart = now;
                if (now - st.fistStart >= FIST_HOLD_MS && !st.lockFist) {
                  st.lockFist = true;
                  if (busyRef.current) cancelCountdown();
                }
              } else {
                st.fistStart = 0;
                st.lockFist = false;
              }
            }
          }
        }
      } else {
        st.hands = [];
        st.peaceOn = false;
        st.gesture = "none";
        st.holdPct = 0;
        ftTracker.reset();
      }

      // 3. Smooth FotoKitaBlur & Background Bokeh interpolation
      const targetBlur =
        cfg.gestureEnabled && cfg.peaceAction === "blur" && st.peaceOn ? cfg.blurIntensity : 0;
      const targetBokeh =
        cfg.gestureEnabled && cfg.peaceAction === "bokeh" && st.peaceOn ? cfg.blurIntensity : 0;
      const lerpFactor = 1 - Math.exp(-dt * 18);
      liveBlurRef.current += (targetBlur - liveBlurRef.current) * lerpFactor;
      liveBokehRef.current += (targetBokeh - liveBokehRef.current) * lerpFactor;
      if (Math.abs(targetBlur - liveBlurRef.current) < 0.4) liveBlurRef.current = targetBlur;
      if (Math.abs(targetBokeh - liveBokehRef.current) < 0.4) liveBokehRef.current = targetBokeh;

      // 4. Composite Live Viewfinder (Theme BG + Person A Ghost Guide + Live Camera / Captured Preview)
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cw, ch);

        const liveSource =
          videoReady && video
            ? cfg.captureMode === "cutout" &&
              cutoutBufRef.current &&
              cutoutBufRef.current.width > 0
              ? cutoutBufRef.current
              : video
            : slotPreviewImgsRef.current[cfg.activeSlot] ?? null;

        const selfLayer = liveSource
          ? {
              source: liveSource,
              transform: cfg.curTransform,
              blurAmount: liveBlurRef.current,
              bokehAmount: liveBokehRef.current,
              role,
            }
          : null;

        const ghostSlot =
          role === "partner"
            ? cfg.ghostCreatorSlots.find((s) => s.slotIndex === cfg.activeSlot)
            : undefined;
        const ghostImg = role === "partner" ? ghostImgsRef.current[cfg.activeSlot] : null;
        const ghostLayer =
          ghostSlot && ghostImg
            ? {
                source: ghostImg,
                transform: {
                  scale: ghostSlot.scale,
                  x: ghostSlot.x,
                  y: ghostSlot.y,
                  flip: ghostSlot.flip,
                  layerOrder: ghostSlot.layerOrder,
                },
                blurAmount: ghostSlot.blurAmount,
                bokehAmount: ghostSlot.bokehAmount,
                opacity: cfg.ghostOpacity,
                role: "creator" as const,
              }
            : null;

        composeLdrSlot(ctx, 0, 0, cw, ch, {
          captureMode: cfg.captureMode,
          themeBgId: cfg.themeBgId,
          customBg: customBgImgRef.current,
          personA: role === "creator" ? selfLayer : ghostLayer,
          personB: role === "partner" ? selfLayer : null,
          filterPreset: cfg.filterPreset,
          brightness: 0,
          contrast: 0,
          showPoseGuideGrid: cfg.showPoseGrid,
        });

        ldrReactionEngine.render(ctx, cw, ch, now);
      }

      // 5. Hand Skeleton HUD
      if (hud) {
        const hctx = hud.getContext("2d");
        if (hctx) {
          hctx.setTransform(1, 0, 0, 1, 0, 0);
          hctx.clearRect(0, 0, cw, ch);
          if (cfg.gestureEnabled && cfg.showSkeleton && videoReady && video && st.hands.length > 0) {
            const sw = video.videoWidth;
            const sh = video.videoHeight;
            const crop = computeObjectCoverSourceRect(sw, sh, cw, ch);
            for (const hand of st.hands) {
              const mapped = hand.map((p) => ({
                x: (p.x * sw - crop.sx) / crop.sw,
                y: (p.y * sh - crop.sy) / crop.sh,
                z: p.z,
              }));
              drawHandLandmarks(
                hctx,
                cfg.curTransform.flip ? mirrorLandmarks(mapped) : mapped,
                cw,
                ch,
              );
            }
          }
        }
      }

      if (now - st.lastUiSync > 100) {
        st.lastUiSync = now;
        setDetectedGesture(st.gesture);
        setHoldProgress(Math.round(st.holdPct * 100) / 100);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearActiveTimer();
      if (cutoutBufRef.current) {
        cutoutBufRef.current.width = 0;
        cutoutBufRef.current.height = 0;
      }
    };
  }, [cameraReady, role, slotCount, cancelCountdown]);

  const handleGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setNotice(null);
    try {
      let idx = activeSlot;
      for (const file of files) {
        if (idx >= slotCount) break;
        const { blob, previewUrl } = await galleryFileToCutoutBlob(
          file,
          captureMode === "cutout",
        );
        const snapTransform = {
          ...(transforms[idx] ?? defaultSlotTransform(role, captureMode)),
          flip: false,
        };
        const targetIdx = idx;
        setTransforms((prev) =>
          prev.map((t, i) => (i === targetIdx ? snapTransform : t)),
        );
        setSlots((prev) => {
          const next = prev.slice();
          if (next[targetIdx]) URL.revokeObjectURL(next[targetIdx]!.previewUrl);
          next[targetIdx] = {
            slotIndex: targetIdx,
            blob,
            previewUrl,
            transform: snapTransform,
            blurAmount: 0,
            bokehAmount: 0,
          };
          return next;
        });
        idx += 1;
      }
      if (idx < slotCount) setActiveSlot(idx);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Gagal memproses foto galeri.");
    }
  };

  const handleFillDemoCutouts = async () => {
    setNotice(null);
    const created: LocalCapturedLdrSlot[] = [];
    for (let i = 0; i < slotCount; i++) {
      const { blob, previewUrl } = await makeLdrDemoCutout(
        role,
        i,
        captureMode === "cutout",
      );
      const snap = {
        ...(transforms[i] ?? defaultSlotTransform(role, captureMode)),
        flip: false,
      };
      created.push({
        slotIndex: i,
        blob,
        previewUrl,
        transform: snap,
        blurAmount: 0,
        bokehAmount: 0,
      });
    }
    setTransforms(created.map((c) => c.transform));
    setSlots((prev) => {
      prev.forEach((s) => s && URL.revokeObjectURL(s.previewUrl));
      return created;
    });
  };

  const filledCount = slots.filter(Boolean).length;
  const allFilled = filledCount === slotCount;
  const slotRect = layout.slots[activeSlot] ?? layout.slots[0];
  const aspect = slotRect.w / slotRect.h;
  const ldrStatusLine = `${captureMode === "cutout" ? "AI Hapus BG" : "Split Screen"} · Timer ${timerSeconds} dtk · Filter ${FILTER_MAP[filterPreset].name} · Gesture ${gestureEnabled ? "aktif" : "nonaktif"}`;

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Main Column: Live AI Viewfinder + Ghost Pose Guide + Action Dock */}
        <div className="flex min-w-0 flex-col items-center gap-4">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="pointer-events-none absolute h-px w-px opacity-0"
          />

          <div
            className="relative w-full overflow-hidden rounded-2xl bg-slate-950"
            style={{
              aspectRatio: `${slotRect.w} / ${slotRect.h}`,
              maxWidth: `min(100%, calc(58vh * ${aspect}))`,
            }}
          >
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full"
              aria-label="Live LDR Viewfinder"
            />
            <canvas
              ref={hudRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden
            />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
              <span className="rounded-md bg-slate-950/80 px-2 py-1 text-xs font-bold text-white">
                Slot {activeSlot + 1}/{slotCount} · {role === "creator" ? "Orang A" : "Orang B"}
              </span>
              {role === "partner" && (
                <span className="rounded-md bg-slate-950/80 px-2 py-1 text-xs font-bold text-white">
                  Ghost Pose Guide Aktif
                </span>
              )}
              {captureMode === "cutout" && effectiveSegStatus === "loading" && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-1 text-xs font-bold text-white">
                  <Loader2 size={12} className="animate-spin" aria-hidden="true" /> Memuat AI Cutout...
                </span>
              )}
            </div>

            {!cameraReady && !slots[activeSlot] && (
              <div className="pointer-events-none absolute bottom-3 inset-x-3 rounded-md bg-slate-950/80 px-4 py-2.5 text-center">
                {camera.status === "error" ? (
                  <p className="flex items-center justify-center gap-2 text-xs font-semibold text-amber-200">
                    <VideoOff size={14} aria-hidden="true" /> {camera.error}
                  </p>
                ) : (
                  <p className="flex items-center justify-center gap-2 text-xs font-semibold text-white">
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Menyiapkan kamera...
                  </p>
                )}
              </div>
            )}

            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <AnimatePresence mode="wait">
                {countdown !== null && (
                  <motion.span
                    key={countdown}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 1.5, opacity: 0 }}
                    transition={{ duration: 0.38 }}
                    className="text-8xl font-black text-white drop-shadow-[0_8px_30px_rgba(0,0,0,0.65)]"
                  >
                    {countdown}
                  </motion.span>
                )}
              </AnimatePresence>

              {gestureEnabled && peaceAction === "shutter" && holdProgress > 0 && !busy && (
                <div className="rounded-md bg-slate-950/80 px-3 py-2 text-xs font-bold text-white">
                  Tahan Peace (dua jari) {Math.round(holdProgress * 100)}%
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              <ImagePlus size={15} aria-hidden="true" /> Upload Foto
            </button>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={handleGalleryUpload}
            />

            {busy ? (
              <button
                type="button"
                onClick={cancelCountdown}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-red-700 px-6 font-bold text-white transition hover:bg-red-800 active:bg-red-900"
              >
                <X size={17} aria-hidden="true" /> Batal
              </button>
            ) : (
              <button
                type="button"
                onClick={startCountdown}
                aria-keyshortcuts="Space"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-sky-700 px-6 font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
              >
                <Camera size={19} aria-hidden="true" />
                <span>Jepret Slot #{activeSlot + 1}</span>
                <kbd className="hidden rounded-md bg-sky-900/70 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-100 sm:inline-block">
                  Spasi
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={handleFillDemoCutouts}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              <ImagePlus size={15} aria-hidden="true" /> Isi Demo Cutout
            </button>

            <button
              ref={settingsBtnRef}
              type="button"
              aria-expanded={settingsOpen}
              aria-controls="ldr-settings-popup"
              onClick={() => setSettingsOpen((open) => !open)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
                settingsOpen
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-600 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
              }`}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>Pengaturan</span>
            </button>
          </div>

          <p className="text-center text-xs font-semibold text-slate-700 tabular-nums">
            {ldrStatusLine}
          </p>

          {notice && (
            <p
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-900"
            >
              {notice}
            </p>
          )}

          <AnimatePresence>
            {flashKey > 0 && (
              <motion.div
                key={flashKey}
                initial={{ opacity: 0.92 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.42 }}
                className="pointer-events-none fixed inset-0 z-[100] bg-white"
              />
            )}
          </AnimatePresence>
        </div>

        {/* Right Column: Slots Smart Retake & Submit */}
        <div className="min-w-0">
          <section className="studio-panel space-y-3.5 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Slot Pose ({filledCount}/{slotCount})
              </h2>
              {filledCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    slots.forEach((s) => s && URL.revokeObjectURL(s.previewUrl));
                    setSlots(Array.from({ length: slotCount }, () => null));
                    setActiveSlot(0);
                  }}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-bold text-red-800 hover:bg-red-50 active:bg-red-100"
                >
                  <RefreshCw size={12} aria-hidden="true" /> Reset Semua
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: slotCount }, (_, i) => {
                const s = slots[i];
                const isAct = i === activeSlot;
                return (
                  <div key={i} className="group relative">
                    <button
                      type="button"
                      onClick={() => setActiveSlot(i)}
                      className={`relative block w-full overflow-hidden rounded-xl bg-slate-100 transition ${
                        isAct
                          ? "ring-2 ring-sky-700"
                          : "ring-1 ring-slate-300 hover:ring-slate-500"
                      }`}
                      style={{ aspectRatio: `${slotRect.w} / ${slotRect.h}` }}
                    >
                      {s ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={s.previewUrl}
                          alt={`Slot ${i + 1}`}
                          className="h-full w-full object-contain bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:10px_10px]"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center pb-4 text-lg font-extrabold text-slate-600">
                          {i + 1}
                        </span>
                      )}
                      <span
                        className={`absolute inset-x-0 bottom-0 py-0.5 text-center text-[10px] font-extrabold ${
                          isAct
                            ? "bg-sky-700 text-white"
                            : "bg-slate-200 text-slate-900"
                        }`}
                      >
                        {s ? (isAct ? "Ulang / Atur" : `Slot ${i + 1} terisi`) : `Slot ${i + 1}`}
                      </span>
                    </button>
                    {s && (
                      <button
                        type="button"
                        aria-label={`Hapus slot ${i + 1}`}
                        onClick={() => {
                          URL.revokeObjectURL(s.previewUrl);
                          setSlots((prev) => prev.map((x, idx) => (idx === i ? null : x)));
                          setActiveSlot(i);
                        }}
                        className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-xl bg-white text-red-800 ring-1 ring-slate-300 transition hover:bg-red-50 active:bg-red-100"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!allFilled || submitting}
              onClick={() => {
                if (allFilled) {
                  void onSubmitSlots(slots.filter((x): x is LocalCapturedLdrSlot => x !== null));
                }
              }}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-6 font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Menyimpan ke Private Storage...
                </>
              ) : (
                <>{submitLabel}</>
              )}
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-11 w-full rounded-xl border border-slate-600 bg-white text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
              >
                Kembali ke Pengaturan Tema
              </button>
            )}
          </section>
        </div>
      </div>

      <StudioPopover
        id="ldr-settings-popup"
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        triggerRef={settingsBtnRef}
        title="Pengaturan Booth LDR"
        subtitle="Sesuaikan kamera, pose, warna, dan gestur tanpa menutup pratinjau"
      >
        <div
          role="tablist"
          aria-label="Kategori pengaturan booth LDR"
          className="mb-4 grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
        >
          {(
            [
              { id: "kamera", label: "Kamera" },
              { id: "pose", label: "Pose" },
              { id: "filter", label: "Filter" },
              { id: "gesture", label: "Gesture" },
            ] as const
          ).map((t) => {
            const active = settingsTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSettingsTab(t.id)}
                className={`min-h-11 rounded-lg px-1.5 text-xs font-bold transition ${
                  active ? "bg-white text-slate-900 shadow-xs" : "text-slate-700 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {settingsTab === "kamera" && (
          <div className="space-y-3.5">
            {captureMode === "cutout" && effectiveSegStatus === "ready" && (
              <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                AI Cutout aktif ({effectiveSegDelegate ?? "WASM"})
              </span>
            )}

            {onCaptureModeChange && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-pressed={captureMode === "cutout"}
                  onClick={() => handleModeSwitch("cutout")}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                    captureMode === "cutout"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  }`}
                >
                  AI Hapus BG
                </button>
                <button
                  type="button"
                  aria-pressed={captureMode === "split"}
                  onClick={() => handleModeSwitch("split")}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                    captureMode === "split"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  }`}
                >
                  Split Screen
                </button>
              </div>
            )}

            <select
              aria-label="Pilih kamera"
              value={deviceId ?? camera.activeDeviceId ?? ""}
              onChange={(e) => setDeviceId(e.target.value || null)}
              disabled={camera.devices.length === 0}
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900 disabled:opacity-50"
            >
              {camera.devices.length === 0 && <option value="">Kamera tidak terdeteksi</option>}
              {camera.devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Kamera ${i + 1}`}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={curTransform.flip}
                onClick={() => updateActiveTransform({ flip: !curTransform.flip })}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                  curTransform.flip
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                }`}
              >
                <FlipHorizontal2 size={14} aria-hidden="true" /> Flip Pose
              </button>
              <button
                type="button"
                aria-pressed={isMuted}
                onClick={() => setIsMuted((m) => !m)}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                  isMuted
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                }`}
              >
                {isMuted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                {isMuted ? "Muted" : "Suara"}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Timer size={13} aria-hidden="true" /> Timer
              </span>
              <div className="flex gap-1.5">
                {([3, 5, 10] as TimerSeconds[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={timerSeconds === t}
                    onClick={() => setTimerSeconds(t)}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                      timerSeconds === t
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                    }`}
                  >
                    {t}s
                  </button>
                ))}
              </div>
            </div>

            {captureMode === "cutout" && (
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                  <label htmlFor="edge-feather">Haluskan Tepi (Edge Feathering)</label>
                  <span>{featherPx.toFixed(1)}px</span>
                </div>
                <input
                  id="edge-feather"
                  type="range"
                  min={0.5}
                  max={6}
                  step={0.5}
                  value={featherPx}
                  onChange={(e) => setFeatherPx(Number(e.target.value))}
                  className="range-studio w-full"
                />
              </div>
            )}
          </div>
        )}

        {settingsTab === "pose" && (
          <div className="space-y-3" aria-label="Kontrol Pose & Posisi">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Move size={13} aria-hidden="true" /> Slot #{activeSlot + 1}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateActiveTransform(defaultSlotTransform(role, captureMode))
                }
                className="inline-flex min-h-11 items-center rounded-xl px-2 text-xs font-bold text-sky-800 hover:bg-slate-100 active:bg-slate-200"
              >
                Reset Posisi
              </button>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                <label htmlFor="pose-scale" className="flex items-center gap-1">
                  <ZoomIn size={12} aria-hidden="true" /> Scale (Zoom)
                </label>
                <span>{Math.round(curTransform.scale * 100)}%</span>
              </div>
              <input
                id="pose-scale"
                type="range"
                min={0.5}
                max={1.7}
                step={0.02}
                value={curTransform.scale}
                onChange={(e) => updateActiveTransform({ scale: Number(e.target.value) })}
                className="range-studio w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                  <label htmlFor="pose-x">Posisi X</label>
                  <span>{Math.round(curTransform.x * 100)}%</span>
                </div>
                <input
                  id="pose-x"
                  type="range"
                  min={-0.48}
                  max={0.48}
                  step={0.02}
                  value={curTransform.x}
                  onChange={(e) => updateActiveTransform({ x: Number(e.target.value) })}
                  className="range-studio w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                  <label htmlFor="pose-y">Posisi Y</label>
                  <span>{Math.round(curTransform.y * 100)}%</span>
                </div>
                <input
                  id="pose-y"
                  type="range"
                  min={-0.38}
                  max={0.38}
                  step={0.02}
                  value={curTransform.y}
                  onChange={(e) => updateActiveTransform({ y: Number(e.target.value) })}
                  className="range-studio w-full"
                />
              </div>
            </div>

            {captureMode === "cutout" && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Layers size={13} aria-hidden="true" /> Layer Order
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    aria-pressed={curTransform.layerOrder === 1}
                    onClick={() => updateActiveTransform({ layerOrder: 1 })}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                      curTransform.layerOrder === 1
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                    }`}
                  >
                    Di Depan
                  </button>
                  <button
                    type="button"
                    aria-pressed={curTransform.layerOrder === 0}
                    onClick={() => updateActiveTransform({ layerOrder: 0 })}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                      curTransform.layerOrder === 0
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                    }`}
                  >
                    Di Belakang
                  </button>
                </div>
              </div>
            )}

            {role === "partner" && (
              <div className="space-y-2 border-t border-slate-200 pt-2.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <label htmlFor="ghost-opacity">Transparansi Ghost Orang A</label>
                  <span>{Math.round(ghostOpacity * 100)}%</span>
                </div>
                <input
                  id="ghost-opacity"
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={ghostOpacity}
                  onChange={(e) => setGhostOpacity(Number(e.target.value))}
                  className="range-studio w-full"
                />
              </div>
            )}

            <button
              type="button"
              aria-pressed={showPoseGrid}
              onClick={() => setShowPoseGrid((g) => !g)}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
                showPoseGrid
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
              }`}
            >
              <Grid size={13} aria-hidden="true" /> {showPoseGrid ? "Sembunyikan Garis Bantu Bahu" : "Tampilkan Garis Bantu Bahu"}
            </button>
          </div>
        )}

        {settingsTab === "filter" && (
          <div className="grid grid-cols-2 gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filterPreset === f.id}
                onClick={() => onFilterPresetChange(f.id)}
                className={`flex min-h-11 flex-col items-center gap-1.5 rounded-xl border bg-white p-2 text-center transition ${
                  filterPreset === f.id
                    ? "border-slate-900 ring-1 ring-slate-900"
                    : "border-slate-300 hover:border-slate-500 hover:bg-slate-50"
                }`}
              >
                <span
                  className="h-9 w-full rounded-md border border-slate-200"
                  style={{ background: f.swatch }}
                />
                <span className="line-clamp-1 text-[11px] font-bold text-slate-900">
                  {f.name}
                </span>
              </button>
            ))}
          </div>
        )}

        {settingsTab === "gesture" && (
          <div className="space-y-3" aria-label="LDR Gesture Magic">
            <div className="flex min-h-11 items-center justify-between">
              <span id="ldr-gesture-label" className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Hand size={13} aria-hidden="true" /> Gesture Magic (fotoKitaBlur)
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={gestureEnabled}
                aria-labelledby="ldr-gesture-label"
                onClick={() => setGestureEnabled((v) => !v)}
                className={`relative h-6 w-11 rounded-full transition before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] ${
                  gestureEnabled ? "bg-sky-700" : "bg-slate-500"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                    gestureEnabled ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </div>

            {gestureEnabled && (
              <div className="space-y-2.5">
                <div className="grid gap-1.5">
                  {(
                    [
                      {
                        id: "facetime",
                        label: "Balon & 8 Reaksi FaceTime (iPhone)",
                        desc: "Peace untuk balon, 2 tangan hati, konfeti, kembang api, hujan, laser",
                      },
                      {
                        id: "bokeh",
                        label: canUseBokeh ? "Background Bokeh (Pro)" : "Background Bokeh (Khusus Pro)",
                        desc: "Blur background tema secara halus",
                      },
                      { id: "blur", label: "FotoKitaBlur Layar", desc: "Gaussian blur 51x51 seluruh frame" },
                      { id: "shutter", label: "Hands-Free Shutter", desc: "Tahan Peace 1,5 dtk untuk countdown" },
                    ] as const
                  ).map((opt) => {
                    const lockedBokeh = opt.id === "bokeh" && !canUseBokeh;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (lockedBokeh) {
                            setNotice("Mode Background Bokeh tersedia di paket FotoKita Pro (/pricing).");
                            return;
                          }
                          setPeaceAction(opt.id);
                        }}
                        aria-pressed={peaceAction === opt.id && !lockedBokeh}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${
                          peaceAction === opt.id && !lockedBokeh
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                        }`}
                      >
                        {opt.label}
                        <span className="block text-xs font-normal">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                    <label htmlFor="ldr-blur-slider">Intensitas Blur / Bokeh</label>
                    <span>{blurIntensity}%</span>
                  </div>
                  <input
                    id="ldr-blur-slider"
                    type="range"
                    min={20}
                    max={100}
                    value={blurIntensity}
                    onChange={(e) => setBlurIntensity(Number(e.target.value))}
                    className="range-studio w-full"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs font-semibold text-slate-900">
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showSkeleton}
                      onChange={(e) => setShowSkeleton(e.target.checked)}
                      className="h-4 w-4 accent-sky-700"
                    />
                    Kerangka 21 Sendi
                  </label>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={extraGestures}
                      onChange={(e) => setExtraGestures(e.target.checked)}
                      className="h-4 w-4 accent-sky-700"
                    />
                    Jempol ganti slot, Kepalan batal
                  </label>
                </div>

                <div className="space-y-1.5 rounded-xl border border-slate-300 bg-slate-50 p-2.5">
                  <p className="text-[11px] font-bold text-slate-700">
                    Coba langsung 8 efek FaceTime
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FACETIME_REACTIONS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => ldrReactionEngine.trigger(item.id)}
                        className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left transition hover:border-sky-600 hover:bg-sky-50 active:bg-sky-100"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.accentColor }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-extrabold text-slate-900">
                            {item.label}
                          </span>
                          <span className="block truncate text-[10px] text-slate-600">
                            {item.gestureHint}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-md bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-900">
                  <span>Gestur: {handActive ? detectedGesture : "none"}</span>
                  <span>{effectiveHandDelegate ?? "Memuat..."}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </StudioPopover>
    </>
  );
}
