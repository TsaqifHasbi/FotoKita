"use client";

import { useState } from "react";
import Link from "next/link";
import { frameCss } from "@/lib/canvas/framePresets";
import { FILTER_MAP } from "@/lib/canvas/filters";
import { LAYOUTS } from "@/lib/canvas/layouts";
import type { FilterId, LayoutId } from "@/types/photobooth";

export interface TemplateDef {
  id: string;
  name: string;
  desc: string;
  layout: LayoutId;
  filter: FilterId;
  frameType: "solid" | "gradient" | "pattern";
  frameValue: string;
  text: string;
  caption: string;
  group: "strip" | "grid" | "ldr";
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: "seoul-sky",
    name: "Seoul Pastel Sky",
    desc: "Tone kulit cerah lembut dengan kertas biru muda bersih",
    layout: "4-cut",
    filter: "korean-glow",
    frameType: "gradient",
    frameValue: "ocean",
    text: "#1e3a8a",
    caption: "Seoul Pastel Sky",
    group: "strip",
  },
  {
    id: "y2k-silver",
    name: "Y2K Digicam Silver",
    desc: "Kontras lampu kilat kamera saku digital tahun 2000-an",
    layout: "2x2-grid",
    filter: "y2k-digicam",
    frameType: "pattern",
    frameValue: "checker",
    text: "#4c1d95",
    caption: "Y2K Forever",
    group: "grid",
  },
  {
    id: "kodak-diary",
    name: "Kodak Warm Diary",
    desc: "Rona kuning hangat rol film analog di bingkai Polaroid",
    layout: "polaroid",
    filter: "kodak-warm",
    frameType: "solid",
    frameValue: "#fef9c3",
    text: "#854d0e",
    caption: "Dear Diary",
    group: "grid",
  },
  {
    id: "ldr-miles",
    name: "LDR Miles Apart",
    desc: "Bingkai belah kiri-kanan untuk menyatukan dua kota berbeda",
    layout: "ldr-split",
    filter: "dreamy-pastel",
    frameType: "gradient",
    frameValue: "cotton",
    text: "#701a75",
    caption: "Miles Apart, Hearts Together",
    group: "ldr",
  },
  {
    id: "matcha-cream",
    name: "Matcha Cream",
    desc: "Warna sejuk rendah saturasi untuk foto kasual tiga bingkai",
    layout: "3-cut",
    filter: "cool-matte",
    frameType: "gradient",
    frameValue: "matcha",
    text: "#14532d",
    caption: "Matcha Day",
    group: "strip",
  },
  {
    id: "midnight",
    name: "Midnight Editorial",
    desc: "Monokrom kontras tegas dengan kertas bingkai hitam pekat",
    layout: "4-cut",
    filter: "bw-contrast",
    frameType: "solid",
    frameValue: "#0f172a",
    text: "#f8fafc",
    caption: "MIDNIGHT",
    group: "strip",
  },
];

type FilterGroup = "all" | "strip" | "grid" | "ldr";

const CATEGORIES: Array<{ id: FilterGroup; label: string }> = [
  { id: "all", label: "Semua Preset (6)" },
  { id: "strip", label: "Strip Vertikal (3)" },
  { id: "grid", label: "Grid & Polaroid (2)" },
  { id: "ldr", label: "Duo Split LDR (1)" },
];

function MiniPresetSwatch({ tpl }: { tpl: TemplateDef }) {
  const slotCount = tpl.layout === "polaroid" ? 1 : tpl.layout === "2x2-grid" ? 4 : 3;
  const isGrid = tpl.layout === "2x2-grid";

  return (
    <div
      aria-hidden="true"
      className="flex h-24 w-16 shrink-0 flex-col justify-between rounded-md border border-slate-300 p-1.5"
      style={{ background: frameCss(tpl.frameType, tpl.frameValue) }}
    >
      <div className={isGrid ? "grid flex-1 grid-cols-2 gap-1" : "flex flex-1 flex-col gap-1"}>
        {Array.from({ length: slotCount }).map((_, idx) => (
          <div
            key={idx}
            className="min-h-0 flex-1 rounded-[2px] border border-black/10"
            style={{ background: FILTER_MAP[tpl.filter].swatch }}
          />
        ))}
      </div>
      <div
        className="mt-1 h-1 w-8 self-center rounded-full opacity-75"
        style={{ backgroundColor: tpl.text }}
      />
    </div>
  );
}

export default function TemplatesShowcase() {
  const [activeGroup, setActiveGroup] = useState<FilterGroup>("all");
  const visibleTemplates =
    activeGroup === "all" ? TEMPLATES : TEMPLATES.filter((item) => item.group === activeGroup);

  return (
    <section
      id="template"
      aria-labelledby="templates-heading"
      className="scroll-mt-20 border-y border-slate-300 bg-white"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2
              id="templates-heading"
              className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
            >
              Preset kombinasi kertas dan filter siap pakai
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-700 sm:text-base">
              Pilih satu kombinasi untuk langsung membuka Studio dengan rasio strip, warna kertas,
              filter kamera, dan teks bawah yang sudah terpasang.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter kategori preset"
            className="flex flex-wrap gap-2"
          >
            {CATEGORIES.map((cat) => {
              const active = activeGroup === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveGroup(cat.id)}
                  className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 text-xs font-bold transition ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-7 grid gap-px overflow-hidden rounded-2xl border border-slate-300 bg-slate-300 md:grid-cols-2">
          {visibleTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-4 bg-white p-5"
            >
              <div className="flex min-w-0 flex-1 basis-56 items-center gap-4">
                <MiniPresetSwatch tpl={tpl} />
                <div className="min-w-0">
                  <h3 className="break-words text-base font-extrabold text-slate-900">{tpl.name}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{tpl.desc}</p>
                  <p className="mt-1.5 font-mono text-xs font-bold text-slate-600">
                    {LAYOUTS[tpl.layout].name} · Filter {FILTER_MAP[tpl.filter].name}
                  </p>
                </div>
              </div>

              <Link
                href={`/studio?template=${tpl.id}`}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-600 bg-white px-4 text-xs font-bold text-slate-900 transition hover:bg-slate-900 hover:text-white active:bg-slate-950"
              >
                Pakai Preset
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
