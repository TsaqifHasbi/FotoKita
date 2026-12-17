import { BarChart3, Loader2 } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";

export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-[#F8FBFF] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10" aria-busy="true">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Admin Dashboard FotoKita
            </h1>
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-sky-800" role="status">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>Memuat data admin, statistik border, dan daftar pengguna...</span>
            </p>
          </div>

          <div className="h-11 w-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>

        <section
          aria-hidden="true"
          className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-8 w-16 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </section>

        <section
          aria-hidden="true"
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-sky-700" aria-hidden="true" />
            <span className="text-lg font-extrabold text-slate-900">
              Analisis Popularitas Border & Frame
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
          <div className="mt-4 space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
