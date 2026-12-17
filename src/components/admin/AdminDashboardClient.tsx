"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, BarChart3, RefreshCw, Search, Trash2, Upload, X } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import type {
  AdminMetricsSummary,
  AssetRecord,
  AssetType,
  FrameAnalyticsCategory,
  FrameUsageAnalyticsSummary,
  ProfileRecord,
  UserRole,
} from "@/types/saas";

interface AdminDashboardClientProps {
  initialSummary: AdminMetricsSummary;
  initialAssets: AssetRecord[];
  initialUsers: ProfileRecord[];
  initialFrameAnalytics: FrameUsageAnalyticsSummary;
  currentAdminId: string;
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  frame: "Frame Strip",
  ldr_background: "Background LDR",
  sticker: "Stiker",
};

export default function AdminDashboardClient({
  initialSummary,
  initialAssets,
  initialUsers,
  initialFrameAnalytics,
  currentAdminId,
}: AdminDashboardClientProps) {
  const [section, setSection] = useState<"assets" | "users">("assets");
  const [summary, setSummary] = useState<AdminMetricsSummary>(initialSummary);
  const [frameAnalytics, setFrameAnalytics] =
    useState<FrameUsageAnalyticsSummary>(initialFrameAnalytics);
  const [analyticsCategory, setAnalyticsCategory] = useState<"all" | FrameAnalyticsCategory>("all");
  const [refreshingAnalytics, setRefreshingAnalytics] = useState(false);

  const [assets, setAssets] = useState<AssetRecord[]>(initialAssets);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [assetNotice, setAssetNotice] = useState<string | null>(null);

  // Asset upload form state
  const [assetName, setAssetName] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("frame");
  const [assetCategory, setAssetCategory] = useState("edisi-spesial");
  const [assetIsPremium, setAssetIsPremium] = useState(true);
  const [assetIsActive, setAssetIsActive] = useState(true);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Users management state
  const [users, setUsers] = useState<ProfileRecord[]>(initialUsers);
  const [emailQuery, setEmailQuery] = useState("");
  const [usersLoading, setUsersLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userNotice, setUserNotice] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<ProfileRecord | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const didMountUsersSearchRef = useRef(false);

  useEffect(() => {
    if (!confirmDeleteUser) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !deletingUserId) {
        setConfirmDeleteUser(null);
        setDeleteModalError(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmDeleteUser, deletingUserId]);

  const refreshSummary = useCallback(async () => {
    setRefreshingAnalytics(true);
    try {
      const res = await fetch("/api/admin/summary", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        summary?: AdminMetricsSummary;
        frameAnalytics?: FrameUsageAnalyticsSummary;
      };
      if (json.summary) setSummary(json.summary);
      if (json.frameAnalytics) setFrameAnalytics(json.frameAnalytics);
    } catch {
      // Keep last known metrics on transient error.
    } finally {
      setRefreshingAnalytics(false);
    }
  }, []);

  const filteredFrameItems = useMemo(() => {
    if (analyticsCategory === "all") return frameAnalytics.items;
    return frameAnalytics.items.filter((item) => item.category === analyticsCategory);
  }, [frameAnalytics.items, analyticsCategory]);

  const maxFrameCount = useMemo(
    () => Math.max(1, ...filteredFrameItems.map((i) => i.count)),
    [filteredFrameItems],
  );

  const fetchAssets = useCallback(async () => {
    setAssetsLoading(true);
    setAssetError(null);
    try {
      const res = await fetch("/api/admin/assets", { cache: "no-store" });
      const json = (await res.json()) as { assets?: AssetRecord[]; error?: string };
      if (!res.ok || !json.assets) {
        throw new Error(json.error || "Gagal memuat katalog aset.");
      }
      setAssets(json.assets);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : "Gagal memuat katalog aset.");
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async (q: string) => {
    setUsersLoading(true);
    setUserError(null);
    try {
      const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q.trim())}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { users?: ProfileRecord[]; error?: string };
      if (!res.ok || !json.users) {
        throw new Error(json.error || "Gagal memuat daftar pengguna.");
      }
      setUsers(json.users);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Gagal memuat daftar pengguna.");
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!didMountUsersSearchRef.current) {
      didMountUsersSearchRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchUsers(emailQuery);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [emailQuery, fetchUsers]);

  const handleUploadAsset = async (e: FormEvent) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setAssetError("Pilih file gambar PNG, WebP, atau SVG sebelum mengunggah.");
      return;
    }

    setUploadingAsset(true);
    setAssetError(null);
    setAssetNotice(null);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", assetName.trim());
      form.append("type", assetType);
      form.append("category", assetCategory.trim() || "general");
      form.append("isPremium", String(assetIsPremium));
      form.append("isActive", String(assetIsActive));

      const res = await fetch("/api/admin/assets", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as { asset?: AssetRecord; error?: string };
      if (!res.ok || !json.asset) {
        throw new Error(json.error || "Gagal mengunggah aset baru.");
      }

      setAssets((prev) => [json.asset!, ...prev]);
      setAssetName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setAssetNotice(`Aset "${json.asset.name}" berhasil disimpan ke katalog public-assets.`);
      void refreshSummary();
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : "Gagal menyimpan aset.");
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleToggleAssetField = async (
    asset: AssetRecord,
    patch: { isPremium?: boolean; isActive?: boolean },
  ) => {
    setAssetError(null);
    try {
      const res = await fetch(`/api/admin/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { asset?: AssetRecord; error?: string };
      if (!res.ok || !json.asset) {
        throw new Error(json.error || "Gagal memperbarui status aset.");
      }
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? json.asset! : a)));
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : "Gagal memperbarui aset.");
    }
  };

  const handleDeleteAsset = async (asset: AssetRecord) => {
    setAssetError(null);
    try {
      const res = await fetch(`/api/admin/assets/${asset.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Gagal menghapus aset.");
      }
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      void refreshSummary();
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : "Gagal menghapus aset.");
    }
  };

  const handleChangeUserRole = async (targetUser: ProfileRecord, nextRole: UserRole) => {
    if (targetUser.role === nextRole) return;
    setUpdatingUserId(targetUser.id);
    setUserError(null);
    setUserNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${targetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const json = (await res.json()) as { user?: ProfileRecord; error?: string };
      if (!res.ok || !json.user) {
        throw new Error(json.error || "Gagal mengubah role pengguna.");
      }
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? json.user! : u)));
      void refreshSummary();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Gagal mengubah role pengguna.");
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleDeleteUser = async (targetUser: ProfileRecord) => {
    if (targetUser.id === currentAdminId) return;
    setDeletingUserId(targetUser.id);
    setDeleteModalError(null);
    setUserError(null);
    setUserNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${targetUser.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal menghapus akun pengguna.");
      }
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setConfirmDeleteUser(null);
      setUserNotice(`Akun "${targetUser.email}" beserta profilnya berhasil dihapus.`);
      void refreshSummary();
    } catch (err) {
      setDeleteModalError(err instanceof Error ? err.message : "Gagal menghapus akun pengguna.");
    } finally {
      setDeletingUserId(null);
    }
  };

  const metricItems = [
    { label: "Total User Terdaftar", value: summary.totalUsers },
    { label: "Pro Subscriber Aktif", value: summary.totalProSubscribers },
    { label: "LDR Draft Aktif", value: summary.totalActiveLdrDrafts },
    { label: "Total Aset Katalog", value: summary.totalAssets },
  ];

  return (
    <div className="min-h-screen bg-[#F8FBFF] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Admin Dashboard FotoKita
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Kelola katalog aset bucket public-assets dan hak akses langganan akun pengguna.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Pilih ruang kerja admin"
            className="inline-flex rounded-xl border border-slate-300 bg-white p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === "assets"}
              onClick={() => setSection("assets")}
              className={`min-h-11 rounded-lg px-4 text-sm font-bold transition ${
                section === "assets"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Manajemen Aset ({assets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "users"}
              onClick={() => setSection("users")}
              className={`min-h-11 rounded-lg px-4 text-sm font-bold transition ${
                section === "users"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Manajemen User ({summary.totalUsers})
            </button>
          </div>
        </div>

        {/* Live Database Metrics Summary */}
        <section
          aria-label="Ringkasan metrik database"
          className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {metricItems.map((m) => (
            <div
              key={m.label}
              className="rounded-2xl border border-slate-300 bg-white p-5"
            >
              <p className="text-xs font-bold text-slate-600">{m.label}</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">
                {m.value.toLocaleString("id-ID")}
              </p>
            </div>
          ))}
        </section>

        {/* Border & Frame Popularity Analytics */}
        <section
          aria-labelledby="border-analytics-heading"
          className="mt-6 rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 size={18} className="text-sky-700" aria-hidden="true" />
                <h2
                  id="border-analytics-heading"
                  className="text-lg font-extrabold text-slate-900"
                >
                  Analisis Popularitas Border & Frame
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Peringkat border, warna kertas, dan pola klub/hero yang paling sering diunduh pengguna di Solo Booth maupun LDR Studio.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void refreshSummary()}
              disabled={refreshingAnalytics}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw
                size={14}
                className={refreshingAnalytics ? "animate-spin" : ""}
                aria-hidden="true"
              />
              <span>{refreshingAnalytics ? "Memuat..." : "Segarkan Data"}</span>
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-600">Total Pemakaian Tercatat</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {frameAnalytics.totalUses.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-600">Border Terpopuler #1</p>
              <p className="mt-1 truncate text-lg font-extrabold text-slate-900">
                {frameAnalytics.topBorderLabel ?? "Belum ada data"}
              </p>
              {frameAnalytics.topBorderCount > 0 && (
                <p className="text-xs font-semibold text-sky-800">
                  {frameAnalytics.topBorderCount.toLocaleString("id-ID")} kali dipakai
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-600">Kategori Terfavorit</p>
              <p className="mt-1 truncate text-lg font-extrabold text-slate-900">
                {frameAnalytics.topCategoryLabel ?? "Belum ada data"}
              </p>
            </div>
          </div>

          <div
            className="mt-4 flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter kategori border"
          >
            {(
              [
                { id: "all", label: "Semua Kategori" },
                { id: "pattern", label: "Pola & Klub / Hero" },
                { id: "solid", label: "Warna Dasar" },
                { id: "gradient", label: "Gradasi Kertas" },
                { id: "custom", label: "Frame PNG / Katalog" },
              ] as const
            ).map((tabItem) => {
              const active = analyticsCategory === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAnalyticsCategory(tabItem.id)}
                  className={`min-h-11 rounded-xl border px-3.5 text-xs font-bold transition ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>

          {filteredFrameItems.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-bold text-slate-900">
                Belum ada riwayat unduhan border pada kategori ini.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Data otomatis tercatat setiap kali pengguna mengunduh strip PNG, GIF, atau WebM di Solo Booth maupun LDR Studio.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {filteredFrameItems.slice(0, 12).map((item, idx) => {
                const barWidthPct = Math.max(6, Math.round((item.count / maxFrameCount) * 100));
                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-xs font-extrabold text-white">
                          {idx + 1}
                        </span>
                        <span
                          className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300"
                          style={{ background: item.swatchCss }}
                          aria-hidden="true"
                        >
                          {item.logoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.logoUrl}
                              alt=""
                              className="h-5 w-5 object-contain"
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-slate-900">
                            {item.label}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600">
                            {item.categoryLabel} · Solo {item.soloCount} · LDR {item.ldrCount}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-extrabold text-slate-900">
                          {item.count.toLocaleString("id-ID")} unduhan
                        </span>
                        <span className="ml-2 rounded-md bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
                          {item.percentage}%
                        </span>
                      </div>
                    </div>

                    <div
                      className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-sky-700 transition-all"
                        style={{ width: `${barWidthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {section === "assets" ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            {/* Upload Asset Form */}
            <section
              aria-labelledby="upload-asset-heading"
              className="h-fit rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
            >
              <h2 id="upload-asset-heading" className="text-lg font-extrabold text-slate-900">
                Unggah Aset Baru
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                File disimpan di bucket public-assets (PNG, WebP, atau SVG maksimal 5MB).
              </p>

              <form onSubmit={handleUploadAsset} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="asset-name"
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    Nama Aset
                  </label>
                  <input
                    id="asset-name"
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="Contoh: Sakura Frame 4-Cut"
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="asset-type"
                      className="mb-1.5 block text-sm font-bold text-slate-800"
                    >
                      Tipe Aset
                    </label>
                    <select
                      id="asset-type"
                      value={assetType}
                      onChange={(e) => setAssetType(e.target.value as AssetType)}
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-sky-700"
                    >
                      <option value="frame">Frame Strip</option>
                      <option value="ldr_background">Background LDR</option>
                      <option value="sticker">Stiker</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="asset-category"
                      className="mb-1.5 block text-sm font-bold text-slate-800"
                    >
                      Kategori
                    </label>
                    <input
                      id="asset-category"
                      value={assetCategory}
                      onChange={(e) => setAssetCategory(e.target.value)}
                      placeholder="edisi-spesial"
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="asset-file"
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    File Gambar (PNG / WebP / SVG)
                  </label>
                  <input
                    ref={fileInputRef}
                    id="asset-file"
                    type="file"
                    required
                    accept="image/png,image/webp,image/svg+xml"
                    className="block w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
                  />
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <label
                    htmlFor="asset-premium"
                    className="flex items-center justify-between text-sm font-bold text-slate-800"
                  >
                    <span>Label Aset Pro (is_premium)</span>
                    <input
                      id="asset-premium"
                      type="checkbox"
                      checked={assetIsPremium}
                      onChange={(e) => setAssetIsPremium(e.target.checked)}
                      className="h-4 w-4 accent-sky-700"
                    />
                  </label>
                  <label
                    htmlFor="asset-active"
                    className="flex items-center justify-between text-sm font-bold text-slate-800"
                  >
                    <span>Tampilkan di Studio (is_active)</span>
                    <input
                      id="asset-active"
                      type="checkbox"
                      checked={assetIsActive}
                      onChange={(e) => setAssetIsActive(e.target.checked)}
                      className="h-4 w-4 accent-sky-700"
                    />
                  </label>
                </div>

                {assetError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
                  >
                    {assetError}
                  </div>
                )}

                {assetNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900"
                  >
                    {assetNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploadingAsset}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
                >
                  <Upload size={16} aria-hidden="true" />
                  <span>{uploadingAsset ? "Mengunggah..." : "Unggah Aset ke Katalog"}</span>
                </button>
              </form>
            </section>

            {/* Catalog List */}
            <section
              aria-labelledby="catalog-list-heading"
              className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="catalog-list-heading" className="text-lg font-extrabold text-slate-900">
                  Daftar Aset Katalog
                </h2>
                <button
                  type="button"
                  onClick={() => void fetchAssets()}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  Muat Ulang Daftar
                </button>
              </div>

              {assetsLoading ? (
                <p role="status" className="mt-6 text-sm font-semibold text-slate-700">
                  Memuat daftar aset dari server...
                </p>
              ) : assets.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <p className="text-sm font-bold text-slate-900">
                    Belum ada aset di katalog public-assets.
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Gunakan formulir Unggah Aset Baru di sebelah kiri untuk menambahkan frame,
                    background LDR, atau stiker pertama Anda.
                  </p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-200">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.file_url}
                          alt={`Preview ${asset.name}`}
                          width={56}
                          height={56}
                          className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-slate-100 object-contain p-1"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-slate-900">
                            {asset.name}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-600">
                            {ASSET_TYPE_LABELS[asset.type]} · Kategori: {asset.category}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                                asset.is_premium
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-200 text-slate-800"
                              }`}
                            >
                              {asset.is_premium ? "Pro" : "Gratis"}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                                asset.is_active
                                  ? "bg-emerald-100 text-emerald-900"
                                  : "bg-red-100 text-red-900"
                              }`}
                            >
                              {asset.is_active ? "Aktif" : "Nonaktif"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleAssetField(asset, {
                              isPremium: !asset.is_premium,
                            })
                          }
                          className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          Ubah ke {asset.is_premium ? "Gratis" : "Pro"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleAssetField(asset, {
                              isActive: !asset.is_active,
                            })
                          }
                          className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          {asset.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>

                        <button
                          type="button"
                          aria-label={`Hapus aset ${asset.name}`}
                          onClick={() => void handleDeleteAsset(asset)}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900 hover:bg-red-100"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* User Management Section */
          <section
            aria-labelledby="users-heading"
            className="mt-8 rounded-2xl border border-slate-300 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 id="users-heading" className="text-lg font-extrabold text-slate-900">
                  Daftar Pengguna & Hak Role
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Ubah role pengguna secara langsung untuk aktivasi langganan Pro manual atau
                  pengujian QA.
                </p>
              </div>

              <div className="w-full sm:w-80">
                <label
                  htmlFor="user-search-email"
                  className="mb-1 block text-xs font-bold text-slate-800"
                >
                  Cari Email Pengguna
                </label>
                <div className="relative">
                  <Search
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    id="user-search-email"
                    type="search"
                    value={emailQuery}
                    onChange={(e) => setEmailQuery(e.target.value)}
                    placeholder="Cari email pengguna..."
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 text-sm text-slate-900 focus:border-sky-700"
                  />
                </div>
              </div>
            </div>

            {userError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-900"
              >
                {userError}
              </div>
            )}

            {userNotice && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900"
              >
                {userNotice}
              </div>
            )}

            {usersLoading ? (
              <p role="status" className="mt-6 text-sm font-semibold text-slate-700">
                Mencari data pengguna...
              </p>
            ) : users.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <p className="text-sm font-bold text-slate-900">
                  {emailQuery.trim()
                    ? `Tidak ditemukan akun dengan email yang memuat "${emailQuery}".`
                    : "Belum ada pengguna terdaftar di tabel profiles."}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {emailQuery.trim()
                    ? "Kosongkan kolom pencarian untuk menampilkan seluruh akun."
                    : "Pengguna baru otomatis tercatat melalui database trigger saat mendaftar di halaman /login."}
                </p>
              </div>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-900">
                      <th scope="col" className="px-3.5 py-3 font-extrabold">
                        Email & Nama
                      </th>
                      <th scope="col" className="px-3.5 py-3 font-extrabold">
                        Role Saat Ini
                      </th>
                      <th scope="col" className="px-3.5 py-3 font-extrabold">
                        Status Langganan
                      </th>
                      <th scope="col" className="px-3.5 py-3 font-extrabold">
                        Ubah Role
                      </th>
                      <th scope="col" className="px-3.5 py-3 font-extrabold">
                        Hapus Akun
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {users.map((u) => {
                      const isSelf = u.id === currentAdminId;
                      const isBusy = updatingUserId === u.id || deletingUserId === u.id;
                      return (
                        <tr key={u.id}>
                          <td className="px-3.5 py-3.5">
                            <p className="font-bold text-slate-900">{u.email}</p>
                            <p className="text-xs text-slate-600">
                              {u.full_name || "Tanpa nama tampilan"}
                              {isSelf ? " (Akun Anda)" : ""}
                            </p>
                          </td>
                          <td className="px-3.5 py-3.5">
                            <span
                              className={`rounded-md px-2.5 py-1 text-xs font-extrabold ${
                                u.role === "admin"
                                  ? "bg-slate-900 text-white"
                                  : u.role === "pro"
                                    ? "bg-emerald-100 text-emerald-900"
                                    : "bg-slate-200 text-slate-800"
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-3.5 py-3.5 text-xs font-semibold text-slate-700">
                            <span
                              className={`mr-2 rounded-md px-2 py-0.5 font-extrabold ${
                                u.subscription_status === "active"
                                  ? "bg-emerald-100 text-emerald-900"
                                  : u.subscription_status === "expired"
                                    ? "bg-red-100 text-red-900"
                                    : "bg-slate-200 text-slate-800"
                              }`}
                            >
                              {u.subscription_status}
                            </span>
                            {u.subscription_expires_at && (
                              <span>
                                s/d{" "}
                                {new Date(u.subscription_expires_at).toLocaleDateString("id-ID")}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              {(["free", "pro", "admin"] as const).map((r) => {
                                const active = u.role === r;
                                return (
                                  <button
                                    key={r}
                                    type="button"
                                    disabled={active || isBusy}
                                    onClick={() => void handleChangeUserRole(u, r)}
                                    className={`min-h-11 rounded-xl px-3 text-xs font-bold transition ${
                                      active
                                        ? "bg-slate-900 text-white"
                                        : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                                    }`}
                                  >
                                    Set {r}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-3.5 py-3.5">
                            {isSelf ? (
                              <span className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-bold text-slate-600">
                                Akun Aktif
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-label={`Hapus akun ${u.email}`}
                                onClick={() => {
                                  setDeleteModalError(null);
                                  setConfirmDeleteUser(u);
                                }}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900 transition hover:bg-red-100 disabled:opacity-60"
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white py-6 text-center text-xs font-semibold text-slate-600">
        FotoKita Admin Workspace · Dilindungi verifikasi role server-side.
      </footer>

      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!deletingUserId) {
              setConfirmDeleteUser(null);
              setDeleteModalError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-user-dialog-title"
            aria-describedby="delete-user-dialog-desc"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-100 text-red-800">
                  <AlertTriangle size={20} aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="delete-user-dialog-title"
                    className="text-base font-extrabold text-slate-900"
                  >
                    Hapus Akun Pengguna?
                  </h3>
                  <p className="text-xs font-semibold text-slate-600">
                    Tindakan ini permanen dan tidak bisa dibatalkan.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Tutup dialog"
                disabled={Boolean(deletingUserId)}
                onClick={() => {
                  setConfirmDeleteUser(null);
                  setDeleteModalError(null);
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div
              id="delete-user-dialog-desc"
              className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800"
            >
              <p className="font-extrabold text-slate-900">{confirmDeleteUser.email}</p>
              <p className="mt-0.5 text-xs text-slate-600">
                {confirmDeleteUser.full_name || "Tanpa nama tampilan"} · Role:{" "}
                <span className="font-bold uppercase">{confirmDeleteUser.role}</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                Akun autentikasi, data profil, dan riwayat transaksinya akan dihapus dari database.
              </p>
            </div>

            {deleteModalError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
              >
                {deleteModalError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={() => {
                  setConfirmDeleteUser(null);
                  setDeleteModalError(null);
                }}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={() => void handleDeleteUser(confirmDeleteUser)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white transition hover:bg-red-800 active:bg-red-900 disabled:opacity-60"
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{deletingUserId ? "Menghapus..." : "Ya, Hapus Akun"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
