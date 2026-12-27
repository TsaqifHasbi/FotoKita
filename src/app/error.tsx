"use client";

import Link from "next/link";
import SiteTopbar from "@/components/common/SiteTopbar";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="paper-surface min-h-screen flex flex-col">
      <SiteTopbar />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <div
          role="alert"
          className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-10"
        >
          <span className="font-mono text-xs font-extrabold text-red-800">
            GANGGUAN HALAMAN
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Terjadi kendala saat memuat halaman
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700 sm:text-base">
            Silakan muat ulang tampilan ini atau kembali ke beranda FotoKita.
          </p>
          {error.digest && (
            <p className="mt-2 font-mono text-xs text-slate-600">
              Kode referensi: {error.digest}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-bold text-white transition hover:bg-sky-800"
            >
              Coba Muat Ulang
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-600 bg-white px-5 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
