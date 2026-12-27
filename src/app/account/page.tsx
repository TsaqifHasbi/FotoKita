"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";
import { LDR_THEMES } from "@/lib/ldr/themes";
import { formatIdr, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import type { LdrAccountDraftItem, LdrLayoutId, LdrThemeId } from "@/types/ldr";
import type { UserTransactionView } from "@/types/saas";

function formatDateTimeId(iso: string): string {
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function layoutLabel(id: LdrLayoutId): string {
  if (id === "4-cut") return "4-Cut Classic";
  if (id === "2x2-grid") return "2x2 Grid";
  return "3-Cut";
}

function themeLabel(id: LdrThemeId): string {
  if (id === "custom") return "Background Kustom";
  return LDR_THEMES.find((t) => t.id === id)?.name ?? id;
}

export default function AccountPage() {
  const { viewer, loading: viewerLoading, refresh: refreshViewer } = useViewer();
  const [drafts, setDrafts] = useState<LdrAccountDraftItem[]>([]);
  const [transactions, setTransactions] = useState<UserTransactionView[]>([]);
  const [fetching, setFetching] = useState(false);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LdrAccountDraftItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAccountOverview = useCallback(async (userId: string) => {
    setFetching(true);
    setError(null);
    try {
      const res = await fetch("/api/account/overview", { cache: "no-store" });
      if (res.status === 401) {
        setDrafts([]);
        setTransactions([]);
        return;
      }
      const json = (await res.json()) as {
        drafts?: LdrAccountDraftItem[];
        transactions?: UserTransactionView[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat data akun.");
      }
      setDrafts(Array.isArray(json.drafts) ? json.drafts : []);
      setTransactions(Array.isArray(json.transactions) ? json.transactions : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data akun.");
    } finally {
      setLoadedForUserId(userId);
      setFetching(false);
    }
  }, []);

  const currentUserId = viewer.user?.id ?? null;

  useEffect(() => {
    if (viewerLoading || !currentUserId) return;
    let active = true;
    fetch("/api/account/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setDrafts([]);
          setTransactions([]);
          return;
        }
        const json = (await res.json()) as {
          drafts?: LdrAccountDraftItem[];
          transactions?: UserTransactionView[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat data akun.");
        }
        if (!active) return;
        setDrafts(Array.isArray(json.drafts) ? json.drafts : []);
        setTransactions(Array.isArray(json.transactions) ? json.transactions : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Gagal memuat data akun.");
      })
      .finally(() => {
        if (active) setLoadedForUserId(currentUserId);
      });
    return () => {
      active = false;
    };
  }, [viewerLoading, currentUserId]);

  const isOverviewLoading =
    Boolean(currentUserId) && (fetching || loadedForUserId !== currentUserId);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !deleting) setDeleteTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteTarget, deleting]);

  const handleCopyLink = async (shareToken: string) => {
    const url = `${window.location.origin}/ldr/join/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(shareToken);
      window.setTimeout(() => {
        setCopiedToken((prev) => (prev === shareToken ? null : prev));
      }, 2000);
    } catch {
      /* ignore clipboard restrictions */
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/account/overview?token=${encodeURIComponent(deleteTarget.shareToken)}`,
        { method: "DELETE" },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus draft LDR.");
      }
      setDrafts((prev) => prev.filter((d) => d.shareToken !== deleteTarget.shareToken));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus draft LDR.");
    } finally {
      setDeleting(false);
    }
  };

  const tierBadge =
    viewer.tier === "admin"
      ? { label: "Admin", cls: "bg-slate-900 text-white" }
      : viewer.tier === "pro"
        ? { label: "FotoKita Pro Aktif", cls: "bg-emerald-100 text-emerald-900" }
        : { label: "Paket Free", cls: "bg-slate-200 text-slate-900" };

  return (
    <div className="paper-surface min-h-screen flex flex-col">
      <SiteTopbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {viewerLoading ? (
          <div className="rounded-2xl border border-slate-300 bg-white p-8 text-sm font-semibold text-slate-700">
            Memuat profil akun...
          </div>
        ) : !viewer.user ? (
          <section className="mx-auto max-w-lg rounded-2xl border border-slate-300 bg-white p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Riwayat Draft LDR &amp; Akun
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Masuk ke akun FotoKita Anda untuk melihat seluruh tautan Draft LDR yang pernah Anda
              buat, memantau masa aktif paket FotoKita Pro, serta memeriksa status transaksi.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/login?next=/account"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
              >
                Masuk ke Akun
              </Link>
              <Link
                href="/studio"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-600 bg-white px-5 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
              >
                Buka Solo Booth
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-8">
            <section
              aria-labelledby="account-profile-heading"
              className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8"
            >
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1
                      id="account-profile-heading"
                      className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
                    >
                      {viewer.user.fullName || "Akun FotoKita"}
                    </h1>
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-extrabold ${tierBadge.cls}`}
                    >
                      {tierBadge.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-700">
                    {viewer.user.email}
                  </p>
                  {viewer.user.subscriptionExpiresAt && viewer.tier === "pro" && (
                    <p className="mt-1 text-xs font-semibold text-emerald-900">
                      Masa aktif Pro berlaku sampai{" "}
                      <span className="tabular-nums font-extrabold">
                        {formatDateTimeId(viewer.user.subscriptionExpiresAt)}
                      </span>
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-600">
                    Masa simpan Draft LDR akun Anda:{" "}
                    <strong className="text-slate-900 tabular-nums">
                      {viewer.ldrExpiryHours} jam ({viewer.ldrExpiryHours / 24} hari)
                    </strong>{" "}
                    · Watermark ekspor:{" "}
                    <strong className="text-slate-900">
                      {viewer.includeWatermark ? "Aktif (Free)" : "Tanpa watermark (Pro)"}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {viewer.tier === "free" && (
                    <Link
                      href="/pricing"
                      className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
                    >
                      Upgrade ke Pro
                    </Link>
                  )}
                  <Link
                    href="/reset-password"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    <span>Ubah Kata Sandi</span>
                  </Link>
                  <button
                    type="button"
                    disabled={isOverviewLoading}
                    onClick={() => {
                      void refreshViewer();
                      if (currentUserId) void loadAccountOverview(currentUserId);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw
                      size={15}
                      aria-hidden="true"
                      className={isOverviewLoading ? "animate-spin" : ""}
                    />
                    <span>Muat Ulang</span>
                  </button>
                </div>
              </div>
            </section>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-900"
              >
                {error}
              </div>
            )}

            <section aria-labelledby="account-drafts-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="account-drafts-heading"
                    className="text-xl font-extrabold tracking-tight text-slate-900"
                  >
                    Riwayat Draft LDR Saya
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-700">
                    Buka kembali editor kolaborasi, salin tautan undangan pasangan, atau hapus draft
                    lebih awal sebelum jadwal pembersihan otomatis.
                  </p>
                </div>
                <Link
                  href="/ldr/create"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Buat Draft LDR Baru</span>
                </Link>
              </div>

              {isOverviewLoading ? (
                <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm font-semibold text-slate-700">
                  Memuat daftar draft LDR...
                </div>
              ) : drafts.length === 0 ? (
                <div className="rounded-2xl border border-slate-300 bg-white p-8">
                  <p className="text-base font-extrabold text-slate-900">
                    Belum ada Draft LDR yang tersimpan
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    Mulai potret bagian Anda terlebih dahulu, lalu kirimkan tautannya agar pasangan
                    atau sahabat bisa menyusul kapan saja.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-2xl border border-slate-300 bg-white">
                  {drafts.map((item) => {
                    const statusBadge = item.isExpired
                      ? {
                          label: "Kedaluwarsa",
                          cls: "bg-[#FEE2E2] text-[#991B1B]",
                        }
                      : item.status === "completed"
                        ? {
                            label: "Selesai Berdua",
                            cls: "bg-[#D1FAE5] text-[#065F46]",
                          }
                        : {
                            label: "Menunggu Pasangan",
                            cls: "bg-[#FEF3C7] text-[#78350F]",
                          };

                    const routeTitle =
                      item.creatorName || item.partnerName
                        ? `${item.creatorName || "Orang A"}${
                            item.creatorCity ? ` (${item.creatorCity})` : ""
                          } · ${item.partnerName || "Menunggu Orang B"}${
                            item.partnerCity ? ` (${item.partnerCity})` : ""
                          }`
                        : item.caption || `Draft ${layoutLabel(item.layoutType)}`;

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-md px-2.5 py-0.5 text-xs font-extrabold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-700">
                              {layoutLabel(item.layoutType)} · {themeLabel(item.themeBgId)}
                            </span>
                            {item.hasPin && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-800">
                                <Lock size={12} aria-hidden="true" />
                                <span>PIN Aktif</span>
                              </span>
                            )}
                          </div>

                          <p className="text-base font-extrabold text-slate-900">{routeTitle}</p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                            <span>Dibuat: {formatDateTimeId(item.createdAt)}</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock size={12} aria-hidden="true" />
                              <span>Berlaku s/d: {formatDateTimeId(item.expiresAt)}</span>
                            </span>
                            <span className="font-mono text-slate-700">
                              Token: {item.shareToken}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isExpired && (
                            <>
                              <Link
                                href={`/ldr/join/${item.shareToken}`}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-bold text-white transition hover:bg-sky-800"
                              >
                                <span>
                                  {item.status === "completed" ? "Buka Editor" : "Buka Tautan"}
                                </span>
                                <ExternalLink size={14} aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleCopyLink(item.shareToken)}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                              >
                                {copiedToken === item.shareToken ? (
                                  <>
                                    <Check size={14} aria-hidden="true" className="text-emerald-700" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={14} aria-hidden="true" />
                                    <span>Salin Link</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-red-800 transition hover:bg-red-50"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section aria-labelledby="account-tx-heading" className="space-y-4">
              <div>
                <h2
                  id="account-tx-heading"
                  className="text-xl font-extrabold tracking-tight text-slate-900"
                >
                  Riwayat Transaksi Langganan Pro
                </h2>
                <p className="mt-0.5 text-sm text-slate-700">
                  Catatan pembelian paket Mingguan maupun Bulanan pada akun Anda.
                </p>
              </div>

              {isOverviewLoading ? (
                <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm font-semibold text-slate-700">
                  Memuat riwayat transaksi...
                </div>
              ) : transactions.length === 0 ? (
                <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm text-slate-700">
                  Belum ada transaksi langganan Pro. Lihat perbandingan fitur di halaman{" "}
                  <Link href="/pricing" className="font-bold text-sky-800 underline">
                    Harga &amp; Pro
                  </Link>
                  .
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-300 bg-white">
                  <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-800">
                        <th className="px-4 py-3">Referensi</th>
                        <th className="px-4 py-3">Paket</th>
                        <th className="px-4 py-3">Nominal</th>
                        <th className="px-4 py-3">Metode</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {transactions.map((tx) => {
                        const plan = SUBSCRIPTION_PLANS[tx.plan_name];
                        const badge =
                          tx.status === "paid"
                            ? { label: "Aktif / Lunas", cls: "bg-[#D1FAE5] text-[#065F46]" }
                            : tx.status === "failed"
                              ? { label: "Gagal / Batal", cls: "bg-[#FEE2E2] text-[#991B1B]" }
                              : {
                                  label: tx.userConfirmedAt
                                    ? "Menunggu Verifikasi Admin"
                                    : "Menunggu Pembayaran",
                                  cls: "bg-[#FEF3C7] text-[#78350F]",
                                };

                        return (
                          <tr key={tx.id} className="text-slate-800">
                            <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                              {tx.payment_ref}
                            </td>
                            <td className="px-4 py-3 font-bold">
                              {plan?.name ?? tx.plan_name}
                            </td>
                            <td className="px-4 py-3 font-bold tabular-nums">
                              {formatIdr(tx.amount)}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                              {tx.methodLabel || "QRIS / Transfer"}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-extrabold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                              {formatDateTimeId(tx.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-300 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs font-semibold text-slate-600 sm:px-6">
          <span>FotoKita Photobooth Studio</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-slate-900">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-slate-900">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-draft-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="delete-draft-dialog-title"
                className="text-lg font-extrabold text-slate-900"
              >
                Hapus Draft LDR Ini?
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Seluruh potongan foto privat pada token{" "}
              <span className="font-mono font-bold text-slate-900">
                {deleteTarget.shareToken}
              </span>{" "}
              akan dihapus permanen dari server dan tautan pasangan tidak dapat dibuka lagi.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-400 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteDraft()}
                className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
