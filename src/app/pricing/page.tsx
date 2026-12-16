"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Minus } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";
import { formatIdr, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import type { PlanId, TransactionRecord } from "@/types/saas";

interface CheckoutResult {
  transaction: TransactionRecord;
  gateway: "midtrans" | "mayar" | "sandbox";
  redirectUrl: string | null;
  allowDevMock: boolean;
}

const COMPARISON_ROWS: Array<{
  feature: string;
  guest: string | boolean;
  free: string | boolean;
  pro: string | boolean;
}> = [
  {
    feature: "Solo Photobooth & filter warna real-time",
    guest: true,
    free: true,
    pro: true,
  },
  {
    feature: "Kontrol gestur fotoKitaBlur dasar",
    guest: true,
    free: true,
    pro: true,
  },
  {
    feature: "Watermark pada hasil unduhan PNG",
    guest: "Watermark halus",
    free: "Watermark halus",
    pro: "Tanpa watermark",
  },
  {
    feature: "Buat & gabung Async LDR Draft",
    guest: false,
    free: "Tema standar",
    pro: "Semua tema & eksklusif Pro",
  },
  {
    feature: "Masa simpan link kolaborasi LDR",
    guest: false,
    free: "3 hari (72 jam)",
    pro: "7 hari (168 jam)",
  },
  {
    feature: "Mode Background Bokeh di LDR Studio",
    guest: false,
    free: false,
    pro: true,
  },
  {
    feature: "Upload custom frame PNG & background sendiri",
    guest: false,
    free: false,
    pro: true,
  },
  {
    feature: "Akses katalog frame, background & stiker Pro",
    guest: false,
    free: false,
    pro: true,
  },
  {
    feature: "Export Live Moment bergerak (WebM & GIF)",
    guest: false,
    free: false,
    pro: true,
  },
];

function CellValue({ val }: { val: string | boolean }) {
  if (val === true) {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
        <Check size={16} aria-hidden="true" className="text-emerald-700" />
        <span>Termasuk</span>
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-slate-600">
        <Minus size={16} aria-hidden="true" />
        <span>Tidak tersedia</span>
      </span>
    );
  }
  return <span className="font-semibold text-slate-800">{val}</span>;
}

function PricingContent() {
  const router = useRouter();
  const params = useSearchParams();
  const deniedReason = params.get("denied");
  const paidRef = params.get("paid_ref");

  const { viewer, loading, allowDevMock, refresh, setViewer } = useViewer();

  const [selectedPlan, setSelectedPlan] = useState<PlanId>("pro_monthly");
  const [checkingOut, setCheckingOut] = useState(false);
  const [mockSettling, setMockSettling] = useState(false);
  const [checkoutData, setCheckoutData] = useState<CheckoutResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(
    paidRef ? `Pembayaran ${paidRef} diterima. Status akun diperbarui setelah webhook terverifikasi.` : null,
  );

  const activePlan = SUBSCRIPTION_PLANS[selectedPlan];
  const isAlreadyPro = viewer.tier === "pro" || viewer.tier === "admin";

  const handleStartCheckout = async () => {
    if (!viewer.user) {
      router.push("/login?next=/pricing");
      return;
    }

    setCheckingOut(true);
    setError(null);
    setSuccessNote(null);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlan }),
      });
      const json = (await res.json()) as CheckoutResult & { error?: string };
      if (!res.ok || !json.transaction) {
        throw new Error(json.error || "Gagal membuat tagihan pembayaran.");
      }

      setCheckoutData(json);
      if (json.redirectUrl && !json.allowDevMock) {
        window.location.assign(json.redirectUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kendala saat membuat checkout.");
    } finally {
      setCheckingOut(false);
    }
  };

  const handleMockPaymentSuccess = async () => {
    if (!checkoutData) return;
    setMockSettling(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/mock-success", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentRef: checkoutData.transaction.payment_ref }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        viewer?: typeof viewer;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Simulasi pembayaran gagal.");
      }
      if (json.viewer) setViewer(json.viewer);
      await refresh();
      setSuccessNote(
        `Langganan ${activePlan.name} aktif (Ref: ${checkoutData.transaction.payment_ref}). Seluruh fitur Pro kini terbuka.`,
      );
      setCheckoutData(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menjalankan simulasi pembayaran.");
    } finally {
      setMockSettling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FBFF] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {deniedReason === "admin" && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900"
          >
            Halaman Admin hanya dapat dibuka oleh akun dengan role administrator.
          </div>
        )}

        {successNote && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900"
          >
            {successNote}
          </div>
        )}

        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Paket FotoKita untuk Solo & Pasangan LDR
          </h1>
          <p className="mt-2.5 text-base leading-relaxed text-slate-700">
            Mulai memotret langsung tanpa akun, daftar gratis untuk kolaborasi LDR 3 hari, atau
            aktifkan FotoKita Pro untuk menghapus watermark, memakai aset eksklusif, dan mengunduh
            Live Moment WebM/GIF.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Pilih durasi langganan Pro"
            className="inline-flex rounded-xl border border-slate-300 bg-white p-1"
          >
            <button
              type="button"
              aria-pressed={selectedPlan === "pro_weekly"}
              onClick={() => setSelectedPlan("pro_weekly")}
              className={`min-h-11 rounded-lg px-4 text-sm font-bold transition ${
                selectedPlan === "pro_weekly"
                  ? "bg-sky-700 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Mingguan (7 hari)
            </button>
            <button
              type="button"
              aria-pressed={selectedPlan === "pro_monthly"}
              onClick={() => setSelectedPlan("pro_monthly")}
              className={`min-h-11 rounded-lg px-4 text-sm font-bold transition ${
                selectedPlan === "pro_monthly"
                  ? "bg-sky-700 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Bulanan (30 hari)
            </button>
          </div>

          <p className="text-xs font-semibold text-slate-600">
            Mendukung pembayaran QRIS & e-wallet Indonesia via Midtrans atau Mayar.
          </p>
        </div>

        <section
          aria-label="Perbandingan paket Free dan Pro"
          className="mt-6 grid gap-6 md:grid-cols-2"
        >
          {/* Free Tier Card (flat 1px border, subordinate to Pro focal card) */}
          <article className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6 sm:p-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-slate-900">Akun Free</h2>
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                  Selamanya
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-slate-900">Rp 0</p>
              <p className="mt-1.5 text-sm text-slate-600">
                Cukup masuk dengan Email atau Google untuk mulai membuat dan menggabungkan Draft
                LDR bersama pasangan.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-800">
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-700" />
                  <span>Buat & gabung Draft LDR dengan 4 tema standar</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-700" />
                  <span>Masa simpan link kolaborasi LDR selama 3 hari (72 jam)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-700" />
                  <span>Solo Booth, Ghost Pose Guide, & 9 filter warna</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-700" />
                  <span>Hasil unduhan PNG 2x menyertakan watermark halus FotoKita</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              {loading ? (
                <div className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-600">
                  Memeriksa status akun...
                </div>
              ) : viewer.user ? (
                <Link
                  href="/ldr/create"
                  className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
                >
                  Mulai Buat Draft LDR
                </Link>
              ) : (
                <Link
                  href="/login?next=/ldr/create"
                  className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
                >
                  Daftar Akun Free
                </Link>
              )}
            </div>
          </article>

          {/* FotoKita Pro Focal Card */}
          <article className="flex flex-col justify-between rounded-2xl border-2 border-sky-700 bg-white p-6 shadow-[0_16px_40px_-18px_rgba(3,105,161,0.28)] sm:p-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-slate-900">{activePlan.name}</h2>
                <span className="rounded-md bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-900">
                  Aktif {activePlan.periodLabel}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-extrabold text-slate-900">
                  {formatIdr(activePlan.amountIdr)}
                </p>
                <span className="text-sm font-semibold text-slate-600">
                  / {activePlan.periodLabel}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-700">{activePlan.description}</p>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-800">
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>Hasil ekspor PNG HD 2x bersih tanpa watermark</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>Buka seluruh frame, stiker, & tema LDR eksklusif (Tokyo Neon, Sunset Beach)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>Mode Background Bokeh gestur tangan & upload custom frame/background sendiri</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>Masa aktif Draft LDR diperpanjang menjadi 7 hari (168 jam)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>Export Live Moment animasi bergerak dalam format WebM dan GIF</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 space-y-3">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
                >
                  {error}
                </div>
              )}

              {isAlreadyPro && viewer.user?.subscriptionExpiresAt && (
                <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
                  Status Pro Anda aktif hingga{" "}
                  {new Date(viewer.user.subscriptionExpiresAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  . Memilih paket di bawah akan memperpanjang masa aktif.
                </p>
              )}

              <button
                type="button"
                disabled={checkingOut}
                onClick={() => void handleStartCheckout()}
                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
              >
                {checkingOut
                  ? "Menyiapkan Tagihan..."
                  : selectedPlan === "pro_weekly"
                    ? "Pilih Pro Mingguan (Rp 15.000)"
                    : "Pilih Pro Bulanan (Rp 39.000)"}
              </button>

              {checkoutData && (
                <div className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">
                      Ref: {checkoutData.transaction.payment_ref}
                    </span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 font-extrabold text-amber-900">
                      Menunggu Pembayaran
                    </span>
                  </div>

                  {checkoutData.redirectUrl ? (
                    <a
                      href={checkoutData.redirectUrl}
                      className="flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Buka Halaman Pembayaran ({checkoutData.gateway})
                    </a>
                  ) : (
                    <p className="text-xs text-slate-700">
                      Transaksi tercatat di database. Hubungkan MIDTRANS_SERVER_KEY atau
                      MAYAR_API_KEY di environment produksi untuk mengarahkan ke halaman QRIS.
                    </p>
                  )}

                  {(allowDevMock || checkoutData.allowDevMock) && (
                    <button
                      type="button"
                      disabled={mockSettling}
                      onClick={() => void handleMockPaymentSuccess()}
                      className="flex min-h-11 w-full items-center justify-center rounded-xl border border-emerald-700 bg-emerald-700 px-4 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {mockSettling ? "Mengaktifkan Pro..." : "Mock Payment Success (Dev Only)"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        </section>

        {/* Detailed Tier Matrix including Guest */}
        <section aria-labelledby="matrix-heading" className="mt-14">
          <h2 id="matrix-heading" className="text-xl font-extrabold text-slate-900">
            Rincian Hak Akses Berdasarkan Tipe Akun
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Seluruh hak akses diverifikasi di sisi server pada setiap penyimpanan draft dan ekspor.
          </p>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-300 bg-white">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-900">
                  <th scope="col" className="px-4 py-3.5 font-extrabold">
                    Kemampuan Studio
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-extrabold">
                    Guest (Tanpa Login)
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-extrabold">
                    Free (Login)
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-extrabold">
                    FotoKita Pro
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <th scope="row" className="px-4 py-3.5 font-semibold text-slate-900">
                      {row.feature}
                    </th>
                    <td className="px-4 py-3.5">
                      <CellValue val={row.guest} />
                    </td>
                    <td className="px-4 py-3.5">
                      <CellValue val={row.free} />
                    </td>
                    <td className="px-4 py-3.5">
                      <CellValue val={row.pro} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white py-6 text-center text-xs font-semibold text-slate-600">
        FotoKita Photobooth Studio. Seluruh pemrosesan kamera berjalan lokal di browser pengguna.
      </footer>
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FBFF]" />}>
      <PricingContent />
    </Suspense>
  );
}
