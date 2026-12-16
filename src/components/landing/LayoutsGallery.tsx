import Link from "next/link";
import { LAYOUTS } from "@/lib/canvas/layouts";
import type { LayoutId } from "@/types/photobooth";

const SUPPORTING_LAYOUTS: Array<{ id: LayoutId; spec: string; usage: string }> = [
  {
    id: "2x2-grid",
    spec: "2000 x 2700 px",
    usage: "Empat pose tersusun dua kolom seimbang untuk cetak lembar lebar atau unggah feed.",
  },
  {
    id: "3-cut",
    spec: "1200 x 2900 px",
    usage: "Tiga ekspresi berurutan dengan ruang teks bawah lebih lega untuk tanggal dan kota.",
  },
  {
    id: "polaroid",
    spec: "1600 x 1960 px",
    usage: "Satu bingkai potret tunggal dengan tepi bawah tebal khas kertas foto instan.",
  },
];

function StripDiagram({ id, tall }: { id: LayoutId; tall?: boolean }) {
  const layout = LAYOUTS[id];
  const slotFills = ["#E2E8F0", "#DBEAFE", "#CBD5E1", "#E2E8F0"];

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width={Math.round(layout.width / 10)}
      height={Math.round(layout.height / 10)}
      className={
        tall
          ? "mx-auto h-auto max-h-56 w-auto max-w-full"
          : "mx-auto h-auto max-h-40 w-auto max-w-full"
      }
      aria-hidden="true"
    >
      <rect
        x="8"
        y="8"
        width={layout.width - 16}
        height={layout.height - 16}
        rx="20"
        fill="#FFFFFF"
        stroke="#64748B"
        strokeWidth="16"
      />
      {layout.slots.map((slot, index) => (
        <g key={index}>
          <rect
            x={slot.x}
            y={slot.y}
            width={slot.w}
            height={slot.h}
            rx="14"
            fill={slotFills[index % slotFills.length]}
            stroke="#94A3B8"
            strokeWidth="10"
          />
          <text
            x={slot.x + 64}
            y={slot.y + 130}
            fontSize="96"
            fontWeight="800"
            fill="#334155"
            fontFamily="monospace"
          >
            0{index + 1}
          </text>
        </g>
      ))}
      <rect
        x={layout.width * 0.26}
        y={layout.height - layout.captionArea / 2 - 14}
        width={layout.width * 0.48}
        height="28"
        rx="8"
        fill="#94A3B8"
      />
    </svg>
  );
}

export default function LayoutsGallery() {
  const flagship = LAYOUTS["4-cut"];

  return (
    <section
      id="layouts"
      aria-labelledby="layouts-heading"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2
            id="layouts-heading"
            className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
          >
            Empat proporsi kertas foto siap cetak
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Seluruh format merender kanvas pada skala 2x DPR dengan pemotongan proporsional agar
            wajah tidak pernah tertarik atau gepeng.
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
          Ekspor PNG transparan / kertas penuh
        </span>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-12">
        <article className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-300 bg-white p-5 sm:flex-row sm:items-center sm:p-6 md:col-span-2 lg:col-span-5 lg:flex-col lg:items-stretch">
          <div className="grid shrink-0 place-items-center rounded-xl border border-slate-200 bg-[#F6F7F9] px-6 py-5">
            <StripDiagram id="4-cut" tall />
          </div>

          <div className="flex flex-1 flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-slate-900">{flagship.name}</h3>
                <span className="rounded-md bg-slate-200 px-2 py-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                  1200 x 3600 px
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Format strip vertikal utama FotoKita dengan 4 bingkai berurutan. Mendukung penuh
                sesi Solo Booth maupun penggabungan dua kamera di mode Draft LDR.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/studio?layout=4-cut"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 active:bg-slate-950"
              >
                Pakai 4-Cut Classic
              </Link>
              <Link
                href="/ldr/create"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
              >
                Versi LDR Berdua
              </Link>
            </div>
          </div>
        </article>

        <div className="grid min-w-0 gap-4 sm:grid-cols-2 md:col-span-2 md:grid-cols-3 lg:col-span-7">
          {SUPPORTING_LAYOUTS.map((item) => {
            const def = LAYOUTS[item.id];
            return (
              <article
                key={item.id}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-300 bg-white p-4 sm:p-5"
              >
                <div>
                  <div className="grid place-items-center rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 py-4">
                    <StripDiagram id={item.id} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <h3 className="text-base font-extrabold text-slate-900">{def.name}</h3>
                    <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                      {def.slots.length} slot
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs font-bold text-sky-800 tabular-nums">
                    {item.spec}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{item.usage}</p>
                </div>

                <Link
                  href={`/studio?layout=${item.id}`}
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
                >
                  Pakai {def.name}
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
