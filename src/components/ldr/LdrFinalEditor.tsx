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
  Check,
  Copy,
  Download,
  FlipHorizontal2,
  Layers,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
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
import { useViewer } from "@/hooks/useViewer";
import { trackFrameExportUsage } from "@/lib/analytics/clientFrameTelemetry";
import { FILTERS } from "@/lib/canvas/filters";
import {
  frameCss,
  GRADIENT_PRESETS,
  PATTERN_PRESETS,
  SOLID_PRESETS,
} from "@/lib/canvas/framePresets";
import { LAYOUTS } from "@/lib/canvas/layouts";
import { exportLiveMoment, exportStripCycleMoment } from "@/lib/canvas/liveMomentExporter";
import { getSavedPinGrant, uploadLdrImageBlob } from "@/lib/ldr/clientHelpers";
import {
  downloadLdrCompositePng,
  renderLdrCompositeStrip,
  renderLdrSlotsToCanvases,
  type RenderLdrStripOptions,
} from "@/lib/ldr/ldrComposer";
import { LDR_THEMES } from "@/lib/ldr/themes";
import { isProExclusiveTheme } from "@/lib/saas/plans";
import { stickerDataUri } from "@/lib/stickers/stickerCatalog";
import type {
  LdrDraftDTO,
  LdrEditorState,
  LdrSignedSlot,
  LdrSlotTransform,
  LdrThemeId,
} from "@/types/ldr";
import type { FilterId, PlacedSticker } from "@/types/photobooth";

type EditorTab = "pose" | "grading" | "frame" | "text" | "sticker";
const BASE_STICKER = 0.18;

interface LdrFinalEditorProps {
  draft: LdrDraftDTO;
  onDraftUpdated: (next: LdrDraftDTO) => void;
  onRetakePartner?: () => void;
}

export default function LdrFinalEditor({
  draft,
  onDraftUpdated,
  onRetakePartner,
}: LdrFinalEditorProps) {
  const { viewer } = useViewer();
  const layout = LAYOUTS[draft.layoutType];
  const slotCount = layout.slots.length;

  const [tab, setTab] = useState<EditorTab>("pose");
  const [themeBgId, setThemeBgId] = useState<LdrThemeId>(draft.themeBgId);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(draft.customBgSignedUrl);
  const [customBgPath, setCustomBgPath] = useState<string | null>(draft.customBgPath);
  const [filterPreset, setFilterPreset] = useState<FilterId>(draft.filterPreset);
  const [creatorSlots, setCreatorSlots] = useState<LdrSignedSlot[]>(draft.creatorSlots);
  const [partnerSlots, setPartnerSlots] = useState<LdrSignedSlot[]>(draft.partnerSlots);
  const [editorState, setEditorState] = useState<LdrEditorState>(draft.editorState);

  const [editSlotIdx, setEditSlotIdx] = useState(0);
  const [editTargetRole, setEditTargetRole] = useState<"creator" | "partner">("partner");
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [animMode, setAnimMode] = useState<AnimationExportMode>("strip-cycle");
  const [exportingMoment, setExportingMoment] = useState<"webm" | "gif" | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const framePngRef = useRef<HTMLInputElement>(null);
  const customBgInputRef = useRef<HTMLInputElement>(null);
  const stickerCounterRef = useRef(0);
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize" | "rotate";
    px: number;
    py: number;
    ox: number;
    oy: number;
  } | null>(null);

  const compositeOptions: RenderLdrStripOptions = useMemo(
    () => ({
      layoutType: draft.layoutType,
      captureMode: draft.captureMode,
      themeBgId,
      customBgUrl,
      filterPreset,
      creatorSlots: Array.from({ length: slotCount }, (_, i) => {
        const s = creatorSlots.find((x) => x.slotIndex === i);
        return s
          ? {
              slotIndex: i,
              url: s.signedUrl,
              transform: {
                scale: s.scale,
                x: s.x,
                y: s.y,
                flip: s.flip,
                layerOrder: s.layerOrder,
              },
              blurAmount: s.blurAmount,
              bokehAmount: s.bokehAmount,
            }
          : null;
      }),
      partnerSlots: Array.from({ length: slotCount }, (_, i) => {
        const s = partnerSlots.find((x) => x.slotIndex === i);
        return s
          ? {
              slotIndex: i,
              url: s.signedUrl,
              transform: {
                scale: s.scale,
                x: s.x,
                y: s.y,
                flip: s.flip,
                layerOrder: s.layerOrder,
              },
              blurAmount: s.blurAmount,
              bokehAmount: s.bokehAmount,
            }
          : null;
      }),
      editorState,
      renderStickersInCanvas: false,
      includeWatermark: viewer.includeWatermark,
    }),
    [
      draft.layoutType,
      draft.captureMode,
      slotCount,
      themeBgId,
      customBgUrl,
      filterPreset,
      creatorSlots,
      partnerSlots,
      editorState,
      viewer.includeWatermark,
    ],
  );

  // Render preview strip whenever options (excluding interactive DOM stickers) change
  useEffect(() => {
    let stale = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void renderLdrCompositeStrip(canvas, compositeOptions, 1, () => stale).catch(() =>
      setError("Gagal memperbarui preview strip."),
    );
    return () => {
      stale = true;
    };
  }, [compositeOptions]);

  const updatePersonTransform = (
    role: "creator" | "partner",
    slotIdx: number,
    patch: Partial<LdrSlotTransform>,
  ) => {
    const updater = (list: LdrSignedSlot[]) =>
      list.map((s) => (s.slotIndex === slotIdx ? { ...s, ...patch } : s));
    if (role === "creator") setCreatorSlots(updater);
    else setPartnerSlots(updater);
  };

  const activeTargetList = editTargetRole === "creator" ? creatorSlots : partnerSlots;
  const activeTargetSlot =
    activeTargetList.find((s) => s.slotIndex === editSlotIdx) ?? activeTargetList[0];

  const addSticker = (stickerId: string) => {
    stickerCounterRef.current += 1;
    const uid = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : String(stickerCounterRef.current);
    const instanceId = `ldr-st-${uid}-${stickerCounterRef.current}`;
    const offset = ((editorState.stickers.length % 5) - 2) * 0.04;
    const nextSticker: PlacedSticker = {
      instanceId,
      stickerId,
      x: 0.5 + offset,
      y: 0.45 + offset,
      scale: 1,
      rotation: 0,
    };
    setEditorState((prev) => ({
      ...prev,
      stickers: [...prev.stickers, nextSticker],
    }));
    setSelectedStickerId(instanceId);
  };

  const patchSticker = (instanceId: string, patch: Partial<PlacedSticker>) => {
    setEditorState((prev) => ({
      ...prev,
      stickers: prev.stickers.map((st) =>
        st.instanceId === instanceId ? { ...st, ...patch } : st,
      ),
    }));
  };

  const deleteSticker = (instanceId: string) => {
    setEditorState((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((st) => st.instanceId !== instanceId),
    }));
    if (selectedStickerId === instanceId) setSelectedStickerId(null);
  };

  const beginStickerDrag = (
    e: ReactPointerEvent,
    st: PlacedSticker,
    mode: "move" | "resize" | "rotate",
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedStickerId(st.instanceId);
    dragRef.current = {
      id: st.instanceId,
      mode,
      px: e.clientX,
      py: e.clientY,
      ox: st.x,
      oy: st.y,
    };
  };

  const moveStickerDrag = (e: ReactPointerEvent, st: PlacedSticker) => {
    const d = dragRef.current;
    const box = stageRef.current?.getBoundingClientRect();
    if (!d || d.id !== st.instanceId || !box) return;
    if (d.mode === "move") {
      patchSticker(st.instanceId, {
        x: Math.min(1, Math.max(0, d.ox + (e.clientX - d.px) / box.width)),
        y: Math.min(1, Math.max(0, d.oy + (e.clientY - d.py) / box.height)),
      });
      return;
    }
    const cx = box.left + st.x * box.width;
    const cy = box.top + st.y * box.height;
    if (d.mode === "resize") {
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const half = box.width * BASE_STICKER * 0.7071;
      patchSticker(st.instanceId, {
        scale: Math.min(4, Math.max(0.3, dist / half)),
      });
    } else {
      const ang = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
      patchSticker(st.instanceId, { rotation: Math.round(ang) });
    }
  };

  const endStickerDrag = () => {
    dragRef.current = null;
  };

  const handleSaveSharedEdits = async () => {
    setSaving(true);
    setError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const grant = getSavedPinGrant(draft.shareToken);
      if (grant) headers["x-ldr-pin-grant"] = grant;

      const res = await fetch(`/api/ldr/drafts/${draft.shareToken}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "save_editor",
          filterPreset,
          themeBgId,
          customBgPath,
          editorState,
          creatorSlots,
          partnerSlots,
        }),
      });
      const json = (await res.json()) as { draft?: LdrDraftDTO; error?: string };
      if (!res.ok || !json.draft) {
        throw new Error(json.error || "Gagal menyimpan perubahan.");
      }
      onDraftUpdated(json.draft);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadHd = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadLdrCompositePng(compositeOptions, draft.shareToken);
      trackFrameExportUsage(editorState.frameStyle, "ldr", "png");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunduh PNG HD.");
    } finally {
      setDownloading(false);
    }
  };

  const handleExportLdrMoment = async (format: "webm" | "gif") => {
    if (!viewer.canExportLiveMoment) {
      setError("Export Live Moment (WebM/GIF) khusus pelanggan FotoKita Pro.");
      return;
    }
    setExportingMoment(format);
    setError(null);
    try {
      if (animMode === "strip-cycle") {
        const cycleCount = slotCount >= 2 ? slotCount : 4;
        await exportStripCycleMoment({
          baseWidth: layout.width,
          baseHeight: layout.height,
          frameCount: cycleCount,
          format,
          filenameBase: `fotokita-ldr-${draft.shareToken.slice(0, 6)}`,
          renderStep: async (canvas, stepIdx, scale) => {
            const rotateBy = <T,>(list: T[]) =>
              list.map((_, idx) => list[(idx + stepIdx) % list.length]);
            await renderLdrCompositeStrip(
              canvas,
              {
                ...compositeOptions,
                creatorSlots:
                  slotCount >= 2
                    ? rotateBy(compositeOptions.creatorSlots)
                    : compositeOptions.creatorSlots,
                partnerSlots:
                  slotCount >= 2
                    ? rotateBy(compositeOptions.partnerSlots)
                    : compositeOptions.partnerSlots,
                renderStickersInCanvas: true,
              },
              scale,
            );
          },
        });
        trackFrameExportUsage(editorState.frameStyle, "ldr", format);
        return;
      }

      const canvases = await renderLdrSlotsToCanvases(compositeOptions);
      await exportLiveMoment({
        sources: canvases,
        accentBg:
          editorState.frameStyle.type === "solid"
            ? editorState.frameStyle.value
            : "#0f172a",
        caption: editorState.caption || "FotoKita LDR Live Moment",
        format,
        filenameBase: `fotokita-ldr-moment-${draft.shareToken.slice(0, 6)}`,
      });
      trackFrameExportUsage(editorState.frameStyle, "ldr", format);
      canvases.forEach((c) => {
        c.width = 0;
        c.height = 0;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengekspor Live Moment.");
    } finally {
      setExportingMoment(null);
    }
  };

  const handleCustomBgUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!viewer.canUploadCustomAssets) {
      setError("Upload background custom khusus pelanggan FotoKita Pro.");
      return;
    }
    setError(null);
    try {
      const uploaded = await uploadLdrImageBlob(file, "bg");
      const preview = URL.createObjectURL(file);
      setCustomBgPath(uploaded.storagePath);
      setCustomBgUrl(preview);
      setThemeBgId("custom");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah background.");
    }
  };

  const handleFramePngUpload = (file: File | undefined) => {
    if (!file) return;
    if (!viewer.canUploadCustomAssets) {
      setError("Upload custom frame PNG khusus pelanggan FotoKita Pro.");
      return;
    }
    if (file.type !== "image/png") {
      setError("Frame overlay kustom harus berformat PNG transparan.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setEditorState((prev) => ({
        ...prev,
        frameStyle: {
          ...prev.frameStyle,
          customOverlayUrl: String(reader.result),
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const copyResultUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const selectedSticker =
    editorState.stickers.find((s) => s.instanceId === selectedStickerId) ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_430px]">
      {/* Left: Live Unified Strip Stage + Interactive SVG Stickers */}
      <div className="flex flex-col items-center gap-4">
        <div
          className="relative w-full select-none"
          style={{
            maxWidth: `min(100%, calc(74vh * ${layout.width / layout.height}))`,
          }}
        >
          <div
            ref={stageRef}
            onPointerDown={() => setSelectedStickerId(null)}
            className="relative w-full overflow-hidden rounded-md border border-slate-300 bg-white shadow-[0_16px_32px_-14px_rgba(15,23,42,0.22)]"
            style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
          >
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full"
              aria-label="Preview Final Strip LDR"
            />

            {editorState.stickers.map((st) => {
              const isSel = st.instanceId === selectedStickerId;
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
                    zIndex: isSel ? 25 : 12,
                  }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Stiker ${st.stickerId}`}
                    onPointerDown={(e) => beginStickerDrag(e, st, "move")}
                    onPointerMove={(e) => moveStickerDrag(e, st)}
                    onPointerUp={endStickerDrag}
                    onPointerCancel={endStickerDrag}
                    className={`h-full w-full cursor-move ${
                      isSel
                        ? "outline-dashed outline-2 outline-offset-2 outline-sky-700"
                        : ""
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={stickerDataUri(st.stickerId)}
                      alt=""
                      crossOrigin={st.stickerId.startsWith("http") ? "anonymous" : undefined}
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
                        onPointerDown={(e) => beginStickerDrag(e, st, "resize")}
                        onPointerMove={(e) => moveStickerDrag(e, st)}
                        onPointerUp={endStickerDrag}
                        onPointerCancel={endStickerDrag}
                        className="absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-white bg-sky-700 shadow"
                      />
                      <div
                        role="slider"
                        aria-label="Rotate stiker"
                        aria-valuenow={st.rotation}
                        onPointerDown={(e) => beginStickerDrag(e, st, "rotate")}
                        onPointerMove={(e) => moveStickerDrag(e, st)}
                        onPointerUp={endStickerDrag}
                        onPointerCancel={endStickerDrag}
                        className="absolute -top-8 left-1/2 grid h-6 w-6 -translate-x-1/2 cursor-grab place-items-center rounded-full border-2 border-white bg-slate-900 text-white shadow"
                      >
                        <RotateCw size={12} aria-hidden="true" />
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {selectedSticker && (
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white p-1.5" role="toolbar" aria-label="Kontrol stiker">
            <button
              type="button"
              aria-label="Putar kiri"
              onClick={() =>
                patchSticker(selectedSticker.instanceId, {
                  rotation: selectedSticker.rotation - 15,
                })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Putar kanan"
              onClick={() =>
                patchSticker(selectedSticker.instanceId, {
                  rotation: selectedSticker.rotation + 15,
                })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <RotateCw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Perkecil"
              onClick={() =>
                patchSticker(selectedSticker.instanceId, {
                  scale: Math.max(0.3, selectedSticker.scale - 0.15),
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
                patchSticker(selectedSticker.instanceId, {
                  scale: Math.min(4, selectedSticker.scale + 0.15),
                })
              }
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Hapus stiker"
              onClick={() => deleteSticker(selectedSticker.instanceId)}
              className="grid h-11 w-11 place-items-center rounded-lg text-red-800 hover:bg-red-50 active:bg-red-100"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Right: Unified Final Studio Controls */}
      <aside className="studio-panel flex h-fit flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {(
            [
              { id: "pose", label: "Pose & Tema" },
              { id: "grading", label: "Color Grading" },
              { id: "frame", label: "Frame" },
              { id: "text", label: "Teks" },
              { id: "sticker", label: "Stiker" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition ${
                tab === t.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "pose" && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800">
                  Tema background bersama
                </h3>
                {viewer.canUploadCustomAssets ? (
                  <button
                    type="button"
                    onClick={() => customBgInputRef.current?.click()}
                    className="inline-flex min-h-11 items-center rounded-xl px-2 text-xs font-bold text-sky-800 hover:bg-slate-100"
                  >
                    + Unggah BG
                  </button>
                ) : (
                  <Link href="/pricing" className="inline-flex min-h-11 items-center rounded-xl px-2 text-xs font-bold text-amber-900 underline hover:bg-amber-50">
                    Unggah BG (Pro)
                  </Link>
                )}
                <input
                  ref={customBgInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  hidden
                  onChange={(e) => {
                    void handleCustomBgUpload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {LDR_THEMES.map((th) => {
                  const locked = isProExclusiveTheme(th.id) && !viewer.canUseProAssets;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setError(`Tema "${th.name}" khusus pelanggan FotoKita Pro.`);
                          return;
                        }
                        setError(null);
                        setThemeBgId(th.id);
                      }}
                      className={`min-h-11 rounded-xl border p-1.5 text-left transition ${
                        themeBgId === th.id
                          ? "border-sky-700 bg-sky-50 ring-1 ring-sky-700"
                          : "border-slate-300 bg-white hover:border-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className="relative h-9 w-full rounded-lg border border-black/10"
                        style={{ background: th.swatch }}
                      >
                        {isProExclusiveTheme(th.id) && (
                          <span className="absolute right-1 top-1 rounded-md bg-amber-100 px-1 text-[9px] font-extrabold text-amber-900">
                            Pro
                          </span>
                        )}
                      </div>
                      <span className="mt-1 block truncate text-[11px] font-bold text-slate-900">
                        {th.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeTargetSlot && (
              <div className="space-y-3 rounded-2xl border border-slate-300 bg-slate-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: slotCount }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setEditSlotIdx(i)}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                          editSlotIdx === i
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100"
                        }`}
                      >
                        Slot {i + 1}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 rounded-xl border border-slate-300 bg-white p-1">
                    {(["creator", "partner"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setEditTargetRole(r)}
                        className={`min-h-9 rounded-lg px-2.5 text-xs font-bold ${
                          editTargetRole === r
                            ? "bg-sky-700 text-white"
                            : "text-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        {r === "creator" ? "Orang A" : "Orang B"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                    <span>Scale (Zoom)</span>
                    <span className="tabular-nums">{Math.round(activeTargetSlot.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Scale zoom"
                    min={0.5}
                    max={1.7}
                    step={0.02}
                    value={activeTargetSlot.scale}
                    onChange={(e) =>
                      updatePersonTransform(editTargetRole, editSlotIdx, {
                        scale: Number(e.target.value),
                      })
                    }
                    className="range-studio w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                      <span>Posisi X</span>
                      <span className="tabular-nums">{Math.round(activeTargetSlot.x * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Posisi horizontal"
                      min={-0.48}
                      max={0.48}
                      step={0.02}
                      value={activeTargetSlot.x}
                      onChange={(e) =>
                        updatePersonTransform(editTargetRole, editSlotIdx, {
                          x: Number(e.target.value),
                        })
                      }
                      className="range-studio w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                      <span>Posisi Y</span>
                      <span className="tabular-nums">{Math.round(activeTargetSlot.y * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Posisi vertikal"
                      min={-0.38}
                      max={0.38}
                      step={0.02}
                      value={activeTargetSlot.y}
                      onChange={(e) =>
                        updatePersonTransform(editTargetRole, editSlotIdx, {
                          y: Number(e.target.value),
                        })
                      }
                      className="range-studio w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-pressed={activeTargetSlot.flip}
                    onClick={() =>
                      updatePersonTransform(editTargetRole, editSlotIdx, {
                        flip: !activeTargetSlot.flip,
                      })
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                      activeTargetSlot.flip
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    <FlipHorizontal2 size={13} aria-hidden="true" /> Flip
                  </button>

                  {draft.captureMode === "cutout" && (
                    <button
                      type="button"
                      onClick={() =>
                        updatePersonTransform(editTargetRole, editSlotIdx, {
                          layerOrder: activeTargetSlot.layerOrder === 1 ? 0 : 1,
                        })
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-500 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-100"
                    >
                      <Layers size={13} aria-hidden="true" /> Posisi:{" "}
                      {activeTargetSlot.layerOrder === 1 ? "Di Depan" : "Di Belakang"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "grading" && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-700">
              Global color grading diterapkan serentak pada Orang A, Orang B, dan Tema
              Background agar pencahayaan keduanya menyatu alami.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filterPreset === f.id}
                  onClick={() => setFilterPreset(f.id)}
                  className={`flex min-h-11 flex-col items-center gap-1 rounded-xl border bg-white p-2 transition ${
                    filterPreset === f.id
                      ? "border-slate-900 ring-1 ring-slate-900"
                      : "border-slate-300 hover:border-slate-500 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="h-10 w-full rounded-md border border-slate-200"
                    style={{ background: f.swatch }}
                  />
                  <span className="line-clamp-1 text-[11px] font-bold text-slate-900">
                    {f.name}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                  <span>Kecerahan</span>
                  <span className="tabular-nums">{editorState.brightness}</span>
                </div>
                <input
                  type="range"
                  aria-label="Kecerahan"
                  min={-35}
                  max={35}
                  value={editorState.brightness}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, brightness: Number(e.target.value) }))
                  }
                  className="range-studio w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
                  <span>Kontras</span>
                  <span className="tabular-nums">{editorState.contrast}</span>
                </div>
                <input
                  type="range"
                  aria-label="Kontras"
                  min={-35}
                  max={35}
                  value={editorState.contrast}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, contrast: Number(e.target.value) }))
                  }
                  className="range-studio w-full"
                />
              </div>
            </div>
          </div>
        )}

        {tab === "frame" && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                Warna frame
              </h3>
              <div className="flex flex-wrap gap-2">
                {SOLID_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.name}
                    aria-label={`Warna ${p.name}`}
                    onClick={() =>
                      setEditorState((prev) => ({
                        ...prev,
                        frameStyle: {
                          ...prev.frameStyle,
                          type: "solid",
                          value: p.color,
                          textColor: p.text,
                        },
                      }))
                    }
                    className={`h-11 w-11 rounded-xl border-2 transition ${
                      editorState.frameStyle.type === "solid" &&
                      editorState.frameStyle.value === p.color
                        ? "border-sky-700 ring-2 ring-sky-700/30"
                        : "border-slate-300 hover:border-slate-600"
                    }`}
                    style={{ background: p.color }}
                  />
                ))}
              </div>
              <CustomColorControls
                idPrefix="ldr"
                isSolid={editorState.frameStyle.type === "solid"}
                currentValue={editorState.frameStyle.value}
                onPickColor={(hex, textColor) =>
                  setEditorState((prev) => ({
                    ...prev,
                    frameStyle: {
                      ...prev.frameStyle,
                      type: "solid",
                      value: hex,
                      textColor,
                    },
                  }))
                }
              />
            </div>

            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                Gradasi kertas
              </h3>
              <div className="flex flex-wrap gap-2">
                {GRADIENT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.name}
                    aria-label={`Gradient ${p.name}`}
                    onClick={() =>
                      setEditorState((prev) => ({
                        ...prev,
                        frameStyle: {
                          ...prev.frameStyle,
                          type: "gradient",
                          value: p.id,
                          textColor: p.text,
                        },
                      }))
                    }
                    className={`h-11 w-11 rounded-xl border-2 transition ${
                      editorState.frameStyle.type === "gradient" &&
                      editorState.frameStyle.value === p.id
                        ? "border-sky-700 ring-2 ring-sky-700/30"
                        : "border-slate-300 hover:border-slate-600"
                    }`}
                    style={{ background: frameCss("gradient", p.id) }}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                Pola kertas
              </h3>
              <div className="flex flex-wrap gap-2">
                {PATTERN_PRESETS.map((p) => {
                  const active =
                    editorState.frameStyle.type === "pattern" &&
                    editorState.frameStyle.value === p.id;
                  const customBg =
                    active && !p.anthemId ? editorState.frameStyle.patternBg : undefined;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setEditorState((prev) => ({
                          ...prev,
                          frameStyle: {
                            ...prev.frameStyle,
                            type: "pattern",
                            value: p.id,
                            textColor: p.text,
                            patternBg: undefined,
                            patternFg: undefined,
                          },
                        }))
                      }
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-bold ${
                        active
                          ? "border-sky-700 ring-2 ring-sky-700/30"
                          : "border-slate-300 hover:border-slate-600"
                      }`}
                      style={{
                        background: customBg ?? frameCss("pattern", p.id),
                        color: customBg ? editorState.frameStyle.textColor : p.text,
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
                idPrefix="ldr"
                isPattern={editorState.frameStyle.type === "pattern"}
                patternId={editorState.frameStyle.value}
                patternBg={editorState.frameStyle.patternBg}
                patternFg={editorState.frameStyle.patternFg}
                onChangeColors={(bg, fg, textColor) =>
                  setEditorState((prev) => ({
                    ...prev,
                    frameStyle: {
                      ...prev.frameStyle,
                      patternBg: bg,
                      patternFg: fg,
                      textColor,
                    },
                  }))
                }
                onResetColors={(presetText) =>
                  setEditorState((prev) => ({
                    ...prev,
                    frameStyle: {
                      ...prev.frameStyle,
                      patternBg: undefined,
                      patternFg: undefined,
                      textColor: presetText,
                    },
                  }))
                }
              />
              <ClubAnthemControls
                idPrefix="ldr"
                isPattern={editorState.frameStyle.type === "pattern"}
                patternId={editorState.frameStyle.value}
                logoSize={editorState.frameStyle.patternLogoSize}
                logoSpacing={editorState.frameStyle.patternLogoSpacing}
                onChangeLogoTiling={(patch) =>
                  setEditorState((prev) => ({
                    ...prev,
                    frameStyle: {
                      ...prev.frameStyle,
                      ...patch,
                    },
                  }))
                }
              />
            </div>

            <div>
              <h3 className="mb-2 text-xs font-extrabold text-slate-800">
                Custom frame PNG
              </h3>
              <input
                ref={framePngRef}
                type="file"
                accept="image/png"
                hidden
                onChange={(e) => {
                  handleFramePngUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => framePngRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-100"
                >
                  <Upload size={14} aria-hidden="true" /> Unggah frame PNG
                </button>
                {editorState.frameStyle.customOverlayUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditorState((prev) => ({
                        ...prev,
                        frameStyle: { ...prev.frameStyle, customOverlayUrl: null },
                      }))
                    }
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900 hover:bg-red-100"
                  >
                    <X size={14} aria-hidden="true" /> Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "text" && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="ldr-fn-creator-name" className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Orang A
                </label>
                <input
                  id="ldr-fn-creator-name"
                  value={editorState.creatorName}
                  maxLength={20}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, creatorName: e.target.value }))
                  }
                  placeholder="Nama Orang A"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="ldr-fn-creator-city" className="mb-1 block text-xs font-bold text-slate-700">
                  Kota Orang A
                </label>
                <input
                  id="ldr-fn-creator-city"
                  value={editorState.creatorCity}
                  maxLength={20}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, creatorCity: e.target.value }))
                  }
                  placeholder="Kota Orang A"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="ldr-fn-partner-name" className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Orang B
                </label>
                <input
                  id="ldr-fn-partner-name"
                  value={editorState.partnerName}
                  maxLength={20}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, partnerName: e.target.value }))
                  }
                  placeholder="Nama Orang B"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="ldr-fn-partner-city" className="mb-1 block text-xs font-bold text-slate-700">
                  Kota Orang B
                </label>
                <input
                  id="ldr-fn-partner-city"
                  value={editorState.partnerCity}
                  maxLength={20}
                  onChange={(e) =>
                    setEditorState((p) => ({ ...p, partnerCity: e.target.value }))
                  }
                  placeholder="Kota Orang B"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ldr-final-caption"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Caption utama
              </label>
              <input
                id="ldr-final-caption"
                value={editorState.caption}
                maxLength={44}
                onChange={(e) =>
                  setEditorState((p) => ({ ...p, caption: e.target.value }))
                }
                placeholder="Miles Apart, Hearts Together"
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
              />
            </div>

            <label className="flex min-h-11 items-center justify-between text-xs font-bold text-slate-900">
              <span>Tampilkan timestamp</span>
              <input
                type="checkbox"
                checked={editorState.showTimestamp}
                onChange={(e) =>
                  setEditorState((p) => ({ ...p, showTimestamp: e.target.checked }))
                }
                className="h-5 w-5 accent-sky-700"
              />
            </label>
          </div>
        )}

        {tab === "sticker" && (
          <div>
            <p className="mb-3 text-xs text-slate-600">
              Klik stiker untuk menambahkan ke strip, lalu geser, putar, atau ubah ukurannya.
            </p>
            <StickerPickerPanel onSelectSticker={(id) => addSticker(id)} />
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
            {error}
          </p>
        )}

        <div className="space-y-2 border-t border-slate-200 pt-4">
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
            onClick={handleDownloadHd}
            disabled={downloading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 size={17} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={17} aria-hidden="true" />
            )}
            <span>Unduh hasil PNG HD (2x)</span>
          </button>

          <AnimatedMomentExportBox
            canExport={viewer.canExportLiveMoment}
            mode={animMode}
            onModeChange={setAnimMode}
            exporting={exportingMoment}
            onExport={(fmt) => void handleExportLdrMoment(fmt)}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSaveSharedEdits}
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : savedToast ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Save size={14} aria-hidden="true" />
              )}
              {savedToast ? "Tersimpan" : "Simpan ke tautan"}
            </button>

            <button
              type="button"
              onClick={copyResultUrl}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              {copiedLink ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copiedLink ? "Tautan tersalin" : "Salin tautan hasil"}
            </button>
          </div>

          {onRetakePartner && (
            <button
              type="button"
              onClick={onRetakePartner}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-500 bg-white text-xs font-bold text-slate-900 hover:bg-slate-100"
            >
              <RefreshCw size={13} aria-hidden="true" /> Foto ulang bagian Orang B
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
