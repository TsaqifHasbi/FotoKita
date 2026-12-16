"use client";

import { FlipHorizontal2, Timer, Volume2, VolumeX, Zap, Hand } from "lucide-react";
import type { CameraInfo } from "@/hooks/useCameraStream";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import type { TimerSeconds } from "@/types/photobooth";

const seg = (active: boolean) =>
  `inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
    active
      ? "border-slate-900 bg-slate-900 text-white"
      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
  }`;

export default function CaptureControls({
  camera,
  bare = false,
}: {
  camera: CameraInfo;
  bare?: boolean;
}) {
  const s = usePhotoboothStore();

  return (
    <section
      className={bare ? "space-y-4" : "studio-panel space-y-4 p-4"}
      aria-label="Kontrol kamera"
    >
      {!bare && <h2 className="text-sm font-extrabold text-slate-900">Kamera</h2>}

      <div>
        <label htmlFor="camera-select" className="mb-1 block text-xs font-bold text-slate-700">
          Pilih kamera
        </label>
        <select
          id="camera-select"
          value={s.selectedDeviceId ?? camera.activeDeviceId ?? ""}
          onChange={(e) => s.setDevice(e.target.value || null)}
          disabled={camera.devices.length === 0}
          className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900 disabled:opacity-50"
        >
          {camera.devices.length === 0 && <option value="">Kamera tidak tersedia</option>}
          {camera.devices.map((d, i) => (
            <option key={d.deviceId || i} value={d.deviceId}>
              {d.label || `Kamera ${i + 1}`}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={s.isMirrored}
          onClick={() => s.setMirrored(!s.isMirrored)}
          className={seg(s.isMirrored)}
        >
          <FlipHorizontal2 size={16} aria-hidden="true" /> Mirror
        </button>
        <button
          type="button"
          aria-pressed={s.isMuted}
          onClick={() => s.setMuted(!s.isMuted)}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition ${
            s.isMuted
              ? "border-red-700 bg-red-50 text-red-900 hover:bg-red-100"
              : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          }`}
        >
          {s.isMuted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          {s.isMuted ? "Suara mati" : "Suara"}
        </button>
      </div>

      <div>
        <p className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
          <Timer size={12} aria-hidden="true" /> Timer
        </p>
        <div className="flex gap-2">
          {([3, 5, 10] as TimerSeconds[]).map((t) => (
            <button key={t} type="button" aria-pressed={s.timerSeconds === t} onClick={() => s.setTimer(t)} className={seg(s.timerSeconds === t)}>
              {t} dtk
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs font-bold text-slate-700">Mode jepret</p>
        <div className="flex gap-2">
          <button type="button" aria-pressed={s.captureMode === "manual"} onClick={() => s.setCaptureMode("manual")} className={seg(s.captureMode === "manual")}>
            <Hand size={14} aria-hidden="true" /> Manual
          </button>
          <button type="button" aria-pressed={s.captureMode === "auto"} onClick={() => s.setCaptureMode("auto")} className={seg(s.captureMode === "auto")}>
            <Zap size={14} aria-hidden="true" /> Otomatis
          </button>
        </div>
        {s.captureMode === "auto" && (
          <p className="mt-1.5 text-xs text-slate-600">
            Mode otomatis memotret semua slot kosong berurutan setelah tombol Jepret ditekan.
          </p>
        )}
      </div>
    </section>
  );
}
