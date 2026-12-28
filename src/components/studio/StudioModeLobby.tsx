"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Camera, Check, Hand, Layers, Sliders, Users } from "lucide-react";
import { FILTER_MAP } from "@/lib/canvas/filters";
import { frameCss } from "@/lib/canvas/framePresets";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  CAMERA_MODE_MAP,
  CAMERA_MODES,
  PHOTOBOOTH_BRANCHES,
  type CameraModeSpec,
} from "@/lib/studio/cameraModes";
import type { CameraModeId, LayoutId } from "@/types/photobooth";

function BranchMiniDiagram({ layoutId, selected }: { layoutId: LayoutId; selected: boolean }) {
  const layout = LAYOUTS[layoutId];
  const strokeColor = selected ? "#0369A1" : "#64748B";
  const slotFill = selected ? "#DBEAFE" : "#E2E8F0";

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="h-16 w-auto shrink-0"
      aria-hidden="true"
    >
      <rect
        x="10"
        y="10"
        width={layout.width - 20}
        height={layout.height - 20}
        rx="26"
        fill="#FFFFFF"
        stroke={strokeColor}
        strokeWidth="24"
      />
      {layout.slots.map((slot, idx) => (
        <rect
          key={idx}
          x={slot.x}
          y={slot.y}
          width={slot.w}
          height={slot.h}
          rx="16"
          fill={slotFill}
          stroke={strokeColor}
          strokeWidth="12"
        />
      ))}
    </svg>
  );
}

function TrendModePreviewSwatch({ spec }: { spec: CameraModeSpec }) {
  const filterSwatch = FILTER_MAP[spec.defaultFilter].swatch;
  const paperBg = frameCss(spec.defaultFrame.type, spec.defaultFrame.value);

  return (
    <div
      aria-hidden="true"
      className="flex h-20 w-16 shrink-0 flex-col justify-between rounded-md border border-slate-300 p-1.5"
      style={{ background: paperBg }}
    >
      <div className="relative flex-1 overflow-hidden rounded-[3px] border border-black/15">
        <div
          className="h-full w-full"
          style={{
            background: filterSwatch,
            filter: spec.id === "fotokita-blur" ? "blur(3px)" : undefined,
          }}
        />
        {spec.id === "fotokita-blur" && (
          <span className="absolute inset-0 grid place-items-center bg-slate-950/35 font-mono text-[9px] font-extrabold text-white">
            BLUR
          </span>
        )}
        {spec.id === "facetime-reactions" && (
          <span className="absolute inset-x-0.5 bottom-0.5 rounded-[2px] bg-sky-700 py-0.5 text-center font-mono text-[8px] font-extrabold text-white">
            8 FX
          </span>
        )}
      </div>
      <span
        className="mt-1 h-1 w-8 self-center rounded-full opacity-80"
        style={{ backgroundColor: spec.defaultFrame.textColor }}
      />
    </div>
  );
}

export default function StudioModeLobby({
  initialBranchLayout,
  hasSavedSession,
  savedModeId,
  savedFilledCount,
  onSelectMode,
  onResumeSession,
}: {
  initialBranchLayout: LayoutId;
  hasSavedSession: boolean;
  savedModeId: CameraModeId;
  savedFilledCount: number;
  onSelectMode: (modeId: CameraModeId, layoutOverride?: LayoutId) => void;
  onResumeSession: () => void;
}) {
  const [selectedBranch, setSelectedBranch] = useState<LayoutId>(initialBranchLayout);

  const photoboothSpec = CAMERA_MODE_MAP.photobooth;
  const trendModes = CAMERA_MODES.filter((m) => m.id !== "photobooth");
  const activeBranchInfo =
    PHOTOBOOTH_BRANCHES.find((b) => b.layoutId === selectedBranch) ?? PHOTOBOOTH_BRANCHES[0];

  return (
    <div className="space-y-10 pb-10">
      {/* Header pengantar lobi */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-300 pb-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <span className="font-mono text-xs font-extrabold text-sky-800">
            PILIH MODE RUANG KAMERA
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Mau motret dengan gaya apa hari ini?
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700 sm:text-base">
            Setiap mode membuka tampilan kamera yang bersih dan fokus sesuai tujuannya, jadi Anda
            tidak perlu berhadapan dengan tumpukan tombol sekaligus.
          </p>
        </div>

        {hasSavedSession && (
          <button
            type="button"
            onClick={onResumeSession}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-sky-700 bg-sky-50 px-4 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100"
          >
            <span>
              Lanjutkan sesi {CAMERA_MODE_MAP[savedModeId].name} ({savedFilledCount} foto)
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* SEKSI 1: MODE UTAMA PHOTOBOOTH BERCABANG (4X / 3X / 2X2 / 1X / 2X) */}
      <section
        aria-labelledby="lobby-photobooth-heading"
        className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-7"
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-extrabold text-white">
              <Layers size={13} aria-hidden="true" />
              <span>{photoboothSpec.badge}</span>
            </span>
            <h2
              id="lobby-photobooth-heading"
              className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl"
            >
              {photoboothSpec.name}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {photoboothSpec.description}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSelectMode("photobooth", selectedBranch)}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-700 px-6 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
          >
            <Camera size={18} aria-hidden="true" />
            <span>Buka Kamera {activeBranchInfo.title}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Cabang format strip photobooth */}
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-3 text-xs font-extrabold text-slate-800">
            1. Pilih cabang potongan kertas (Cut Format):
          </p>

          <div
            role="radiogroup"
            aria-label="Pilih cabang format Photobooth"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            {PHOTOBOOTH_BRANCHES.map((branch) => {
              const selected = selectedBranch === branch.layoutId;
              return (
                <div
                  key={branch.layoutId}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                    selected
                      ? "border-sky-700 bg-sky-50/60 ring-1 ring-sky-700"
                      : "border-slate-300 bg-[#F6F7F9] hover:border-slate-500 hover:bg-white"
                  }`}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedBranch(branch.layoutId)}
                    className="flex flex-1 flex-col items-start text-left"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                          selected
                            ? "bg-sky-800 text-white"
                            : "bg-slate-200 text-slate-900"
                        }`}
                      >
                        {branch.cutBadge}
                      </span>
                      {selected && (
                        <Check size={15} aria-hidden="true" className="text-sky-800" />
                      )}
                    </div>

                    <div className="my-3 flex w-full justify-center rounded-lg border border-slate-200 bg-white py-2.5">
                      <BranchMiniDiagram layoutId={branch.layoutId} selected={selected} />
                    </div>

                    <span className="text-sm font-extrabold text-slate-900">{branch.title}</span>
                    <span className="mt-0.5 font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                      {branch.resolutionLabel}
                    </span>
                    <span className="mt-1.5 text-xs leading-snug text-slate-700">
                      {branch.note}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMode("photobooth", branch.layoutId)}
                    className={`mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-xs font-bold transition ${
                      selected
                        ? "bg-slate-900 text-white hover:bg-slate-800"
                        : "border border-slate-500 bg-white text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    Mulai {branch.cutBadge}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SEKSI 2: MODE KAMERA TREND (MASING-MASING FOKUS 1 GAYA) */}
      <section aria-labelledby="lobby-trends-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <span className="font-mono text-xs font-extrabold text-slate-700">
              TREND CAMERA MODES
            </span>
            <h2
              id="lobby-trends-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl"
            >
              Atau langsung masuk ke kamera tren siap pakai
            </h2>
          </div>
          <p className="text-xs font-semibold text-slate-600">
            Efek, warna, dan bingkai otomatis disetel sesuai tren yang dipilih.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {trendModes.map((mode) => {
            const isGestureTrend =
              mode.id === "fotokita-blur" || mode.id === "facetime-reactions";
            return (
              <article
                key={mode.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
              >
                <div className="flex items-start gap-4">
                  <TrendModePreviewSwatch spec={mode} />

                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-extrabold text-sky-800">
                      {isGestureTrend ? (
                        <Hand size={12} aria-hidden="true" />
                      ) : (
                        <Sliders size={12} aria-hidden="true" />
                      )}
                      <span>{mode.badge}</span>
                    </span>
                    <h3 className="mt-1 text-lg font-extrabold text-slate-900">{mode.name}</h3>
                    <p className="mt-0.5 text-xs font-bold text-slate-800">{mode.tagline}</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-700">
                      {mode.description}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <span className="font-mono text-xs font-bold text-slate-600">
                    Default: {LAYOUTS[mode.defaultLayout].name} ·{" "}
                    {FILTER_MAP[mode.defaultFilter].name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectMode(mode.id)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 active:bg-slate-950"
                  >
                    <Camera size={15} aria-hidden="true" />
                    <span>Buka {mode.name}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* SEKSI 3: JALUR KHUSUS ASYNC LDR COUPLE CAM */}
      <section
        aria-labelledby="lobby-ldr-heading"
        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:flex-row sm:items-center sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-900 text-white">
            <Users size={20} aria-hidden="true" />
          </span>
          <div>
            <span className="font-mono text-xs font-extrabold text-sky-800">
              MODE BERDUA BEDA KOTA
            </span>
            <h2 id="lobby-ldr-heading" className="mt-0.5 text-lg font-extrabold text-slate-900">
              Async LDR Couple Cam (Ghost Pose Guide)
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-700 sm:text-sm">
              Ingin satu bingkai berdua dengan pasangan di kota lain tanpa harus video call? Buka
              studio khusus LDR dengan penghapus background otomatis dan bayangan pose pasangan.
            </p>
          </div>
        </div>

        <Link
          href="/ldr"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
        >
          <span>Masuk ke Studio LDR</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
