"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Minus,
  QrCode,
  RefreshCw,
  X,
} from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";
import { formatIdr, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import { buildDynamicQrisPayload } from "@/lib/saas/qrisDynamic";
import type {
  PaymentMethodRecord,
  PlanId,
  PricingQuoteResponse,
  ResolvedPlanPricing,
  TransactionRecord,
  ViewerEntitlements,
} from "@/types/saas";

interface AutoQrisInfo {
  qrString: string | null;
  qrImageUrl: string | null;
  expiresAt: string | null;
  isSandbox: boolean;
}

interface CheckoutResult {
  transaction: TransactionRecord;
  gateway:
    | "midtrans_qris"
    | "midtrans_pending_channel"
    | "midtrans"
    | "mayar"
    | "sandbox";
  redirectUrl: string | null;
  autoQris?: AutoQrisInfo | null;
  appliedPromo?: ResolvedPlanPricing | null;
  channelNotice?: string | null;
  paymentMethods?: PaymentMethodRecord[];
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
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string>("");
  const [senderName, setSenderName] = useState("");
  const [confirmingPay, setConfirmingPay] = useState(false);
  const [userConfirmedRef, setUserConfirmedRef] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkingLiveStatus, setCheckingLiveStatus] = useState(false);
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [pricingQuotes, setPricingQuotes] = useState<PricingQuoteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(
    paidRef ? `Pembayaran ${paidRef} diterima. Status akun diperbarui setelah webhook terverifikasi.` : null,
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payment-methods", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { methods?: PaymentMethodRecord[] }) => {
        if (cancelled || !Array.isArray(json.methods)) return;
        setPaymentMethods(json.methods);
        if (json.methods.length > 0) {
          const preferred = json.methods.find((m) => m.kind === "qris") ?? json.methods[0];
          setSelectedMethodId((prev) => prev || preferred.id);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/pricing/quotes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: PricingQuoteResponse | null) => {
        if (!cancelled && json && json.plans) {
          setPricingQuotes(json);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [viewer.user?.id, viewer.tier]);

  // Auto-polling: while checkout modal is open for a pending order, check /api/checkout/status/[ref] every 3.5s.
  // As soon as Midtrans / webhook settles the QRIS payment, close modal & unlock Pro immediately without manual action.
  const activePaymentRef = checkoutData?.transaction.payment_ref ?? null;
  const activePlanName = checkoutData
    ? SUBSCRIPTION_PLANS[checkoutData.transaction.plan_name].name
    : "";

  const pollPaymentStatusOnce = async (refCode: string, manualTrigger = false) => {
    if (manualTrigger) setCheckingLiveStatus(true);
    try {
      const res = await fetch(`/api/checkout/status/${encodeURIComponent(refCode)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        status?: string;
        viewer?: ViewerEntitlements;
      };
      if (json.status === "paid") {
        if (json.viewer) setViewer(json.viewer);
        await refresh();
        setSuccessNote(
          `Pembayaran ${activePlanName} (Ref: ${refCode}) terverifikasi otomatis! Seluruh fitur FotoKita Pro kini aktif.`,
        );
        setCheckoutModalOpen(false);
        setCheckoutData(null);
      } else if (json.status === "failed") {
        setError("Tagihan QRIS ini telah kedaluwarsa atau dibatalkan. Silakan buat tagihan baru.");
      }
    } catch {
      /* ignore transient network errors during background poll */
    } finally {
      if (manualTrigger) setCheckingLiveStatus(false);
    }
  };

  useEffect(() => {
    if (!checkoutModalOpen || !activePaymentRef) return;
    const interval = window.setInterval(() => {
      void pollPaymentStatusOnce(activePaymentRef, false);
    }, 3500);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutModalOpen, activePaymentRef]);

  const activePlan = SUBSCRIPTION_PLANS[selectedPlan];
  const activeQuote = pricingQuotes?.plans[selectedPlan] ?? null;
  const effectivePlanAmount = activeQuote ? activeQuote.finalAmount : activePlan.amountIdr;
  const hasActiveDiscount = Boolean(activeQuote && activeQuote.discountAmount > 0);
  const isAlreadyPro = viewer.tier === "pro" || viewer.tier === "admin";
  const activeMethod =
    paymentMethods.find((m) => m.id === selectedMethodId) ?? paymentMethods[0] ?? null;
  const dynamicQrisValue =
    checkoutData && activeMethod?.kind === "qris" && activeMethod.qrisPayload
      ? buildDynamicQrisPayload(activeMethod.qrisPayload, checkoutData.transaction.amount)
      : null;

  const copyValue = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const downloadDynamicQr = (refCode: string, label: string, amount: number) => {
    const qrCanvas = document.getElementById("pricing-dynamic-qr-box")?.querySelector("canvas");
    if (!qrCanvas) return;
    const pad = 32;
    const out = document.createElement("canvas");
    out.width = qrCanvas.width + pad * 2;
    out.height = qrCanvas.height + pad * 2 + 64;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(qrCanvas, pad, pad);
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${label} - ${formatIdr(amount)}`, out.width / 2, qrCanvas.height + pad + 26);
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillStyle = "#475569";
    ctx.fillText(`Ref: ${refCode}`, out.width / 2, qrCanvas.height + pad + 48);

    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `fotokita-qris-${refCode.slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    out.width = 0;
    out.height = 0;
  };

  const handleStartCheckout = async () => {
    if (loading) return;
    if (!viewer.user) {
      router.push("/login?next=/pricing");
      return;
    }

    setCheckingOut(true);
    setError(null);
    setSuccessNote(null);
    setUserConfirmedRef(null);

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

      if (Array.isArray(json.paymentMethods)) {
        setPaymentMethods(json.paymentMethods);
        if (json.paymentMethods.length > 0) {
          const preferred =
            json.paymentMethods.find((m) => m.kind === "qris") ?? json.paymentMethods[0];
          setSelectedMethodId((prev) =>
            json.paymentMethods!.some((m) => m.id === prev) ? prev : preferred.id,
          );
        }
      }
      setCheckoutData(json);
      setShowManualFallback(false);
      setCheckoutModalOpen(true);
      if (
        !json.autoQris &&
        json.redirectUrl &&
        !json.allowDevMock &&
        (!json.paymentMethods || json.paymentMethods.length === 0)
      ) {
        window.location.assign(json.redirectUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kendala saat membuat checkout.");
    } finally {
      setCheckingOut(false);
    }
  };

  const handleConfirmManualPayment = async () => {
    if (!checkoutData) return;
    setConfirmingPay(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentRef: checkoutData.transaction.payment_ref,
          methodId: activeMethod?.id ?? null,
          senderName: senderName.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal mengirim konfirmasi pembayaran.");
      }
      setUserConfirmedRef(checkoutData.transaction.payment_ref);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim konfirmasi pembayaran.");
    } finally {
      setConfirmingPay(false);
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
            Mendukung pembayaran QRIS &amp; transfer bank dengan nominal otomatis tampil saat checkout.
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
              <div className="mt-3 flex flex-wrap items-baseline gap-2">
                {hasActiveDiscount && activeQuote && (
                  <span className="text-base font-bold text-slate-500 line-through tabular-nums">
                    {formatIdr(activeQuote.baseAmount)}
                  </span>
                )}
                <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {formatIdr(effectivePlanAmount)}
                </p>
                <span className="text-sm font-semibold text-slate-600">
                  / {activePlan.periodLabel}
                </span>
              </div>
              {hasActiveDiscount && activeQuote?.appliedPromoLabel && (
                <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#D1FAE5] px-2.5 py-1 text-xs font-extrabold text-[#065F46]">
                  <span>{activeQuote.eventBadge || activeQuote.appliedPromoLabel}</span>
                  <span className="tabular-nums">
                    · Hemat {formatIdr(activeQuote.discountAmount)} (-
                    {activeQuote.discountPercentEquiv}%)
                  </span>
                </div>
              )}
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
                disabled={checkingOut || loading}
                onClick={() => void handleStartCheckout()}
                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
              >
                {loading
                  ? "Memeriksa Sesi Akun..."
                  : checkingOut
                    ? "Menyiapkan Tagihan..."
                    : selectedPlan === "pro_weekly"
                      ? `Pilih Pro Mingguan (${formatIdr(effectivePlanAmount)})`
                      : `Pilih Pro Bulanan (${formatIdr(effectivePlanAmount)})`}
              </button>

              {checkoutData && !checkoutModalOpen && (
                <button
                  type="button"
                  onClick={() => setCheckoutModalOpen(true)}
                  className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-bold text-slate-900 hover:bg-slate-100"
                >
                  Buka Tagihan Aktif ({formatIdr(checkoutData.transaction.amount)} · Ref:{" "}
                  {checkoutData.transaction.payment_ref})
                </button>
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

      <footer className="mt-10 border-t border-slate-200 bg-white py-5 text-center text-xs font-semibold text-slate-600">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span>FotoKita Photobooth Studio. Seluruh pemrosesan kamera berjalan lokal di browser pengguna.</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>

      {checkoutData && checkoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/55 p-4 backdrop-blur-xs"
          onClick={() => setCheckoutModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="my-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-300 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="checkout-dialog-title" className="text-lg font-extrabold text-slate-900">
                  Pembayaran {SUBSCRIPTION_PLANS[checkoutData.transaction.plan_name].name}
                </h2>
                <button
                  type="button"
                  onClick={() => void copyValue("ref", checkoutData.transaction.payment_ref)}
                  className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <span>Ref: {checkoutData.transaction.payment_ref}</span>
                  <Copy size={12} aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                aria-label="Tutup dialog pembayaran"
                onClick={() => setCheckoutModalOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Total Nominal Box */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                <div>
                  <p className="text-xs font-bold text-slate-700">Total Nominal yang Harus Dibayar</p>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                    {checkoutData.appliedPromo && checkoutData.appliedPromo.discountAmount > 0 && (
                      <span className="text-sm font-bold text-slate-500 line-through tabular-nums">
                        {formatIdr(checkoutData.appliedPromo.baseAmount)}
                      </span>
                    )}
                    <p className="text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                      {formatIdr(checkoutData.transaction.amount)}
                    </p>
                  </div>
                  {checkoutData.appliedPromo && checkoutData.appliedPromo.appliedPromoLabel && (
                    <p className="mt-1 text-xs font-extrabold text-[#065F46]">
                      Promo diterapkan: {checkoutData.appliedPromo.appliedPromoLabel} (-
                      {formatIdr(checkoutData.appliedPromo.discountAmount)})
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyValue("amount", String(checkoutData.transaction.amount))
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                >
                  {copiedKey === "amount" ? (
                    <CheckCircle2 size={14} className="text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>{copiedKey === "amount" ? "Tersalin" : "Salin Nominal"}</span>
                </button>
              </div>

              {checkoutData.autoQris && !showManualFallback ? (
                <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/40 p-4 text-center">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-left">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        QRIS Otomatis (GoPay, DANA, OVO, ShopeePay, M-Banking)
                      </p>
                      <p className="text-xs text-slate-700">
                        Paket langsung aktif otomatis beberapa detik setelah pembayaran berhasil.
                      </p>
                    </div>
                    <span className="rounded-md bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-extrabold text-[#065F46]">
                      {checkoutData.autoQris.isSandbox ? "Sandbox Midtrans" : "Verifikasi Otomatis"}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-2.5 pt-1">
                    {checkoutData.autoQris.qrString ? (
                      <div
                        id="pricing-dynamic-qr-box"
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                      >
                        <QRCodeCanvas
                          value={checkoutData.autoQris.qrString}
                          size={216}
                          level="M"
                          includeMargin={false}
                        />
                      </div>
                    ) : checkoutData.autoQris.qrImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={checkoutData.autoQris.qrImageUrl}
                        alt="QRIS Pembayaran Otomatis FotoKita"
                        className="h-56 w-56 rounded-xl border border-slate-200 bg-white object-contain p-2"
                      />
                    ) : null}

                    <div className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold text-sky-900">
                      <Loader2 size={14} className="animate-spin text-sky-700" aria-hidden="true" />
                      <span>Menunggu pembayaran... status dicek otomatis setiap 3 detik</span>
                    </div>

                    {checkoutData.autoQris.expiresAt && (
                      <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        Batas waktu QR: {checkoutData.autoQris.expiresAt}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {checkoutData.autoQris.qrString && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadDynamicQr(
                              checkoutData.transaction.payment_ref,
                              "FotoKita Pro QRIS",
                              checkoutData.transaction.amount,
                            )
                          }
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-400 bg-white px-3.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>Unduh Gambar QRIS</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={checkingLiveStatus}
                        onClick={() =>
                          void pollPaymentStatusOnce(checkoutData.transaction.payment_ref, true)
                        }
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        <RefreshCw
                          size={14}
                          className={checkingLiveStatus ? "animate-spin" : ""}
                          aria-hidden="true"
                        />
                        <span>
                          {checkingLiveStatus ? "Mengecek..." : "Cek Status Pembayaran Sekarang"}
                        </span>
                      </button>
                    </div>

                    {checkoutData.autoQris.isSandbox && (
                      <div className="w-full space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-[11px] leading-relaxed text-slate-800">
                        <p className="font-extrabold text-amber-950">
                          Ini QRIS Simulasi (Sandbox) · Jangan scan pakai M-Banking / DANA asli di HP
                        </p>
                        <p className="text-slate-700">
                          Aplikasi bank/e-wallet asli pasti menolak QR Sandbox supaya saldo Anda
                          tidak terpotong. Untuk mengetes bayar sampai paket Pro aktif:
                        </p>
                        <ol className="list-decimal space-y-1 pl-4">
                          <li>
                            Klik tombol <strong>Salin URL QR Sandbox</strong> di bawah.
                          </li>
                          <li>
                            Buka{" "}
                            <a
                              href="https://simulator.sandbox.midtrans.com/v2/qris/index"
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-sky-800 underline"
                            >
                              Midtrans QRIS Simulator
                            </a>
                            , tempel URL tersebut ke kolom <em>QR Code Image URL</em>, klik{" "}
                            <strong>Scan QR</strong> lalu klik <strong>Pay</strong>.
                          </li>
                          <li>
                            Kembali ke tab ini: dalam ~3 detik status Pro Anda otomatis aktif!
                          </li>
                        </ol>
                        {checkoutData.autoQris.qrImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              void copyValue("sandbox_qr_url", checkoutData.autoQris!.qrImageUrl!)
                            }
                            className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-amber-100/50"
                          >
                            {copiedKey === "sandbox_qr_url" ? (
                              <CheckCircle2
                                size={14}
                                className="text-emerald-700"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy size={14} aria-hidden="true" />
                            )}
                            <span>
                              {copiedKey === "sandbox_qr_url"
                                ? "URL QR Tersalin! Tempel di Simulator Midtrans"
                                : "Salin URL QR Sandbox"}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {paymentMethods.length > 0 && (
                    <div className="border-t border-emerald-200 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowManualFallback(true)}
                        className="inline-flex min-h-11 items-center px-2 text-xs font-bold text-slate-700 underline hover:text-slate-900"
                      >
                        Pilih transfer rekening bank / metode manual lainnya
                      </button>
                    </div>
                  )}
                </div>
              ) : paymentMethods.length > 0 ? (
                <div className="space-y-3">
                  {checkoutData.autoQris && (
                    <button
                      type="button"
                      onClick={() => setShowManualFallback(false)}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-sky-700 bg-sky-50 px-3 text-xs font-extrabold text-sky-900 hover:bg-sky-100"
                    >
                      Kembali ke QRIS Otomatis (Langsung Aktif Tanpa Menunggu Admin)
                    </button>
                  )}
                  <div>
                    <p className="mb-1.5 text-xs font-extrabold text-slate-800">
                      Pilih Opsi Pembayaran (QRIS / Bank)
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {paymentMethods.map((m) => {
                        const selected = activeMethod?.id === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSelectedMethodId(m.id)}
                            className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                              selected
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
                            }`}
                          >
                            {m.kind === "qris" ? (
                              <QrCode size={15} className="shrink-0" aria-hidden="true" />
                            ) : (
                              <Building2 size={15} className="shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{m.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeMethod && activeMethod.kind === "qris" && (
                    <div className="space-y-2.5 rounded-xl border border-slate-300 bg-slate-50/70 p-4 text-center">
                      <p className="text-sm font-extrabold text-slate-900">{activeMethod.name}</p>
                      {activeMethod.accountHolder && (
                        <p className="text-xs font-semibold text-slate-600">
                          a.n. {activeMethod.accountHolder}
                        </p>
                      )}

                      {dynamicQrisValue ? (
                        <div className="flex flex-col items-center gap-2.5">
                          <div
                            id="pricing-dynamic-qr-box"
                            className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                          >
                            <QRCodeCanvas
                              value={dynamicQrisValue}
                              size={210}
                              level="M"
                              includeMargin={false}
                            />
                          </div>
                          <p className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                            Nominal {formatIdr(checkoutData.transaction.amount)} otomatis terisi
                            saat QR di-scan
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              downloadDynamicQr(
                                checkoutData.transaction.payment_ref,
                                activeMethod.name,
                                checkoutData.transaction.amount,
                              )
                            }
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
                          >
                            <Download size={14} aria-hidden="true" />
                            <span>Unduh QRIS</span>
                          </button>
                        </div>
                      ) : activeMethod.qrisImageUrl ? (
                        <div className="flex flex-col items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeMethod.qrisImageUrl}
                            alt={`QRIS ${activeMethod.name}`}
                            className="max-h-60 w-auto rounded-xl border border-slate-200 bg-white object-contain p-1"
                          />
                          <p className="text-xs font-semibold text-slate-700">
                            Scan QRIS di atas lalu masukkan nominal{" "}
                            <strong className="text-slate-900">
                              {formatIdr(checkoutData.transaction.amount)}
                            </strong>
                          </p>
                        </div>
                      ) : null}

                      {activeMethod.instructions && (
                        <p className="text-xs text-slate-600">{activeMethod.instructions}</p>
                      )}
                    </div>
                  )}

                  {activeMethod && activeMethod.kind === "bank" && (
                    <div className="space-y-2.5 rounded-xl border border-slate-300 bg-slate-50/70 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-extrabold text-slate-900">{activeMethod.name}</p>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700">
                          Transfer Bank
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-600">
                            Nomor Rekening / Tujuan
                          </p>
                          <p className="font-mono text-base font-extrabold text-slate-900">
                            {activeMethod.accountNumber}
                          </p>
                          {activeMethod.accountHolder && (
                            <p className="text-xs font-semibold text-slate-700">
                              a.n. {activeMethod.accountHolder}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyValue("rek", activeMethod.accountNumber)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-900 hover:bg-slate-100"
                        >
                          {copiedKey === "rek" ? (
                            <CheckCircle2
                              size={14}
                              className="text-emerald-700"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy size={14} aria-hidden="true" />
                          )}
                          <span>{copiedKey === "rek" ? "Tersalin" : "Salin No. Rek"}</span>
                        </button>
                      </div>
                      {activeMethod.instructions && (
                        <p className="text-xs text-slate-600">{activeMethod.instructions}</p>
                      )}
                    </div>
                  )}

                  {userConfirmedRef === checkoutData.transaction.payment_ref ? (
                    <div
                      role="status"
                      className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900"
                    >
                      Menunggu Verifikasi Admin: konfirmasi pembayaran Ref{" "}
                      {checkoutData.transaction.payment_ref} sudah terkirim.
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <label
                        htmlFor="pay-sender-name"
                        className="block text-xs font-bold text-slate-800"
                      >
                        Nama Pengirim / Akun E-Wallet (opsional)
                      </label>
                      <input
                        id="pay-sender-name"
                        type="text"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Contoh: Tsaqif Hasbi / GoPay 0812..."
                        className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={confirmingPay}
                        onClick={() => void handleConfirmManualPayment()}
                        className="flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                      >
                        {confirmingPay
                          ? "Mengirim Konfirmasi..."
                          : "Saya Sudah Bayar / Konfirmasi Pembayaran"}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                  {checkoutData.channelNotice ||
                    "Metode pembayaran QRIS otomatis sedang dalam tahap aktivasi. Silakan coba kembali beberapa saat lagi."}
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
          </div>
        </div>
      )}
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
