"use client";

import { Hand, Loader2, Sparkles } from "lucide-react";
import {
  FACETIME_REACTIONS,
  studioReactionEngine,
} from "@/lib/canvas/facetimeReactions";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import { useTelemetryStore } from "@/store/useTelemetryStore";

const GESTURE_LABEL: Record<string, string> = {
  "heart-hands": "Hati dua tangan",
  peace: "Peace (dua jari)",
  rock: "Rock On",
  "thumbs-up": "Jempol naik",
  "thumbs-down": "Jempol turun",
  "open-palm": "Telapak terbuka",
  fist: "Kepalan",
  none: "Tidak ada",
};

function Toggle({
  checked,
  onChange,
  label,
  hint,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  id: string;
}) {
  return (
    <div className="flex min-h-11 items-start justify-between gap-3">
      <label htmlFor={id}>
        <span className="block text-sm font-bold text-slate-900">{label}</span>
        {hint && <span className="block text-xs text-slate-600">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative -my-2.5 grid h-11 w-14 shrink-0 place-items-center"
      >
        <span
          className={`relative block h-6 w-11 rounded-full transition ${
            checked ? "bg-sky-700" : "bg-slate-500"
          }`}
        >
          <span
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
              checked ? "left-[22px]" : "left-0.5"
            }`}
          />
        </span>
      </button>
    </div>
  );
}

const modeBtn = (active: boolean) =>
  `min-h-11 rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition ${
    active
      ? "border-slate-900 bg-slate-900 text-white"
      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
  }`;

export default function GestureMagicPanel({ bare = false }: { bare?: boolean }) {
  const g = usePhotoboothStore((s) => s.gesture);
  const setGesture = usePhotoboothStore((s) => s.setGesture);
  const status = useTelemetryStore((s) => s.visionStatus);
  const delegate = useTelemetryStore((s) => s.delegate);
  const gesture = useTelemetryStore((s) => s.gesture);
  const handCount = useTelemetryStore((s) => s.handCount);

  return (
    <section
      className={bare ? "space-y-4" : "studio-panel space-y-4 p-4"}
      aria-label="Gesture Magic"
    >
      {(!bare || g.enabled) && (
        <div className="flex items-center justify-between">
          {!bare ? (
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Hand size={14} aria-hidden="true" /> Gesture Magic
            </h2>
          ) : (
            <span className="text-xs font-bold text-slate-700">Status model tangan</span>
          )}
          {g.enabled && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                status === "error"
                  ? "bg-red-100 text-red-900"
                  : status === "ready"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-slate-200 text-slate-900"
              }`}
            >
              {status === "loading" && (
                <Loader2 size={11} className="animate-spin" aria-hidden="true" />
              )}
              {status === "ready" && `Siap (${delegate ?? "..."})`}
              {status === "loading" && "Memuat model"}
              {status === "error" && "Gagal memuat"}
            </span>
          )}
        </div>
      )}

      <Toggle
        id="gm-enabled"
        checked={g.enabled}
        onChange={(v) => setGesture({ enabled: v })}
        label="Aktifkan Gesture Magic"
        hint="Deteksi tangan lewat MediaPipe, diproses di browser."
      />

      {g.enabled && (
        <>
          <Toggle
            id="gm-facetime"
            checked={g.facetimeReactions}
            onChange={(v) => setGesture({ facetimeReactions: v })}
            label="Reaksi FaceTime iPhone (8 Gestur)"
            hint="Hati, balon, konfeti, kembang api, hujan badai, sinar laser, dan bubble jempol."
          />

          <div>
            <p className="mb-1 text-xs font-bold text-slate-700">Aksi gestur Peace (1 tangan)</p>
            <div className="grid gap-2">
              <button
                type="button"
                aria-pressed={g.peaceMode === "facetime"}
                onClick={() => setGesture({ peaceMode: "facetime", facetimeReactions: true })}
                className={modeBtn(g.peaceMode === "facetime")}
              >
                Balon FaceTime (iPhone)
                <span className="block text-xs font-medium">
                  1 tangan Peace memunculkan balon terbang, 2 tangan Peace konfeti
                </span>
              </button>
              <button
                type="button"
                aria-pressed={g.peaceMode === "blur"}
                onClick={() => setGesture({ peaceMode: "blur" })}
                className={modeBtn(g.peaceMode === "blur")}
              >
                Mode FotoKitaBlur (blur layar)
                <span className="block text-xs font-medium">
                  Tahan 1 Peace untuk blur layar, 2 Peace tetap konfeti FaceTime
                </span>
              </button>
              <button
                type="button"
                aria-pressed={g.peaceMode === "shutter"}
                onClick={() => setGesture({ peaceMode: "shutter" })}
                className={modeBtn(g.peaceMode === "shutter")}
              >
                Mode rana tanpa sentuh
                <span className="block text-xs font-medium">
                  Tahan 1 Peace 1,5 detik untuk mulai hitung mundur foto
                </span>
              </button>
            </div>
          </div>

          {g.peaceMode === "blur" && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
                <label htmlFor="blur-intensity">Intensitas blur</label>
                <span className="tabular-nums">{g.blurIntensity}%</span>
              </div>
              <input
                id="blur-intensity"
                type="range"
                min={20}
                max={100}
                value={g.blurIntensity}
                onChange={(e) => setGesture({ blurIntensity: Number(e.target.value) })}
                className="range-studio w-full"
              />
            </div>
          )}

          {g.facetimeReactions && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Sparkles size={13} aria-hidden="true" /> 8 Gestur FaceTime (Klik untuk coba)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FACETIME_REACTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => studioReactionEngine.trigger(r.id, { x: 0.5, y: 0.55 })}
                    className="flex min-h-11 flex-col justify-center rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-left transition hover:border-slate-500 hover:bg-slate-100 active:bg-slate-200"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: r.accentColor }}
                        aria-hidden="true"
                      />
                      <span>{r.label}</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-600">{r.gestureHint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Toggle
            id="gm-skeleton"
            checked={g.showSkeleton}
            onChange={(v) => setGesture({ showSkeleton: v })}
            label="Tampilkan kerangka tangan"
            hint="21 titik sendi dan garis kerangka."
          />
          <Toggle
            id="gm-extra"
            checked={g.extraGesturesEnabled}
            onChange={(v) => setGesture({ extraGesturesEnabled: v })}
            label="Kontrol slot via gestur"
            hint="Kepalan untuk batal hitung mundur (dan jempol ganti slot saat reaksi FaceTime mati)."
          />

          <div className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900">
            <span>Terdeteksi: {GESTURE_LABEL[gesture] ?? "Tidak ada"}</span>
            <span className="tabular-nums">{handCount} tangan</span>
          </div>
        </>
      )}
    </section>
  );
}
