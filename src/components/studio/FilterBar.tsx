"use client";

import { RotateCcw } from "lucide-react";
import { FILTERS } from "@/lib/canvas/filters";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";

export default function FilterBar({
  tone = "dark",
  hideHeading = false,
}: {
  tone?: "dark" | "light";
  hideHeading?: boolean;
}) {
  const filterId = usePhotoboothStore((s) => s.filterId);
  const brightness = usePhotoboothStore((s) => s.brightness);
  const contrast = usePhotoboothStore((s) => s.contrast);
  const setFilter = usePhotoboothStore((s) => s.setFilter);
  const setBrightness = usePhotoboothStore((s) => s.setBrightness);
  const setContrast = usePhotoboothStore((s) => s.setContrast);
  const resetAdjust = usePhotoboothStore((s) => s.resetAdjust);
  const framed = tone === "dark";

  return (
    <section className={framed ? "studio-panel space-y-4 p-4" : "space-y-4"} aria-label="Filter warna live">
      <div className="flex items-center justify-between">
        {!hideHeading ? (
          <h2 className="text-sm font-extrabold text-slate-900">Filter warna</h2>
        ) : (
          <span className="text-xs font-bold text-slate-700">Pilih preset &amp; atur nada</span>
        )}
        <button
          type="button"
          onClick={resetAdjust}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200"
        >
          <RotateCcw size={12} aria-hidden="true" /> Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {FILTERS.map((f) => {
          const active = f.id === filterId;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={`flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl border bg-white p-2 text-center transition ${
                active ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-300 hover:border-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="h-9 w-full rounded-md border border-slate-200" style={{ background: f.swatch }} />
              <span className="text-[11px] font-bold leading-tight text-slate-900">{f.name}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
            <label htmlFor="f-brightness">Kecerahan</label>
            <span className="tabular-nums">{brightness > 0 ? `+${brightness}` : brightness}</span>
          </div>
          <input id="f-brightness" type="range" min={-40} max={40} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="range-studio w-full" />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
            <label htmlFor="f-contrast">Kontras</label>
            <span className="tabular-nums">{contrast > 0 ? `+${contrast}` : contrast}</span>
          </div>
          <input id="f-contrast" type="range" min={-40} max={40} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="range-studio w-full" />
        </div>
      </div>
    </section>
  );
}
