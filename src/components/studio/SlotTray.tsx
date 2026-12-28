"use client";

import { useEffect, useRef } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { LAYOUT_LIST, LAYOUTS } from "@/lib/canvas/layouts";
import { renderProcessedFrame } from "@/lib/canvas/renderPipeline";
import { loadImage } from "@/lib/stickers/stickerCatalog";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import type { CapturedSlot } from "@/types/photobooth";

function SlotThumb({ slot, ratio }: { slot: CapturedSlot; ratio: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const filterId = usePhotoboothStore((s) => s.filterId);
  const brightness = usePhotoboothStore((s) => s.brightness);
  const contrast = usePhotoboothStore((s) => s.contrast);

  useEffect(() => {
    let cancelled = false;
    loadImage(slot.rawDataUrl)
      .then((img) => {
        const c = ref.current;
        if (!c || cancelled) return;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        renderProcessedFrame(ctx, img, 0, 0, c.width, c.height, {
          filterId,
          brightness,
          contrast,
          isMirrored: slot.isMirrored,
          blurAmount: slot.capturedBlurAmount,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slot, filterId, brightness, contrast]);

  const w = 160;
  return <canvas ref={ref} width={w} height={Math.round(w / ratio)} className="h-full w-full" />;
}

export default function SlotTray({ compactLayoutSwitch = false }: { compactLayoutSwitch?: boolean }) {
  const layoutId = usePhotoboothStore((s) => s.layoutId);
  const slots = usePhotoboothStore((s) => s.slots);
  const active = usePhotoboothStore((s) => s.activeSlotIndex);
  const setActive = usePhotoboothStore((s) => s.setActiveSlot);
  const clearSlot = usePhotoboothStore((s) => s.clearSlot);
  const clearAll = usePhotoboothStore((s) => s.clearAllSlots);
  const setLayout = usePhotoboothStore((s) => s.setLayout);
  const setStep = usePhotoboothStore((s) => s.setStep);

  const layout = LAYOUTS[layoutId];
  const filled = slots.filter(Boolean).length;
  const allFilled = filled === slots.length;

  return (
    <section className="studio-panel space-y-4 p-4" aria-label="Slot foto">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">{layout.name}</h2>
          <p className="text-[11px] font-semibold text-slate-600">{layout.description}</p>
        </div>
        <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-900 tabular-nums">
          {filled}/{slots.length} terisi
        </span>
      </div>

      {!compactLayoutSwitch && (
        <div className="flex flex-wrap gap-1.5">
          {LAYOUT_LIST.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={l.id === layoutId}
              onClick={() => setLayout(l.id)}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3 text-xs font-bold transition ${
                l.id === layoutId
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
              }`}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      <div className={`grid gap-2 ${slots.length === 1 ? "grid-cols-1" : slots.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4"}`}>
        {slots.map((slot, i) => {
          const r = layout.slots[i];
          const isActive = i === active;
          return (
            <div key={i} className="relative">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={slot ? `Foto ulang slot ${i + 1}` : `Pilih slot ${i + 1}`}
                aria-pressed={isActive}
                className={`relative block min-h-11 w-full overflow-hidden rounded-xl bg-slate-100 transition ${
                  isActive ? "ring-2 ring-sky-700" : "ring-1 ring-slate-300 hover:ring-slate-500"
                }`}
                style={{ aspectRatio: `${r.w} / ${r.h}` }}
              >
                {slot ? (
                  <SlotThumb slot={slot} ratio={r.w / r.h} />
                ) : (
                  <span className="grid h-full w-full place-items-center pb-4 text-xl font-extrabold text-slate-600 tabular-nums">{i + 1}</span>
                )}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 bg-sky-700 py-0.5 text-center text-[10px] font-extrabold text-white">
                    {slot ? "Foto ulang" : "Aktif"}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-600">Klik slot untuk Smart Retake: hanya slot tersebut yang difoto ulang.</p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={clearAll}
          disabled={filled === 0}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
        >
          <RefreshCw size={14} aria-hidden="true" /> Ulangi semua
        </button>
        <button
          type="button"
          onClick={() => clearSlot(active)}
          disabled={!slots[active]}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-sm font-bold text-slate-900 transition hover:bg-red-50 hover:text-red-900 active:bg-red-100 disabled:opacity-50"
        >
          <Trash2 size={14} aria-hidden="true" /> Hapus slot {active + 1}
        </button>
        <button
          type="button"
          onClick={() => setStep("edit")}
          disabled={filled === 0}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50 ${
            allFilled
              ? "bg-sky-700 text-white hover:bg-sky-800 active:bg-sky-900"
              : "border border-slate-600 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          }`}
        >
          Lanjut ke editor
        </button>
      </div>
    </section>
  );
}
