"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, ImagePlus, Loader2, VideoOff, X } from "lucide-react";
import { computeObjectCoverSourceRect } from "@/lib/canvas/cropMath";
import {
  FACETIME_REACTION_LABEL,
  studioReactionEngine,
} from "@/lib/canvas/facetimeReactions";
import { LAYOUTS } from "@/lib/canvas/layouts";
import { fileToDataUrl, loadAdminDemoPhoto } from "@/lib/canvas/photoInput";
import { useViewer } from "@/hooks/useViewer";
import { playShutter, playTick, unlockAudio } from "@/lib/audio/shutterSound";
import { useStudioLoop, type LoopCallbacks } from "@/hooks/useStudioLoop";
import type { CameraInfo } from "@/hooks/useCameraStream";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import { useTelemetryStore } from "@/store/useTelemetryStore";
import type { CapturedSlot } from "@/types/photobooth";

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>;
  camera: CameraInfo;
  actionExtra?: ReactNode;
  statusLine?: string;
}

function Ring({ progress, label, color }: { progress: number; label: string; color: string }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="104" height="104" viewBox="0 0 100 100" className="-rotate-90 drop-shadow-lg">
        <circle cx="50" cy="50" r={r} fill="rgba(2,6,23,0.55)" stroke="rgba(255,255,255,0.2)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progress)}
        />
      </svg>
      <span className="rounded-md bg-slate-950/80 px-3 py-1 text-xs font-bold text-white">{label}</span>
    </div>
  );
}

export default function CameraStage({ videoRef, camera, actionExtra, statusLine }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const blurRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const autoRef = useRef(false);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fillingDemo, setFillingDemo] = useState(false);
  const { viewer } = useViewer();

  const layoutId = usePhotoboothStore((s) => s.layoutId);
  const activeSlotIndex = usePhotoboothStore((s) => s.activeSlotIndex);
  const slotCount = LAYOUTS[layoutId].slots.length;
  const gestureEnabled = usePhotoboothStore((s) => s.gesture.enabled);
  const peaceMode = usePhotoboothStore((s) => s.gesture.peaceMode);
  const extras = usePhotoboothStore((s) => s.gesture.extraGesturesEnabled);
  const holdProgress = useTelemetryStore((s) => s.holdProgress);
  const thumbProgress = useTelemetryStore((s) => s.thumbProgress);
  const blurNow = useTelemetryStore((s) => s.blurNow);
  const visionStatus = useTelemetryStore((s) => s.visionStatus);
  const detectedGesture = useTelemetryStore((s) => s.gesture);
  const handCount = useTelemetryStore((s) => s.handCount);
  const activeReaction = useTelemetryStore((s) => s.activeReaction);

  const slotRect = LAYOUTS[layoutId].slots[Math.min(activeSlotIndex, slotCount - 1)];
  const ratio = slotRect.w / slotRect.h;
  const cameraReady = camera.status === "ready";

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const cancel = useCallback(() => {
    clearTimer();
    busyRef.current = false;
    autoRef.current = false;
    setBusy(false);
    setCountdown(null);
  }, []);

  const grabFrame = (): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    const c = document.createElement("canvas");
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0);

    // WYSIWYG: bake any active FaceTime reaction into the visible slot crop area
    const now = performance.now();
    if (studioReactionEngine.hasActive(now)) {
      const s = usePhotoboothStore.getState();
      const layout = LAYOUTS[s.layoutId];
      const sr = layout.slots[Math.min(s.activeSlotIndex, layout.slots.length - 1)];
      const crop = computeObjectCoverSourceRect(video.videoWidth, video.videoHeight, sr.w, sr.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(crop.sx, crop.sy, crop.sw, crop.sh);
      ctx.clip();
      if (s.isMirrored) {
        ctx.translate(crop.sx + crop.sw, crop.sy);
        ctx.scale(-1, 1);
      } else {
        ctx.translate(crop.sx, crop.sy);
      }
      studioReactionEngine.render(ctx, crop.sw, crop.sh, now);
      ctx.restore();
    }

    const url = c.toDataURL("image/jpeg", 0.92);
    c.width = 0;
    c.height = 0;
    return url;
  };

  const doCapture = (): boolean => {
    const s = usePhotoboothStore.getState();
    const url = grabFrame();
    if (!url) {
      setNotice("Gagal mengambil frame kamera.");
      return false;
    }
    const idx = Math.min(s.activeSlotIndex, s.slots.length - 1);
    const meta = s.ldrMeta;
    const slot: CapturedSlot = {
      id: `${Date.now()}-${idx}`,
      slotIndex: idx,
      rawDataUrl: url,
      isMirrored: s.isMirrored,
      // WYSIWYG: whatever blur is on screen at the moment of the shutter is baked into the slot.
      capturedBlurAmount: Math.round(blurRef.current),
      capturedAt: Date.now(),
      cityTag: s.layoutId === "ldr-split" ? (idx === 0 ? meta.cityA : meta.cityB) || undefined : undefined,
    };
    playShutter(s.isMuted);
    setFlash((f) => f + 1);
    s.setSlot(idx, slot);
    return true;
  };

  const startRef = useRef<() => void>(() => undefined);
  const startCountdown = useCallback(() => {
    if (busyRef.current) return;
    if (!cameraReady) {
      setNotice(
        viewer.isAdmin
          ? "Kamera belum aktif. Gunakan Unggah dari galeri atau Isi foto demo."
          : "Kamera belum aktif. Gunakan Unggah dari galeri.",
      );
      return;
    }
    setNotice(null);
    unlockAudio();
    const s0 = usePhotoboothStore.getState();
    busyRef.current = true;
    autoRef.current = s0.captureMode === "auto";
    setBusy(true);
    let n = s0.timerSeconds;
    setCountdown(n);
    playTick(s0.isMuted, false);
    clearTimer();
    timerRef.current = window.setInterval(() => {
      const s = usePhotoboothStore.getState();
      n -= 1;
      if (n > 0) {
        setCountdown(n);
        playTick(s.isMuted, n === 1);
        return;
      }
      clearTimer();
      setCountdown(null);
      doCapture();
      const st = usePhotoboothStore.getState();
      const hasEmpty = st.slots.some((x) => x === null);
      if (autoRef.current && hasEmpty) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          busyRef.current = false;
          startRef.current();
        }, 1400);
      } else {
        busyRef.current = false;
        autoRef.current = false;
        setBusy(false);
      }
    }, 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraReady, viewer.isAdmin]);

  const callbacksRef = useRef<LoopCallbacks>({
    isBusy: () => false,
    onShutterGesture: () => undefined,
    onNextSlotGesture: () => undefined,
    onCancelGesture: () => undefined,
  });
  useEffect(() => {
    startRef.current = startCountdown;
    callbacksRef.current = {
      isBusy: () => busyRef.current,
      onShutterGesture: () => startCountdown(),
      onNextSlotGesture: () => {
        const s = usePhotoboothStore.getState();
        s.setActiveSlot((s.activeSlotIndex + 1) % s.slots.length);
      },
      onCancelGesture: () => cancel(),
    };
  }, [startCountdown, cancel]);

  useStudioLoop({ videoRef, canvasRef, hudRef, cameraReady, callbacksRef, blurRef });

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
        cancel();
      } else {
        startCountdown();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startCountdown, cancel]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimer();
      busyRef.current = false;
    };
  }, []);

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setNotice(null);
    try {
      for (let i = 0; i < files.length; i++) {
        const s = usePhotoboothStore.getState();
        if (i > 0 && !s.slots.some((x) => x === null)) break;
        const url = await fileToDataUrl(files[i]);
        const idx = s.activeSlotIndex;
        s.setSlot(idx, {
          id: `${Date.now()}-${idx}`,
          slotIndex: idx,
          rawDataUrl: url,
          isMirrored: false,
          capturedBlurAmount: 0,
          capturedAt: Date.now(),
        });
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Gagal memuat foto.");
    }
  };

  const fillDemo = async () => {
    if (!viewer.isAdmin || fillingDemo) return;
    setNotice(null);
    setFillingDemo(true);
    try {
      const s = usePhotoboothStore.getState();
      const targets: number[] = [];
      if (s.slots.some((x) => x === null)) {
        s.slots.forEach((x, i) => x === null && targets.push(i));
      } else {
        targets.push(s.activeSlotIndex);
      }
      const urls = await Promise.all(targets.map((idx) => loadAdminDemoPhoto(idx)));
      targets.forEach((idx, pos) => {
        usePhotoboothStore.getState().setSlot(idx, {
          id: `${Date.now()}-${idx}`,
          slotIndex: idx,
          rawDataUrl: urls[pos],
          isMirrored: false,
          capturedBlurAmount: 0,
          capturedAt: Date.now(),
        });
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Gagal memuat foto demo.");
    } finally {
      setFillingDemo(false);
    }
  };

  const showPeaceRing = gestureEnabled && peaceMode === "shutter" && holdProgress > 0 && !busy;
  const showThumbRing = gestureEnabled && extras && thumbProgress > 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <video ref={videoRef} playsInline muted autoPlay className="pointer-events-none absolute h-px w-px opacity-0" />

      <div
        className="relative w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-950"
        style={{ aspectRatio: `${slotRect.w} / ${slotRect.h}`, maxWidth: `min(100%, calc(58vh * ${ratio}))` }}
      >
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Preview kamera" />
        <canvas ref={hudRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-white tabular-nums">
            Slot {Math.min(activeSlotIndex, slotCount - 1) + 1}/{slotCount}
          </span>
          {activeReaction && (
            <span className="rounded-md bg-sky-700 px-2.5 py-1 text-xs font-bold text-white">
              FaceTime: {FACETIME_REACTION_LABEL[activeReaction]}
            </span>
          )}
          {gestureEnabled && visionStatus === "ready" && detectedGesture === "peace" && (
            <span className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white">
              Peace terdeteksi
            </span>
          )}
          {gestureEnabled && visionStatus === "ready" && detectedGesture !== "peace" && !activeReaction && (
            <span className="rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-white">
              {handCount > 0 ? "Tangan terdeteksi · buat gestur" : "Gesture aktif · siap deteksi"}
            </span>
          )}
          {gestureEnabled && blurNow > 3 && (
            <span className="rounded-md bg-sky-800 px-2.5 py-1 text-xs font-bold text-white">FotoKitaBlur aktif</span>
          )}
          {gestureEnabled && visionStatus === "loading" && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-white">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" /> Memuat model tangan...
            </span>
          )}
          {gestureEnabled && visionStatus === "error" && (
            <span className="rounded-md bg-red-800 px-2.5 py-1 text-xs font-bold text-white">Model gestur gagal dimuat</span>
          )}
        </div>

        {camera.status !== "ready" && (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/85 p-6 text-center">
            {camera.status === "error" ? (
              <div className="max-w-xs">
                <VideoOff className="mx-auto mb-3 text-slate-300" size={34} aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-100">{camera.error}</p>
                <p className="mt-2 text-xs text-slate-300">Anda tetap bisa memakai tombol Unggah dari galeri di bawah.</p>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Menyalakan kamera...
              </div>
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
                exit={{ scale: 1.6, opacity: 0 }}
                transition={{ duration: 0.4 }}
                className="text-[9rem] font-black leading-none text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.6)]"
              >
                {countdown}
              </motion.span>
            )}
          </AnimatePresence>
          {showPeaceRing && <Ring progress={holdProgress} label="Tahan Peace untuk foto" color="#38bdf8" />}
          {!showPeaceRing && showThumbRing && <Ring progress={thumbProgress} label="Jempol: slot berikutnya" color="#34d399" />}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
        >
          <ImagePlus size={16} aria-hidden="true" /> Unggah dari galeri
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onUpload} />

        {busy ? (
          <button
            type="button"
            onClick={cancel}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-red-700 px-7 font-bold text-white transition hover:bg-red-800 active:bg-red-900"
          >
            <X size={18} aria-hidden="true" /> Batal
          </button>
        ) : (
          <button
            type="button"
            onClick={startCountdown}
            aria-label="Ambil foto (tekan tombol Spasi)"
            aria-keyshortcuts="Space"
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-sky-700 px-8 text-base font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
          >
            <Camera size={20} aria-hidden="true" />
            <span>Jepret</span>
            <kbd className="hidden rounded-md bg-sky-900/70 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-100 sm:inline-block">
              Spasi
            </kbd>
          </button>
        )}

        {viewer.isAdmin && (
          <button
            type="button"
            disabled={fillingDemo}
            onClick={fillDemo}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 disabled:opacity-60"
          >
            {fillingDemo ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus size={16} aria-hidden="true" />
            )}
            Isi foto demo
          </button>
        )}

        {actionExtra}
      </div>
      {statusLine && (
        <p className="text-center text-xs font-semibold text-slate-700 tabular-nums">
          {statusLine}
        </p>
      )}
      {notice && (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-900">
          {notice}
        </p>
      )}

      <AnimatePresence>
        {flash > 0 && (
          <motion.div
            key={flash}
            initial={{ opacity: 0.95 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="pointer-events-none fixed inset-0 z-[100] bg-white"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
