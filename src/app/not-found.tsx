import Link from "next/link";
import SiteTopbar from "@/components/common/SiteTopbar";

export default function NotFoundPage() {
  return (
    <div className="paper-surface min-h-screen flex flex-col">
      <SiteTopbar />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-10">
          <span className="font-mono text-xs font-extrabold text-sky-800">
            404 · HALAMAN TIDAK DITEMUKAN
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Bingkai halaman ini kosong
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700 sm:text-base">
            Alamat yang Anda buka tidak tersedia atau mungkin sudah dipindahkan. Bila Anda membuka
            tautan Draft LDR, periksa kembali token 21 karakter dari pasangan Anda.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-bold text-white transition hover:bg-slate-800"
            >
              Kembali ke Beranda
            </Link>
            <Link
              href="/studio"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-bold text-white transition hover:bg-sky-800"
            >
              Buka Solo Booth
            </Link>
            <Link
              href="/ldr"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-600 bg-white px-5 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
            >
              Hub Draft LDR
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
