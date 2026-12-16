"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";

type LonLat = [number, number];

const MAP_W = 800;
const MAP_H = 400;
const project = ([lon, lat]: LonLat): [number, number] => [
  ((lon + 180) / 360) * MAP_W,
  ((90 - lat) / 180) * MAP_H,
];
const poly = (pts: LonLat[]) =>
  pts
    .map((p, i) => {
      const [x, y] = project(p);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ") + " Z";

const CONTINENTS: LonLat[][] = [
  [[-168, 66], [-160, 71], [-140, 70], [-120, 72], [-95, 72], [-80, 70], [-62, 60], [-55, 50], [-66, 44], [-76, 35], [-81, 25], [-97, 26], [-97, 19], [-88, 15], [-80, 8], [-84, 10], [-92, 15], [-105, 20], [-117, 32], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-55, 60], [-45, 60], [-20, 70], [-20, 82], [-60, 82], [-70, 76]],
  [[-80, 10], [-62, 11], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -52], [-73, -50], [-72, -30], [-70, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [-2, 48], [5, 53], [10, 57], [20, 60], [30, 70], [60, 70], [80, 73], [110, 77], [140, 72], [170, 68], [180, 65], [160, 58], [155, 50], [142, 46], [135, 35], [128, 35], [122, 40], [121, 31], [122, 25], [110, 20], [106, 10], [100, 2], [104, 1], [98, 8], [92, 22], [80, 15], [77, 8], [72, 20], [67, 25], [57, 25], [50, 30], [56, 26], [44, 13], [35, 28], [35, 36], [27, 37], [24, 38], [20, 40], [12, 44], [8, 44], [0, 38]],
  [[-17, 21], [-10, 35], [10, 37], [32, 31], [43, 12], [51, 12], [40, -5], [40, -16], [33, -27], [20, -35], [12, -17], [9, 4], [-8, 5], [-17, 14]],
  [[114, -22], [122, -18], [131, -12], [142, -11], [146, -19], [153, -26], [150, -37], [140, -38], [130, -32], [115, -34]],
  [[130, 31], [135, 34], [140, 36], [142, 40], [141, 45], [138, 38]],
  [[-5, 50], [1, 51], [-2, 57], [-6, 56]],
  [[95, 5], [104, -5], [106, -6], [98, 2]],
  [[105, -6], [114, -8], [108, -8]],
  [[109, 2], [116, 7], [118, 0], [114, -3], [110, -2]],
];
const CONTINENT_PATHS = CONTINENTS.map(poly);

interface City {
  name: string;
  code: string;
  tz: string;
  lonlat: LonLat;
}

interface RoutePair {
  a: City;
  b: City;
  themeLabel: string;
}

const ROUTES: RoutePair[] = [
  {
    a: { name: "Jakarta", code: "JKT", tz: "UTC+7", lonlat: [106.8, -6.2] },
    b: { name: "Tokyo", code: "TYO", tz: "UTC+9", lonlat: [139.7, 35.7] },
    themeLabel: "Cozy Cafe",
  },
  {
    a: { name: "Bandung", code: "BDG", tz: "UTC+7", lonlat: [107.6, -6.9] },
    b: { name: "London", code: "LON", tz: "UTC+0", lonlat: [-0.1, 51.5] },
    themeLabel: "Minimalist Studio",
  },
  {
    a: { name: "Surabaya", code: "SBY", tz: "UTC+7", lonlat: [112.7, -7.3] },
    b: { name: "Seoul", code: "SEL", tz: "UTC+9", lonlat: [127.0, 37.6] },
    themeLabel: "Pastel Room",
  },
  {
    a: { name: "Yogyakarta", code: "YGY", tz: "UTC+7", lonlat: [110.4, -7.8] },
    b: { name: "Sydney", code: "SYD", tz: "UTC+10", lonlat: [151.2, -33.9] },
    themeLabel: "Sunset Beach",
  },
];

function distanceKm(a: LonLat, b: LonLat): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function SilhouetteSubject({
  x,
  coat,
  poseOffset,
}: {
  x: number;
  coat: string;
  poseOffset: number;
}) {
  return (
    <g transform={`translate(${x} ${poseOffset})`}>
      <path
        d="M-30 118 C-30 88 -18 76 0 76 C18 76 30 88 30 118 Z"
        fill={coat}
      />
      <circle cx="0" cy="48" r="18" fill={coat} />
      <circle cx="0" cy="48" r="14" fill="#E2E8F0" />
      <path d="M-15 44 A15 15 0 0 1 15 44 C8 36 -8 36 -15 44 Z" fill={coat} />
    </g>
  );
}

function StripSpecimen({ route }: { route: RoutePair }) {
  const frames = [
    { bg: "#E2E8F0", horizon: "#CBD5E1", offsetA: 4, offsetB: 6, showGhostLine: true },
    { bg: "#DBEAFE", horizon: "#BFDBFE", offsetA: 2, offsetB: 2, showGhostLine: false },
    { bg: "#F1F5F9", horizon: "#E2E8F0", offsetA: 0, offsetB: 3, showGhostLine: false },
  ];

  return (
    <figure
      aria-label={`Contoh cetakan strip 3-Cut menggabungkan kamera ${route.a.name} dan ${route.b.name}`}
      className="mx-auto w-48 shrink-0 rounded-md border border-slate-300 bg-white p-3 shadow-[0_16px_32px_-14px_rgba(15,23,42,0.24)] transition-transform duration-200 sm:w-[196px] sm:rotate-[1.25deg] sm:hover:rotate-0"
    >
      <div className="flex flex-col gap-2">
        {frames.map((frame, index) => (
          <div key={index} className="relative overflow-hidden rounded-[4px] border border-slate-300">
            <svg
              viewBox="0 0 160 112"
              width={160}
              height={112}
              className="block h-auto w-full"
              aria-hidden="true"
            >
              <rect width="160" height="112" fill={frame.bg} />
              <rect y="84" width="160" height="28" fill={frame.horizon} />
              <SilhouetteSubject x={52} coat="#0F172A" poseOffset={frame.offsetA} />
              <SilhouetteSubject x={108} coat="#0369A1" poseOffset={frame.offsetB} />
              {frame.showGhostLine && (
                <line
                  x1="80"
                  y1="8"
                  x2="80"
                  y2="104"
                  stroke="#475569"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}
              <text
                x="8"
                y="15"
                fontSize="9"
                fontWeight="700"
                fill="#334155"
                fontFamily="monospace"
              >
                0{index + 1}
              </text>
            </svg>
          </div>
        ))}
      </div>
      <figcaption className="mt-2.5 border-t border-slate-200 pt-2">
        <div className="flex items-center justify-between font-mono text-[11px] font-bold text-slate-900 tabular-nums">
          <span>
            {route.a.code} + {route.b.code}
          </span>
          <span className="text-slate-600">3-CUT</span>
        </div>
        <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-600">
          Tema: {route.themeLabel}
        </p>
      </figcaption>
    </figure>
  );
}

export default function HeroSection() {
  const [idx, setIdx] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const route = ROUTES[idx];
  const km = useMemo(() => distanceKm(route.a.lonlat, route.b.lonlat), [route]);

  const [ax, ay] = project(route.a.lonlat);
  const [bx, by] = project(route.b.lonlat);
  const mx = (ax + bx) / 2;
  const my = Math.min(ay, by) - Math.max(38, Math.hypot(bx - ax, by - ay) * 0.3);
  const arc = `M${ax.toFixed(1)} ${ay.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;

  const handleTabKeyDown = (ev: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    const nextIndex =
      ev.key === "ArrowRight"
        ? (currentIndex + 1) % ROUTES.length
        : (currentIndex - 1 + ROUTES.length) % ROUTES.length;
    setIdx(nextIndex);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <section className="mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 sm:pt-16 sm:pb-20">
      <div className="grid items-start gap-10 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:gap-12">
        <div>
          <h1 className="text-3xl font-extrabold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem]">
            Jauh di peta,
            <br />
            <span className="text-sky-800">dekat di satu lembar foto.</span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-700 sm:text-lg">
            Photobooth web untuk pasangan dan sahabat beda kota, maupun sesi foto sendiri.
            Potret dari browser dengan filter warna live dan pemicu rana lewat gestur tangan,
            lalu unduh cetakan strip PNG resolusi penuh tanpa iklan dan tanpa wajib daftar akun.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/studio"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800 active:bg-slate-950 sm:text-base"
            >
              Mulai Solo Booth
            </Link>
            <Link
              href="/ldr/create"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-600 bg-white px-6 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 sm:text-base"
            >
              Buat Draft LDR
            </Link>
          </div>

          <dl className="mt-9 grid grid-cols-1 gap-4 border-t border-slate-300 pt-6 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-bold text-slate-600">Privasi kamera</dt>
              <dd className="mt-1 text-sm font-bold text-slate-900">
                Filter &amp; deteksi tangan diproses lokal di browser
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-600">Mode LDR async</dt>
              <dd className="mt-1 text-sm font-bold text-slate-900">
                Potret beda jam lewat link &amp; Ghost Pose Guide
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-600">Standar cetak</dt>
              <dd className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                Ekspor PNG skala 2x proporsional tanpa gepeng
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <div
            role="tablist"
            aria-label="Pilih simulasi rute kota LDR"
            className="flex flex-wrap gap-2"
          >
            {ROUTES.map((item, i) => {
              const selected = i === idx;
              return (
                <button
                  key={`${item.a.code}-${item.b.code}`}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  id={`route-tab-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="route-stage-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setIdx(i)}
                  onKeyDown={(ev) => handleTabKeyDown(ev, i)}
                  className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 text-xs font-bold transition ${
                    selected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  }`}
                >
                  {item.a.name} - {item.b.name}
                </button>
              );
            })}
          </div>

          <div
            id="route-stage-panel"
            role="tabpanel"
            aria-labelledby={`route-tab-${idx}`}
            className="mt-4 grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_196px]"
          >
            <div className="rounded-2xl border border-slate-300 bg-white p-4">
              <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                <span className="text-xs font-bold text-slate-700">
                  Jarak antar kamera
                </span>
                <span className="font-mono text-xs font-extrabold text-sky-800 tabular-nums">
                  {km.toLocaleString("id-ID")} km
                </span>
              </div>

              <svg
                viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                width={MAP_W}
                height={MAP_H}
                className="mt-3 block aspect-[2/1] h-auto w-full"
                role="img"
                aria-label={`Peta rute ${route.a.name} ke ${route.b.name} berjarak ${km.toLocaleString("id-ID")} kilometer`}
              >
                <line
                  x1="0"
                  y1={MAP_H / 2}
                  x2={MAP_W}
                  y2={MAP_H / 2}
                  stroke="#E2E8F0"
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                />
                {CONTINENT_PATHS.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="#E2E8F0"
                    stroke="#94A3B8"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                ))}
                <path
                  d={arc}
                  fill="none"
                  stroke="#0369A1"
                  strokeWidth="2.8"
                  strokeDasharray="7 6"
                  strokeLinecap="round"
                />
                {[
                  { x: ax, y: ay, label: `${route.a.name} (${route.a.code})`, fill: "#0F172A" },
                  { x: bx, y: by, label: `${route.b.name} (${route.b.code})`, fill: "#0369A1" },
                ].map((pt) => (
                  <g key={pt.label}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="7"
                      fill={pt.fill}
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 14}
                      textAnchor="middle"
                      fontSize="18"
                      fontWeight="800"
                      fill="#0F172A"
                      stroke="#FFFFFF"
                      strokeWidth="5"
                      paintOrder="stroke"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>

              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs">
                <div>
                  <span className="block font-semibold text-slate-600">
                    Slot kiri · {route.a.tz}
                  </span>
                  <span className="mt-0.5 block font-bold text-slate-900">
                    Orang A di {route.a.name}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block font-semibold text-slate-600">
                    Slot kanan · {route.b.tz}
                  </span>
                  <span className="mt-0.5 block font-bold text-slate-900">
                    Orang B di {route.b.name}
                  </span>
                </div>
              </div>
            </div>

            <StripSpecimen route={route} />
          </div>
        </div>
      </div>
    </section>
  );
}
