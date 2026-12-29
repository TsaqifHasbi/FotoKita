"use client";

import { useState, type FormEvent } from "react";
import {
  Calendar,
  CheckCircle2,
  Download,
  Percent,
  Plus,
  RefreshCw,
  Repeat,
  Tag,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { formatIdr, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import type {
  AdminIncomeSummary,
  AdminTransactionView,
  DiscountKind,
  FirstPurchasePromoConfig,
  PlanId,
  PromoSettingsDoc,
  ScheduledPromoEvent,
} from "@/types/saas";

interface EventPresetTemplate {
  name: string;
  badgeText: string;
  startMd: string;
  endMd: string;
  discountValue: number;
}

const ANNUAL_EVENT_TEMPLATES: EventPresetTemplate[] = [
  {
    name: "Spesial Valentine & Couple LDR",
    badgeText: "Promo Valentine",
    startMd: "02-12",
    endMd: "02-16",
    discountValue: 25,
  },
  {
    name: "Semarak Kemerdekaan RI 17 Agustus",
    badgeText: "Promo Merdeka 17.8",
    startMd: "08-15",
    endMd: "08-19",
    discountValue: 17,
  },
  {
    name: "Harbolnas 11.11",
    badgeText: "Harbolnas 11.11",
    startMd: "11-10",
    endMd: "11-12",
    discountValue: 25,
  },
  {
    name: "Harbolnas 12.12",
    badgeText: "Harbolnas 12.12",
    startMd: "12-11",
    endMd: "12-13",
    discountValue: 30,
  },
  {
    name: "Libur Natal & Tahun Baru",
    badgeText: "Spesial Akhir Tahun",
    startMd: "12-24",
    endMd: "01-02",
    discountValue: 20,
  },
];

const MONTH_NAMES_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function formatPromoDateRange(ev: ScheduledPromoEvent): string {
  const fmtMd = (md: string) => {
    const clean = md.length === 10 ? md.slice(5) : md;
    const [m, d] = clean.split("-");
    const mName = MONTH_NAMES_ID[Math.max(0, Math.min(11, Number(m) - 1))] ?? m;
    return `${Number(d)} ${mName}`;
  };

  if (ev.repeatYearly) {
    return `${fmtMd(ev.startDate)} s/d ${fmtMd(ev.endDate)} (Berulang setiap tahun)`;
  }
  return `${ev.startDate} s/d ${ev.endDate} (Sekali periode)`;
}

function isEventCurrentlyLiveClient(ev: ScheduledPromoEvent): boolean {
  if (!ev.isActive) return false;
  const wibYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (ev.repeatYearly) {
    const md = wibYmd.slice(5);
    const startMd = ev.startDate.length === 10 ? ev.startDate.slice(5) : ev.startDate;
    const endMd = ev.endDate.length === 10 ? ev.endDate.slice(5) : ev.endDate;
    return startMd <= endMd ? md >= startMd && md <= endMd : md >= startMd || md <= endMd;
  }
  return wibYmd >= ev.startDate && wibYmd <= ev.endDate;
}

function appliesLabel(target: "all" | PlanId): string {
  if (target === "pro_weekly") return "Khusus Pro Mingguan";
  if (target === "pro_monthly") return "Khusus Pro Bulanan";
  return "Semua Paket Pro";
}

function discountSummaryLabel(kind: DiscountKind, val: number): string {
  return kind === "percent" ? `Diskon ${val}%` : `Potongan ${formatIdr(val)}`;
}

export function AdminPromosSection({
  initialPromoSettings,
}: {
  initialPromoSettings: PromoSettingsDoc;
}) {
  const [fp, setFp] = useState<FirstPurchasePromoConfig>(initialPromoSettings.firstPurchase);
  const [savingFp, setSavingFp] = useState(false);

  const [events, setEvents] = useState<ScheduledPromoEvent[]>(initialPromoSettings.events);
  const [evName, setEvName] = useState("");
  const [evBadge, setEvBadge] = useState("");
  const [evKind, setEvKind] = useState<DiscountKind>("percent");
  const [evValue, setEvValue] = useState("20");
  const [evApplies, setEvApplies] = useState<"all" | PlanId>("all");
  const [evStartDate, setEvStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evEndDate, setEvEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evRepeatYearly, setEvRepeatYearly] = useState(true);
  const [creatingEv, setCreatingEv] = useState(false);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSaveFirstPurchase = async (e: FormEvent) => {
    e.preventDefault();
    setSavingFp(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/promos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fp),
      });
      const json = (await res.json()) as {
        firstPurchase?: FirstPurchasePromoConfig;
        error?: string;
      };
      if (!res.ok || !json.firstPurchase) {
        throw new Error(json.error || "Gagal menyimpan promo pembelian pertama.");
      }
      setFp(json.firstPurchase);
      setFeedback({
        ok: true,
        text: json.firstPurchase.enabled
          ? `Promo Pembelian Pertama aktif (${discountSummaryLabel(
              json.firstPurchase.discountKind,
              json.firstPurchase.discountValue,
            )}).`
          : "Promo Pembelian Pertama disimpan dalam keadaan nonaktif.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan promo.",
      });
    } finally {
      setSavingFp(false);
    }
  };

  const applyEventPreset = (tpl: EventPresetTemplate) => {
    const year = new Date().getFullYear();
    const endYear = tpl.endMd < tpl.startMd ? year + 1 : year;
    setEvName(tpl.name);
    setEvBadge(tpl.badgeText);
    setEvKind("percent");
    setEvValue(String(tpl.discountValue));
    setEvApplies("all");
    setEvStartDate(`${year}-${tpl.startMd}`);
    setEvEndDate(`${endYear}-${tpl.endMd}`);
    setEvRepeatYearly(true);
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingEv(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: evName.trim(),
          badgeText: evBadge.trim() || evName.trim(),
          discountKind: evKind,
          discountValue: Number(evValue) || 0,
          appliesTo: evApplies,
          startDate: evStartDate,
          endDate: evEndDate,
          repeatYearly: evRepeatYearly,
          isActive: true,
        }),
      });
      const json = (await res.json()) as { event?: ScheduledPromoEvent; error?: string };
      if (!res.ok || !json.event) {
        throw new Error(json.error || "Gagal menambahkan jadwal promo.");
      }
      setEvents((prev) => [json.event!, ...prev]);
      setEvName("");
      setEvBadge("");
      setFeedback({
        ok: true,
        text: `Jadwal promo "${json.event.name}" berhasil ditambahkan.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menambahkan jadwal promo.",
      });
    } finally {
      setCreatingEv(false);
    }
  };

  const handlePatchEvent = async (
    ev: ScheduledPromoEvent,
    patch: { isActive?: boolean; repeatYearly?: boolean },
  ) => {
    setBusyEventId(ev.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/promos/${ev.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { event?: ScheduledPromoEvent; error?: string };
      if (!res.ok || !json.event) {
        throw new Error(json.error || "Gagal memperbarui jadwal promo.");
      }
      setEvents((prev) => prev.map((x) => (x.id === ev.id ? json.event! : x)));
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal memperbarui jadwal promo.",
      });
    } finally {
      setBusyEventId(null);
    }
  };

  const handleDeleteEvent = async (ev: ScheduledPromoEvent) => {
    setBusyEventId(ev.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/promos/${ev.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Gagal menghapus jadwal promo.");
      }
      setEvents((prev) => prev.filter((x) => x.id !== ev.id));
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menghapus jadwal promo.",
      });
    } finally {
      setBusyEventId(null);
    }
  };

  const previewWeeklyAfterFp =
    fp.discountKind === "percent"
      ? Math.max(1000, Math.round(15000 * (1 - fp.discountValue / 100)))
      : Math.max(1000, 15000 - fp.discountValue);
  const previewMonthlyAfterFp =
    fp.discountKind === "percent"
      ? Math.max(1000, Math.round(39000 * (1 - fp.discountValue / 100)))
      : Math.max(1000, 39000 - fp.discountValue);

  return (
    <section aria-label="Pengaturan Promo & Event" className="mt-6 space-y-6">
      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.ok
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {feedback.ok && (
            <CheckCircle2 size={16} className="shrink-0 text-emerald-800" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. PROMO PEMBELIAN PERTAMA TIAP AKUN */}
      <form
        onSubmit={handleSaveFirstPurchase}
        className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <Tag size={18} className="text-sky-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-slate-900">
                1. Promo Pembelian Pertama Tiap Akun
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Otomatis diberikan 1 kali saja untuk setiap akun yang belum pernah memiliki transaksi
              Pro berstatus lunas (diverifikasi langsung di database server saat checkout).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={fp.enabled}
            onClick={() => setFp((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-xs font-extrabold transition ${
              fp.enabled
                ? "border-emerald-700 bg-[#D1FAE5] text-[#065F46]"
                : "border-slate-400 bg-slate-100 text-slate-800"
            }`}
          >
            <span>{fp.enabled ? "Status: AKTIF" : "Status: NONAKTIF"}</span>
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="fp-label"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              Label Badge Promo
            </label>
            <input
              id="fp-label"
              type="text"
              maxLength={60}
              value={fp.label}
              onChange={(e) => setFp((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="Promo Pembelian Pertama"
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="fp-kind"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              Jenis Potongan
            </label>
            <select
              id="fp-kind"
              value={fp.discountKind}
              onChange={(e) =>
                setFp((prev) => ({
                  ...prev,
                  discountKind: e.target.value === "fixed" ? "fixed" : "percent",
                  discountValue: e.target.value === "fixed" ? 5000 : 20,
                }))
              }
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              <option value="percent">Persentase (%)</option>
              <option value="fixed">Potongan Rupiah (Rp)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="fp-value"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              {fp.discountKind === "percent" ? "Besar Diskon (1 - 90%)" : "Potongan Harga (Rp)"}
            </label>
            <input
              id="fp-value"
              type="number"
              min={fp.discountKind === "percent" ? 1 : 500}
              max={fp.discountKind === "percent" ? 90 : 38000}
              value={fp.discountValue}
              onChange={(e) =>
                setFp((prev) => ({ ...prev, discountValue: Number(e.target.value) || 0 }))
              }
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="fp-applies"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              Berlaku Untuk Paket
            </label>
            <select
              id="fp-applies"
              value={fp.appliesTo}
              onChange={(e) =>
                setFp((prev) => ({
                  ...prev,
                  appliesTo:
                    e.target.value === "pro_weekly" || e.target.value === "pro_monthly"
                      ? e.target.value
                      : "all",
                }))
              }
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              <option value="all">Semua Paket (Mingguan &amp; Bulanan)</option>
              <option value="pro_weekly">Hanya Pro Mingguan</option>
              <option value="pro_monthly">Hanya Pro Bulanan</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs text-slate-700 tabular-nums">
            Simulasi harga user baru:{" "}
            <strong>Mingguan {formatIdr(previewWeeklyAfterFp)}</strong> (dari Rp 15.000) ·{" "}
            <strong>Bulanan {formatIdr(previewMonthlyAfterFp)}</strong> (dari Rp 39.000)
          </p>
          <button
            type="submit"
            disabled={savingFp}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-xs font-bold text-white transition hover:bg-sky-800 disabled:opacity-60"
          >
            {savingFp ? "Menyimpan..." : "Simpan Setelan Pembelian Pertama"}
          </button>
        </div>
      </form>

      {/* 2. PROMO RENTANG TANGGAL & PERISTIWA TAHUNAN */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreateEvent}
          className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-sky-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-slate-900">
                2. Buat Promo Tanggal / Peristiwa
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Atur diskon otomatis pada rentang tanggal tertentu. Aktifkan perulangan tahunan agar
              promo menyala sendiri setiap tahun di tanggal tersebut.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-extrabold text-slate-700">
              Isi cepat dari peristiwa populer:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ANNUAL_EVENT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.badgeText}
                  type="button"
                  onClick={() => applyEventPreset(tpl)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-800 transition hover:border-slate-500 hover:bg-slate-100"
                >
                  {tpl.badgeText} (-{tpl.discountValue}%)
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-name"
              className="mb-1 block text-xs font-bold text-slate-800"
            >
              Nama Peristiwa / Kampanye Promo
            </label>
            <input
              id="ev-name"
              type="text"
              required
              maxLength={60}
              value={evName}
              onChange={(e) => setEvName(e.target.value)}
              placeholder="Contoh: Promo Valentine Couple LDR"
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="ev-badge"
              className="mb-1 block text-xs font-bold text-slate-800"
            >
              Teks Badge di Halaman Harga (opsional)
            </label>
            <input
              id="ev-badge"
              type="text"
              maxLength={48}
              value={evBadge}
              onChange={(e) => setEvBadge(e.target.value)}
              placeholder="Contoh: Spesial Valentine"
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ev-kind"
                className="mb-1 block text-xs font-bold text-slate-800"
              >
                Jenis Diskon
              </label>
              <select
                id="ev-kind"
                value={evKind}
                onChange={(e) => {
                  const nextKind = e.target.value === "fixed" ? "fixed" : "percent";
                  setEvKind(nextKind);
                  setEvValue(nextKind === "fixed" ? "5000" : "20");
                }}
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
              >
                <option value="percent">Persentase (%)</option>
                <option value="fixed">Rupiah (Rp)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ev-val"
                className="mb-1 block text-xs font-bold text-slate-800"
              >
                {evKind === "percent" ? "Diskon (%)" : "Potongan (Rp)"}
              </label>
              <input
                id="ev-val"
                type="number"
                required
                min={evKind === "percent" ? 1 : 500}
                max={evKind === "percent" ? 90 : 38000}
                value={evValue}
                onChange={(e) => setEvValue(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-bold text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-applies"
              className="mb-1 block text-xs font-bold text-slate-800"
            >
              Target Paket
            </label>
            <select
              id="ev-applies"
              value={evApplies}
              onChange={(e) =>
                setEvApplies(
                  e.target.value === "pro_weekly" || e.target.value === "pro_monthly"
                    ? e.target.value
                    : "all",
                )
              }
              className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              <option value="all">Semua Paket Pro</option>
              <option value="pro_weekly">Hanya Pro Mingguan</option>
              <option value="pro_monthly">Hanya Pro Bulanan</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ev-start"
                className="mb-1 block text-xs font-bold text-slate-800"
              >
                Tanggal Mulai
              </label>
              <input
                id="ev-start"
                type="date"
                required
                value={evStartDate}
                onChange={(e) => setEvStartDate(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="ev-end"
                className="mb-1 block text-xs font-bold text-slate-800"
              >
                Tanggal Selesai
              </label>
              <input
                id="ev-end"
                type="date"
                required
                value={evEndDate}
                onChange={(e) => setEvEndDate(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 text-sm font-semibold text-slate-900"
              />
            </div>
          </div>

          <label
            htmlFor="ev-repeat-yearly"
            className="flex min-h-11 items-start gap-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs"
          >
            <input
              id="ev-repeat-yearly"
              type="checkbox"
              checked={evRepeatYearly}
              onChange={(e) => setEvRepeatYearly(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-sky-700"
            />
            <span>
              <strong className="block font-extrabold text-slate-900">
                Ulangi otomatis setiap tahun di tanggal ini
              </strong>
              <span className="text-slate-600">
                Sistem menyimpan bulan &amp; tanggalnya saja sehingga tahun depan promo otomatis
                aktif lagi tanpa perlu disetel ulang.
              </span>
            </span>
          </label>

          <button
            type="submit"
            disabled={creatingEv}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{creatingEv ? "Menambahkan..." : "Tambah Jadwal Promo"}</span>
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-slate-300 bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Daftar Jadwal Promo &amp; Peristiwa ({events.length})
              </h3>
              <p className="text-xs text-slate-600">
                Jika ada beberapa promo aktif bersamaan, pembeli otomatis mendapat diskon terbesar.
              </p>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-600">
              Belum ada jadwal promo tanggal atau peristiwa tahunan. Gunakan form di sebelah kiri
              atau klik tombol peristiwa populer untuk membuat jadwal baru.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {events.map((ev) => {
                const liveNow = isEventCurrentlyLiveClient(ev);
                const busy = busyEventId === ev.id;
                return (
                  <div
                    key={ev.id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                            !ev.isActive
                              ? "bg-slate-200 text-slate-700"
                              : liveNow
                                ? "bg-[#D1FAE5] text-[#065F46]"
                                : "bg-[#FEF3C7] text-[#78350F]"
                          }`}
                        >
                          {!ev.isActive
                            ? "Nonaktif"
                            : liveNow
                              ? "Sedang Berlangsung Hari Ini"
                              : "Terjadwal"}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-extrabold text-sky-900">
                          <Percent size={11} aria-hidden="true" />
                          <span>{discountSummaryLabel(ev.discountKind, ev.discountValue)}</span>
                        </span>
                        {ev.repeatYearly && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800">
                            <Repeat size={11} aria-hidden="true" />
                            <span>Tahunan</span>
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-extrabold text-slate-900">{ev.name}</p>
                      <p className="text-xs font-semibold text-slate-600 tabular-nums">
                        {formatPromoDateRange(ev)} · {appliesLabel(ev.appliesTo)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handlePatchEvent(ev, { repeatYearly: !ev.repeatYearly })
                        }
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                      >
                        <Repeat size={13} aria-hidden="true" />
                        <span>{ev.repeatYearly ? "Tahunan" : "Sekali"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePatchEvent(ev, { isActive: !ev.isActive })}
                        className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold transition disabled:opacity-60 ${
                          ev.isActive
                            ? "border-slate-500 bg-white text-slate-900 hover:bg-slate-100"
                            : "border-sky-700 bg-sky-700 text-white hover:bg-sky-800"
                        }`}
                      >
                        {ev.isActive ? "Matikan" : "Aktifkan"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteEvent(ev)}
                        aria-label={`Hapus promo ${ev.name}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900 hover:bg-red-100 disabled:opacity-60"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function AdminIncomeSection({
  initialIncome,
  transactions,
}: {
  initialIncome: AdminIncomeSummary;
  transactions: AdminTransactionView[];
}) {
  const [income, setIncome] = useState<AdminIncomeSummary>(initialIncome);
  const [refreshing, setRefreshing] = useState(false);

  const refreshIncome = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/income", { cache: "no-store" });
      const json = (await res.json()) as { income?: AdminIncomeSummary };
      if (res.ok && json.income) {
        setIncome(json.income);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const paidTxList = transactions.filter((t) => t.status === "paid");

  const handleExportCsv = () => {
    const header = [
      "Tanggal",
      "Referensi",
      "Email",
      "Paket",
      "Harga_Normal_IDR",
      "Diskon_IDR",
      "Nominal_Lunas_Gross_IDR",
      "Estimasi_Bersih_Net_IDR",
      "Promo",
    ];
    const lines = paidTxList.map((t) => {
      const net = Math.max(0, t.amount - Math.round(t.amount * 0.007));
      return [
        new Date(t.created_at).toISOString(),
        t.payment_ref,
        `"${(t.userEmail || "").replace(/"/g, '""')}"`,
        t.plan_name,
        t.baseAmount,
        t.discountAmount,
        t.amount,
        net,
        `"${(t.promoLabel || "-").replace(/"/g, '""')}"`,
      ].join(",");
    });
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fotokita-income-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const maxMonthlyGross = Math.max(
    1,
    ...income.monthlySeries.map((m) => m.grossIdr),
  );

  return (
    <section aria-label="Laporan Pendapatan FotoKita" className="mt-6 space-y-6">
      <div className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-emerald-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-slate-900">
                Ringkasan Income &amp; Arus Kas Langganan Pro
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Dihitung dari seluruh transaksi berstatus <strong>Paid (Lunas)</strong>. Estimasi
              bersih memperhitungkan potongan biaya MDR QRIS Midtrans sebesar 0,7%.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={paidTxList.length === 0}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-500 bg-white px-3.5 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <Download size={14} aria-hidden="true" />
              <span>Unduh CSV Pendapatan</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refreshIncome()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw
                size={14}
                className={refreshing ? "animate-spin" : ""}
                aria-hidden="true"
              />
              <span>{refreshing ? "Memuat..." : "Segarkan Income"}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-4">
            <p className="text-xs font-bold text-slate-700">Total Pendapatan Kotor (Gross)</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatIdr(income.totalGrossIdr)}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#065F46] tabular-nums">
              Estimasi Bersih (Net -0,7%): {formatIdr(income.totalEstimatedNetIdr)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">Pendapatan Bulan Ini</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatIdr(income.thisMonthGrossIdr)}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
              Bersih bulan ini: {formatIdr(income.thisMonthNetIdr)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">Hari Ini &amp; 7 Hari Terakhir</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatIdr(income.todayGrossIdr)}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
              7 hari terakhir: {formatIdr(income.last7DaysGrossIdr)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">Transaksi Lunas &amp; Rata-Rata</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {income.paidTransactionsCount.toLocaleString("id-ID")} transaksi
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
              Rata-rata: {formatIdr(income.averageOrderValueIdr)} · Pending:{" "}
              {income.pendingTransactionsCount}
            </p>
          </div>
        </div>

        {/* Tren 6 Bulan & Rincian per Paket */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-7">
            <h3 className="text-sm font-extrabold text-slate-900">
              Tren Pendapatan 6 Bulan Terakhir
            </h3>
            <div className="mt-4 space-y-3">
              {income.monthlySeries.map((m) => {
                const widthPct =
                  m.grossIdr > 0 ? Math.max(6, Math.round((m.grossIdr / maxMonthlyGross) * 100)) : 0;
                return (
                  <div key={m.monthKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-bold text-slate-800">{m.monthLabel}</span>
                      <span className="font-extrabold text-slate-900">
                        {formatIdr(m.grossIdr)}{" "}
                        <span className="font-semibold text-slate-600">
                          ({m.paidCount} lunas)
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-sky-700 transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
            <h3 className="text-sm font-extrabold text-slate-900">Kontribusi per Paket Pro</h3>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">
                  {SUBSCRIPTION_PLANS.pro_weekly.name}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-800 tabular-nums">
                  {income.byPlan.pro_weekly.count} terjual
                </span>
              </div>
              <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                {formatIdr(income.byPlan.pro_weekly.grossIdr)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">
                  {SUBSCRIPTION_PLANS.pro_monthly.name}
                </span>
                <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900 tabular-nums">
                  {income.byPlan.pro_monthly.count} terjual
                </span>
              </div>
              <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                {formatIdr(income.byPlan.pro_monthly.grossIdr)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700">Total Subsidi Diskon Promo</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {formatIdr(income.totalDiscountGivenIdr)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabel Buku Kas Transaksi Lunas */}
      <div className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-6">
        <h3 className="text-base font-extrabold text-slate-900">
          Buku Kas Transaksi Lunas Terbaru ({paidTxList.length})
        </h3>
        {paidTxList.length === 0 ? (
          <p className="mt-3 text-xs font-semibold text-slate-600">
            Belum ada transaksi berstatus Paid. Begitu pengguna menyelesaikan pembayaran QRIS atau
            disetujui manual, pemasukan otomatis tercatat di buku kas ini.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-extrabold text-slate-800">
                  <th className="px-3.5 py-3">Waktu</th>
                  <th className="px-3.5 py-3">Referensi</th>
                  <th className="px-3.5 py-3">Pembeli</th>
                  <th className="px-3.5 py-3">Paket &amp; Promo</th>
                  <th className="px-3.5 py-3">Gross Masuk</th>
                  <th className="px-3.5 py-3">Est. Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paidTxList.slice(0, 40).map((t) => {
                  const net = Math.max(0, t.amount - Math.round(t.amount * 0.007));
                  return (
                    <tr key={t.id} className="text-slate-800">
                      <td className="px-3.5 py-3 tabular-nums text-slate-600">
                        {new Date(t.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-3.5 py-3 font-mono font-bold text-slate-900">
                        {t.payment_ref}
                      </td>
                      <td className="px-3.5 py-3 font-semibold">{t.userEmail}</td>
                      <td className="px-3.5 py-3">
                        <span className="font-bold text-slate-900">
                          {SUBSCRIPTION_PLANS[t.plan_name]?.name ?? t.plan_name}
                        </span>
                        {t.discountAmount > 0 && (
                          <span className="ml-1.5 inline-block rounded bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-extrabold text-[#065F46]">
                            {t.promoLabel || "Promo"} (-{formatIdr(t.discountAmount)})
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 font-extrabold text-slate-900 tabular-nums">
                        {formatIdr(t.amount)}
                      </td>
                      <td className="px-3.5 py-3 font-bold text-[#065F46] tabular-nums">
                        {formatIdr(net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
