"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Download,
  Loader2,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  AnimatedMomentExportBox,
  ClubAnthemControls,
  CustomColorControls,
  PatternColorControls,
  StickerPickerPanel,
  type AnimationExportMode,
} from "@/components/common/FrameExtrasSection";
import FilterBar from "@/components/studio/FilterBar";
import { usePublicAssets, useViewer } from "@/hooks/useViewer";
import { trackFrameExportUsage } from "@/lib/analytics/clientFrameTelemetry";
import {
  GRADIENT_PRESETS,
  PATTERN_PRESETS,
  SOLID_PRESETS,
  frameCss,
} from "@/lib/canvas/framePresets";
import { LAYOUTS } from "@/lib/canvas/layouts";
import { exportLiveMoment, exportStripCycleMoment } from "@/lib/canvas/liveMomentExporter";
import { renderProcessedFrame } from "@/lib/canvas/renderPipeline";
import {
  downloadStripPng,
  renderStrip,
  type StripOptions,
} from "@/lib/canvas/stripComposer";
import { loadImage, stickerDataUri } from "@/lib/stickers/stickerCatalog";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";
import type { PlacedSticker } from "@/types/photobooth";

type Tab = "frame" | "text" | "sticker" | "filter";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "frame", label: "Frame" },
  { id: "text", label: "Teks" },
  { id: "sticker", label: "Stiker" },
  { id: "filter", label: "Filter" },
];

const BASE_STICKER = 0.18;

type DragMode = "move" | "resize" | "rotate";

function StickerLayer({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const stickers = usePhotoboothStore((s) => s.stickers);
  const selected = usePhotoboothStore((s) => s.selectedStickerId);
  const select = usePhotoboothStore((s) => s.selectSticker);
  const update = usePhotoboothStore((s) => s.updateSticker);
  const drag = useRef<{
    id: string;
    mode: DragMode;
    px: number;
    py: number;
    ox: number;
    oy: number;
  } | null>(null);

  const begin = (e: ReactPointerEvent, st: PlacedSticker, mode: DragMode) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    select(st.instanceId);
    drag.current = {
      id: st.instanceId,
      mode,
      px: e.clientX,
      py: e.clientY,
      ox: st.x,
      oy: st.y,
    };
  };

  const move = (e: ReactPointerEvent, st: PlacedSticker) => {
    const d = drag.current;
    const box = containerRef.current?.getBoundingClientRect();
    if (!d || d.id !== st.instanceId || !box) return;
    if (d.mode === "move") {
      const x = Math.min(1, Math.max(0, d.ox + (e.clientX - d.px) / box.width));
      const y = Math.min(1, Math.max(0, d.oy + (e.clientY - d.py) / box.height));
      update(st.instanceId, { x, y });
      return;
    }
    const cx = box.left + st.x * box.width;
    const cy = box.top + st.y * box.height;
    if (d.mode === "resize") {
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const half = box.width * BASE_STICKER * 0.7071;
      update(st.instanceId, { scale: Math.min(4, Math.max(0.3, dist / half)) });
    } else {
      const ang = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
      update(st.instanceId, { rotation: Math.round(ang) });
    }
  };

  const end = () => {
    drag.current = null;
  };

  return (
    <>
      {stickers.map((st) => {
        const isSel = st.instanceId === selected;
        return (
          <div
            key={st.instanceId}
            className="absolute touch-none select-none"
            style={{
              left: `${st.x * 100}%`,
              top: `${st.y * 100}%`,
              width: `${BASE_STICKER * st.scale * 100}%`,
              aspectRatio: "1 / 1",
              transform: `translate(-50%, -50%) rotate(${st.rotation}deg)`,
              zIndex: isSel ? 20 : 10,
            }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-label={`Stiker ${st.stickerId}`}
              onPointerDown={(e) => begin(e, st, "move")}
              onPointerMove={(e) => move(e, st)}
              onPointerUp={end}
              onPointerCancel={end}
                className={`h-full w-full cursor-move ${
                  isSel ? "outline-dashed outline-2 outline-offset-2 outline-sky-700" : ""
                }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={stickerDataUri(st.stickerId)}
                alt=""
                draggable={false}
                className="pointer-events-none h-full w-full"
              />
            </div>
            {isSel && (
              <>
                <div
                  role="slider"
                  aria-label="Resize stiker"
                  aria-valuenow={Math.round(st.scale * 100)}
                  onPointerDown={(e) => begin(e, st, "resize")}
                  onPointerMove={(e) => move(e, st)}
                  onPointerUp={end}
                  onPointerCancel={end}
                  className="absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-white bg-sky-700 shadow"
                />
                <div
                  role="slider"
                  aria-label="Rotate stiker"
                  aria-valuenow={st.rotation}
                  onPointerDown={(e) => begin(e, st, "rotate")}
                  onPointerMove={(e) => move(e, st)}
                  onPointerUp={end}
                  onPointerCancel={end}
                  className="absolute -top-8 left-1/2 grid h-6 w-6 -translate-x-1/2 cursor-grab place-items-center rounded-full border-2 border-white bg-slate-900 text-white shadow"
                >
                  <RotateCw size={12} aria-hidden="true" />
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

export default function PostPhotoEditor() {
  const { viewer } = useViewer();
  const { assets } = usePublicAssets();

  const layoutId = usePhotoboothStore((s) => s.layoutId);
  const slots = usePhotoboothStore((s) => s.slots);
  const filterId = usePhotoboothStore((s) => s.filterId);
  const brightness = usePhotoboothStore((s) => s.brightness);
  const contrast = usePhotoboothStore((s) => s.contrast);
  const frameStyle = usePhotoboothStore((s) => s.frameStyle);
  const caption = usePhotoboothStore((s) => s.caption);
  const showTimestamp = usePhotoboothStore((s) => s.showTimestamp);
  const stickers = usePhotoboothStore((s) => s.stickers);
  const selectedId = usePhotoboothStore((s) => s.selectedStickerId);
  const ldrMeta = usePhotoboothStore((s) => s.ldrMeta);
  const setFrameStyle = usePhotoboothStore((s) => s.setFrameStyle);
  const setCaption = usePhotoboothStore((s) => s.setCaption);
  const setShowTimestamp = usePhotoboothStore((s) => s.setShowTimestamp);
  const addSticker = usePhotoboothStore((s) => s.addSticker);
  const updateSticker = usePhotoboothStore((s) => s.updateSticker);
  const removeSticker = usePhotoboothStore((s) => s.removeSticker);
  const selectSticker = usePhotoboothStore((s) => s.selectSticker);
  const setStep = usePhotoboothStore((s) => s.setStep);

  const [tab, setTab] = useState<Tab>("frame");
  const [downloading, setDownloading] = useState(false);
  const [animMode, setAnimMode] = useState<AnimationExportMode>("strip-cycle");
  const [exportingMoment, setExportingMoment] = useState<"webm" | "gif" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pngRef = useRef<HTMLInputElement>(null);
  const layout = LAYOUTS[layoutId];

  const catalogFrames = useMemo(
    () => assets.filter((a) => a.type === "frame"),
    [assets],
  );
  const catalogStickers = useMemo(
    () => assets.filter((a) => a.type === "sticker"),
    [assets],
  );

  const stripOpts: StripOptions = useMemo(
    () => ({
      layoutId,
      slots,
      filterId,
      brightness,
      contrast,
      frameStyle,
      caption,
      showTimestamp,
      stickers,
      ldrMeta,
      includeWatermark: viewer.includeWatermark,
    }),
    [
      layoutId,
      slots,
      filterId,
      brightness,
      contrast,
      frameStyle,
      caption,
      showTimestamp,
      stickers,
      ldrMeta,
      viewer.includeWatermark,
    ],
  );

  const previewKey = useMemo(
    () =>
      JSON.stringify([
        layoutId,
        filterId,
        brightness,
        contrast,
        frameStyle,
        caption,
        showTimestamp,
        ldrMeta,
        viewer.includeWatermark,
      ]),
    [
      layoutId,
      filterId,
      brightness,
      contrast,
      frameStyle,
      caption,
      showTimestamp,
      ldrMeta,
      viewer.includeWatermark,
    ],
  );

  useEffect(() => {
    let stale = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = usePhotoboothStore.getState();
    void renderStrip(
      canvas,
      {
        layoutId: s.layoutId,
        slots: s.slots,
        filterId: s.filterId,
        brightness: s.brightness,
        contrast: s.contrast,
        frameStyle: s.frameStyle,
        caption: s.caption,
        showTimestamp: s.showTimestamp,
        stickers: [],
        ldrMeta: s.ldrMeta,
        showPlaceholders: true,
        includeWatermark: viewer.includeWatermark,
      },
      1,
      () => stale,
    ).catch(() => setError("Gagal merender preview."));
    return () => {
      stale = true;
    };
  }, [previewKey, slots, viewer.includeWatermark]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) {
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        removeSticker(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, removeSticker]);

  const selected = stickers.find((s) => s.instanceId === selectedId) ?? null;

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadStripPng(stripOpts);
      trackFrameExportUsage(frameStyle, "solo", "png");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunduh.");
    } finally {
      setDownloading(false);
    }
  };

  const handleExportLiveMoment = async (format: "webm" | "gif") => {
    if (!viewer.canExportLiveMoment) {
      setError("Export Live Moment (WebM/GIF) khusus pelanggan FotoKita Pro.");
      return;
    }
    const filledSlots = slots.filter((s): s is NonNullable<typeof s> => s !== null);
    if (filledSlots.length === 0) {
      setError("Ambil minimal 1 slot foto terlebih dahulu.");
      return;
    }

    setExportingMoment(format);
    setError(null);
    try {
      if (animMode === "strip-cycle") {
        const multiSlot = layout.slots.length >= 2 && filledSlots.length >= 2;
        const cycleCount = multiSlot
          ? filledSlots.length
          : layout.slots.length >= 2
            ? layout.slots.length
            : 4;
        await exportStripCycleMoment({
          baseWidth: layout.width,
          baseHeight: layout.height,
          frameCount: cycleCount,
          format,
          filenameBase: `fotokita-moment-${layoutId}-${Date.now()}`,
          renderStep: async (canvas, stepIdx, scale) => {
            const cycledSlots = multiSlot
              ? layout.slots.map((_, idx) => filledSlots[(idx + stepIdx) % filledSlots.length])
              : layout.slots.map((_, idx) =>
                  layout.slots.length >= 2
                    ? idx === stepIdx % layout.slots.length
                      ? filledSlots[0]
                      : null
                    : filledSlots[0],
                );
            await renderStrip(
              canvas,
              {
                ...stripOpts,
                slots: cycledSlots,
                showPlaceholders: !multiSlot && layout.slots.length >= 2,
              },
              scale,
            );
          },
        });
        trackFrameExportUsage(frameStyle, "solo", format);
        return;
      }

      const processedCanvases = await Promise.all(
        filledSlots.map(async (slot) => {
          const img = await loadImage(slot.rawDataUrl);
          const rect = layout.slots[slot.slotIndex] ?? layout.slots[0];
          const c = document.createElement("canvas");
          c.width = rect.w;
          c.height = rect.h;
          const ctx = c.getContext("2d");
          if (ctx) {
            renderProcessedFrame(ctx, img, 0, 0, rect.w, rect.h, {
              filterId,
              brightness,
              contrast,
              isMirrored: slot.isMirrored,
              blurAmount: slot.capturedBlurAmount,
            });
          }
          return c;
        }),
      );

      await exportLiveMoment({
        sources: processedCanvases,
        accentBg: frameStyle.type === "solid" ? frameStyle.value : "#0f172a",
        caption: caption || "FotoKita Live Moment",
        format,
        filenameBase: `fotokita-moment-${layoutId}-${Date.now()}`,
      });
      trackFrameExportUsage(frameStyle, "solo", format);
      processedCanvases.forEach((c) => {
        c.width = 0;
        c.height = 0;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengekspor Live Moment.");
    } finally {
      setExportingMoment(null);
    }
  };

  const onPng = (file: File | undefined) => {
    if (!file) return;
    if (!viewer.canUploadCustomAssets) {
      setError("Upload frame PNG sendiri khusus pelanggan FotoKita Pro.");
      return;
    }
    if (file.type !== "image/png") {
      setError("Frame kustom harus berformat PNG.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setFrameStyle({ customOverlayUrl: String(reader.result) });
    };
    reader.onerror = () => setError("Gagal membaca file PNG.");
    reader.readAsDataURL(file);
  };

  const chip = (active: boolean) =>
    `inline-flex min-h-11 items-center justify-center rounded-xl border px-3.5 text-sm font-bold transition ${
      active
        ? "border-slate-900 bg-slate-900 text-white"
        : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
    }`;
  const swatchBtn = (active: boolean) =>
    `h-11 w-11 rounded-xl border-2 transition ${
      active ? "border-sky-700 ring-2 ring-sky-700/30" : "border-slate-300 hover:border-slate-600"
    }`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex flex-col items-center gap-4">
        <div
          className="relative w-full select-none"
          style={{ maxWidth: `min(100%, calc(72vh * ${layout.width / layout.height}))` }}
        >
          <div
            ref={stageRef}
            className="relative w-full overflow-hidden rounded-md border border-slate-300 bg-white shadow-[0_16px_32px_-14px_rgba(15,23,42,0.22)]"
            style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
            onPointerDown={() => selectSticker(null)}
          >
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full"
              aria-label="Preview strip"
            />
            <StickerLayer containerRef={stageRef} />
          </div>
        </div>
        {selected && (
          <div
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white p-1.5"
            role="toolbar"
            aria-label="Kontrol stiker"
          >
            <button
              type="button"
              aria-label="Putar kiri"
              onClick={() =>
                updateSticker(selected.instanceId, { rotation: selected.rotation - 15 })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Putar kanan"
              onClick={() =>
                updateSticker(selected.instanceId, { rotation: selected.rotation + 15 })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <RotateCw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Perkecil"
              onClick={() =>
                updateSticker(selected.instanceId, {
                  scale: Math.max(0.3, selected.scale - 0.15),
                })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Perbesar"
              onClick={() =>
                updateSticker(selected.instanceId, {
                  scale: Math.min(4, selected.scale + 0.15),
                })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Hapus stiker"
              onClick={() => removeSticker(selected.instanceId)}
              className="grid h-11 w-11 place-items-center rounded-lg text-red-800 hover:bg-red-50 active:bg-red-100"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <aside className="studio-panel flex h-fit flex-col gap-4 p-4">
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={chip(tab === t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "frame" && (
          <div className="space-y-5">
            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">Warna dasar</h3>
              <div className="flex flex-wrap gap-2">
                {SOLID_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.name}
                    aria-label={`Warna ${p.name}`}
                    onClick={() =>
                      setFrameStyle({ type: "solid", value: p.color, textColor: p.text })
                    }
                    className={swatchBtn(
                      frameStyle.type === "solid" && frameStyle.value === p.color,
                    )}
                    style={{ background: p.color }}
                  />
                ))}
              </div>
              <CustomColorControls
                idPrefix="solo"
                isSolid={frameStyle.type === "solid"}
                currentValue={frameStyle.value}
                onPickColor={(hex, textColor) =>
                  setFrameStyle({ type: "solid", value: hex, textColor })
                }
              />
            </div>

            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">Gradasi kertas</h3>
              <div className="flex flex-wrap gap-2">
                {GRADIENT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.name}
                    aria-label={`Gradient ${p.name}`}
                    onClick={() =>
                      setFrameStyle({ type: "gradient", value: p.id, textColor: p.text })
                    }
                    className={swatchBtn(
                      frameStyle.type === "gradient" && frameStyle.value === p.id,
                    )}
                    style={{ background: frameCss("gradient", p.id) }}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">Pola kertas</h3>
              <div className="flex flex-wrap gap-2">
                {PATTERN_PRESETS.map((p) => {
                  const active = frameStyle.type === "pattern" && frameStyle.value === p.id;
                  const customBg = active && !p.anthemId ? frameStyle.patternBg : undefined;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setFrameStyle({
                          type: "pattern",
                          value: p.id,
                          textColor: p.text,
                          patternBg: undefined,
                          patternFg: undefined,
                        })
                      }
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-bold transition ${
                        active
                          ? "border-sky-700 ring-2 ring-sky-700/30"
                          : "border-slate-300 hover:border-slate-600"
                      }`}
                      style={{
                        background: customBg ?? frameCss("pattern", p.id),
                        color: customBg ? frameStyle.textColor : p.text,
                      }}
                    >
                      {p.logoUrl && (
                        <Image
                          src={p.logoUrl}
                          alt=""
                          width={18}
                          height={18}
                          unoptimized
                          className="h-[18px] w-[18px] shrink-0 object-contain"
                        />
                      )}
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>
              <PatternColorControls
                idPrefix="solo"
                isPattern={frameStyle.type === "pattern"}
                patternId={frameStyle.value}
                patternBg={frameStyle.patternBg}
                patternFg={frameStyle.patternFg}
                onChangeColors={(bg, fg, textColor) =>
                  setFrameStyle({ patternBg: bg, patternFg: fg, textColor })
                }
                onResetColors={(presetText) =>
                  setFrameStyle({
                    patternBg: undefined,
                    patternFg: undefined,
                    textColor: presetText,
                  })
                }
              />
              <ClubAnthemControls
                idPrefix="solo"
                isPattern={frameStyle.type === "pattern"}
                patternId={frameStyle.value}
                logoSize={frameStyle.patternLogoSize}
                logoSpacing={frameStyle.patternLogoSpacing}
                onChangeLogoTiling={(patch) => setFrameStyle(patch)}
              />
            </div>

            {catalogFrames.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                  Frame katalog FotoKita
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {catalogFrames.map((af) => {
                    const locked = af.is_premium && !viewer.canUseProAssets;
                    const active = frameStyle.customOverlayUrl === af.file_url;
                    return (
                      <button
                        key={af.id}
                        type="button"
                        onClick={() => {
                          if (locked) {
                            setError(
                              `Frame "${af.name}" khusus FotoKita Pro. Buka halaman Harga & Pro untuk berlangganan.`,
                            );
                            return;
                          }
                          setError(null);
                          setFrameStyle({
                            customOverlayUrl: af.file_url,
                            customOverlayLayer: "above",
                          });
                        }}
                        className={`relative flex min-h-11 flex-col items-center gap-1 rounded-xl border p-2 text-left transition ${
                          active
                            ? "border-sky-700 bg-sky-50 ring-1 ring-sky-700"
                            : "border-slate-300 bg-white hover:border-slate-500 hover:bg-slate-50"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={af.file_url}
                          alt={af.name}
                          crossOrigin="anonymous"
                          width={64}
                          height={64}
                          className="h-12 w-full rounded-lg object-contain"
                        />
                        <span className="w-full truncate text-[11px] font-bold text-slate-900">
                          {af.name}
                        </span>
                        {af.is_premium && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                            {locked ? "Pro (Terkunci)" : "Pro"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800">
                  Unggah frame PNG sendiri
                </h3>
                {!viewer.canUploadCustomAssets && (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                    Fitur Pro
                  </span>
                )}
              </div>

              {viewer.canUploadCustomAssets ? (
                <>
                  <input
                    ref={pngRef}
                    type="file"
                    accept="image/png"
                    hidden
                    onChange={(e) => {
                      onPng(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => pngRef.current?.click()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-3.5 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                    >
                      <Upload size={14} aria-hidden="true" />
                      <span>Unggah PNG</span>
                    </button>
                    {frameStyle.customOverlayUrl && (
                      <button
                        type="button"
                        onClick={() => setFrameStyle({ customOverlayUrl: null })}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-300 bg-red-50 px-3 text-sm font-bold text-red-900 hover:bg-red-100"
                      >
                        <X size={14} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                  {frameStyle.customOverlayUrl && (
                    <div className="mt-2 flex gap-2">
                      {(["above", "below"] as const).map((l) => (
                        <button
                          key={l}
                          type="button"
                          aria-pressed={frameStyle.customOverlayLayer === l}
                          onClick={() => setFrameStyle({ customOverlayLayer: l })}
                          className={`flex-1 ${chip(
                            frameStyle.customOverlayLayer === l,
                          )} !px-2 !text-xs`}
                        >
                          {l === "above"
                            ? "Overlay di atas foto"
                            : "Background di bawah foto"}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Lock size={13} aria-hidden="true" />
                    <span>Unggah custom frame PNG khusus pelanggan FotoKita Pro.</span>
                  </p>
                  <Link
                    href="/pricing"
                    className="mt-2 inline-flex min-h-11 items-center font-extrabold text-sky-800 underline"
                  >
                    Lihat paket FotoKita Pro
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "text" && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="caption"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Caption
              </label>
              <input
                id="caption"
                value={caption}
                maxLength={40}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tulis caption..."
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
              />
            </div>
            <label className="flex min-h-11 items-center justify-between text-sm font-bold text-slate-900">
              <span>Tampilkan timestamp</span>
              <input
                type="checkbox"
                checked={showTimestamp}
                onChange={(e) => setShowTimestamp(e.target.checked)}
                className="h-5 w-5 accent-sky-700"
              />
            </label>
            <label className="flex min-h-11 items-center justify-between text-sm font-bold text-slate-900">
              <span>Warna teks</span>
              <input
                type="color"
                value={frameStyle.textColor}
                onChange={(e) => setFrameStyle({ textColor: e.target.value })}
                className="h-11 w-14 rounded-lg border border-slate-500 bg-white p-1"
              />
            </label>
          </div>
        )}

        {tab === "sticker" && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Klik untuk menambah stiker, lalu seret, ubah ukuran, atau putar di preview.
            </p>
            <StickerPickerPanel onSelectSticker={(id) => addSticker(id)} />

            {catalogStickers.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                  Stiker katalog tambahan
                </h3>
                <div className="grid grid-cols-4 gap-2">
                  {catalogStickers.map((cs) => {
                    const locked = cs.is_premium && !viewer.canUseProAssets;
                    return (
                      <button
                        key={cs.id}
                        type="button"
                        title={cs.name}
                        aria-label={`Tambah stiker ${cs.name}`}
                        onClick={() => {
                          if (locked) {
                            setError(`Stiker "${cs.name}" khusus pelanggan FotoKita Pro.`);
                            return;
                          }
                          setError(null);
                          addSticker(cs.file_url);
                        }}
                        className="relative grid aspect-square min-h-11 place-items-center rounded-xl border border-slate-300 bg-slate-50 p-2 transition hover:border-slate-500 hover:bg-slate-100"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cs.file_url}
                          alt={cs.name}
                          crossOrigin="anonymous"
                          width={64}
                          height={64}
                          className="h-full w-full object-contain"
                        />
                        {cs.is_premium && (
                          <span className="absolute right-1 top-1 rounded-md bg-amber-100 px-1 text-[9px] font-extrabold text-amber-900">
                            Pro
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "filter" && <FilterBar tone="light" hideHeading />}

        {error && (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
            {error}
          </p>
        )}

        <div className="mt-1 flex flex-col gap-2.5 border-t border-slate-200 pt-4">
          {viewer.includeWatermark ? (
            <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-800">
              <span>Watermark halus FotoKita aktif</span>
              <Link href="/pricing" className="inline-flex min-h-11 shrink-0 items-center px-1 font-extrabold text-sky-800 underline">
                Hapus dengan Pro
              </Link>
            </div>
          ) : (
            <p className="rounded-md bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">
              FotoKita Pro aktif: ekspor bersih tanpa watermark.
            </p>
          )}

          <button
            type="button"
            onClick={download}
            disabled={downloading}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={18} aria-hidden="true" />
            )}
            <span>Unduh PNG HD (2x)</span>
          </button>

          <AnimatedMomentExportBox
            canExport={viewer.canExportLiveMoment}
            mode={animMode}
            onModeChange={setAnimMode}
            exporting={exportingMoment}
            onExport={(fmt) => void handleExportLiveMoment(fmt)}
          />

          <button
            type="button"
            onClick={() => setStep("capture")}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          >
            <span>Foto ulang slot tertentu</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
