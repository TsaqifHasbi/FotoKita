"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  User,
  X,
} from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";
import { LDR_THEMES } from "@/lib/ldr/themes";
import { formatIdr, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import type { LdrAccountDraftItem, LdrLayoutId, LdrThemeId } from "@/types/ldr";
import type { UserTransactionView, ViewerEntitlements } from "@/types/saas";

type ProfileSectionTab = "profil" | "drafts" | "transaksi";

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

function getInitials(fullName: string | null, email: string): string {
  const src = (fullName || email || "F").trim();
  const parts = src.split(/[\s._@-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

/** Center-crops any browser-supported image (JPG/PNG/WebP) into a clean 256x256 PNG blob. */
async function cropAvatarToPngBlob(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = objectUrl;
    });
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak didukung di browser ini.");

    const minSide = Math.min(img.naturalWidth || size, img.naturalHeight || size);
    const sx = ((img.naturalWidth || size) - minSide) / 2;
    const sy = ((img.naturalHeight || size) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Gagal memproses foto profil."));
        },
        "image/png",
        0.92,
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const {
    viewer,
    loading: viewerLoading,
    refresh: refreshViewer,
    logout,
    setViewer,
  } = useViewer();

  const [activeTab, setActiveTab] = useState<ProfileSectionTab>("profil");

  // Overview data (LDR drafts + Pro transactions)
  const [drafts, setDrafts] = useState<LdrAccountDraftItem[]>([]);
  const [transactions, setTransactions] = useState<UserTransactionView[]>([]);
  const [fetching, setFetching] = useState(false);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Editable profile form state
  const [nameDraft, setNameDraft] = useState("");
  const [nameInitializedFor, setNameInitializedFor] = useState<string | null>(null);
  const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Modals
  const [deleteTarget, setDeleteTarget] = useState<LdrAccountDraftItem | null>(null);
  const [deletingDraft, setDeletingDraft] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const currentUserId = viewer.user?.id ?? null;

  if (viewer.user && nameInitializedFor !== viewer.user.id) {
    setNameInitializedFor(viewer.user.id);
    setNameDraft(viewer.user.fullName ?? "");
  }

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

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
    if (!deleteTarget && !deleteAccountOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        if (deleteTarget && !deletingDraft) setDeleteTarget(null);
        if (deleteAccountOpen && !deletingAccount) setDeleteAccountOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteTarget, deletingDraft, deleteAccountOpen, deletingAccount]);

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProfileFeedback(null);
    try {
      const pngBlob = await cropAvatarToPngBlob(file);
      if (pngBlob.size > 2 * 1024 * 1024) {
        setProfileFeedback({
          ok: false,
          text: "Ukuran foto profil setelah dipotong melebihi batas 2MB.",
        });
        return;
      }
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      const preview = URL.createObjectURL(pngBlob);
      setAvatarBlob(pngBlob);
      setAvatarPreviewUrl(preview);
      setRemoveAvatarFlag(false);
    } catch (err) {
      setProfileFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal memproses foto profil.",
      });
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!viewer.user) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      let res: Response;
      if (avatarBlob) {
        const form = new FormData();
        form.set("fullName", nameDraft.trim());
        form.set("avatar", avatarBlob, "avatar.png");
        res = await fetch("/api/account/profile", { method: "PATCH", body: form });
      } else {
        res = await fetch("/api/account/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: nameDraft.trim(),
            ...(removeAvatarFlag ? { removeAvatar: true } : {}),
          }),
        });
      }

      const json = (await res.json()) as { viewer?: ViewerEntitlements; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan perubahan profil.");
      }

      if (json.viewer) {
        setViewer(json.viewer);
        setNameDraft(json.viewer.user?.fullName ?? "");
      } else {
        await refreshViewer();
      }

      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      setAvatarBlob(null);
      setAvatarPreviewUrl(null);
      setRemoveAvatarFlag(false);
      setProfileFeedback({ ok: true, text: "Perubahan profil berhasil disimpan." });
    } catch (err) {
      setProfileFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan perubahan profil.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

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
    setDeletingDraft(true);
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
      setDeletingDraft(false);
    }
  };

  const handleConfirmDeleteOwnAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== "HAPUS") return;
    setDeletingAccount(true);
    setError(null);
    try {
      const res = await fetch("/api/account/profile", { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus akun.");
      }
      await refreshViewer();
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus akun.");
      setDeletingAccount(false);
    }
  };

  const tierBadge =
    viewer.tier === "admin"
      ? { label: "Administrator", cls: "bg-slate-900 text-white" }
      : viewer.tier === "pro"
        ? { label: "FotoKita Pro Aktif", cls: "bg-[#D1FAE5] text-[#065F46]" }
        : { label: "Paket Free", cls: "bg-slate-200 text-slate-900" };

  const displayedAvatarUrl = removeAvatarFlag
    ? null
    : avatarPreviewUrl || viewer.user?.avatarUrl || null;

  return (
    <div className="paper-surface min-h-screen flex flex-col">
      <SiteTopbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {viewerLoading ? (
          <div className="rounded-2xl border border-slate-300 bg-white p-8 text-sm font-semibold text-slate-700">
            Memuat profil akun...
          </div>
        ) : !viewer.user ? (
          <section className="mx-auto max-w-lg rounded-2xl border border-slate-300 bg-white p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Profil Saya
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Masuk ke akun FotoKita Anda untuk mengatur nama &amp; foto profil, membuka kembali
              riwayat Draft LDR, atau mengecek status paket FotoKita Pro.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/login?next=/profile"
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
          <div className="space-y-6">
            {/* Header kartu identitas pengguna */}
            <section
              aria-labelledby="profile-identity-heading"
              className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8"
            >
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-slate-100">
                    {displayedAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={displayedAvatarUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-lg font-extrabold text-slate-800">
                        {getInitials(viewer.user.fullName, viewer.user.email)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1
                        id="profile-identity-heading"
                        className="truncate text-2xl font-extrabold tracking-tight text-slate-900"
                      >
                        {viewer.user.fullName || "Pengguna FotoKita"}
                      </h1>
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-extrabold ${tierBadge.cls}`}
                      >
                        {tierBadge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-700">
                      {viewer.user.email}
                    </p>
                    {viewer.user.subscriptionExpiresAt && viewer.tier === "pro" && (
                      <p className="mt-1 text-xs font-bold text-[#065F46]">
                        Berlaku s/d{" "}
                        <span className="tabular-nums">
                          {formatDateTimeId(viewer.user.subscriptionExpiresAt)}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isOverviewLoading}
                    onClick={() => {
                      void refreshViewer();
                      if (currentUserId) void loadAccountOverview(currentUserId);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw
                      size={14}
                      aria-hidden="true"
                      className={isOverviewLoading ? "animate-spin" : ""}
                    />
                    <span>Segarkan</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      router.push("/");
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-4 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                  >
                    <LogOut size={14} aria-hidden="true" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              </div>

              {/* Tab navigasi dalam halaman profil */}
              <div
                role="tablist"
                aria-label="Bagian profil akun"
                className="mt-6 flex flex-wrap gap-1.5 border-t border-slate-200 pt-5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "profil"}
                  onClick={() => setActiveTab("profil")}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                    activeTab === "profil"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <User size={15} aria-hidden="true" />
                  <span>Edit Profil &amp; Keamanan</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "drafts"}
                  onClick={() => setActiveTab("drafts")}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                    activeTab === "drafts"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <span>Draft LDR Saya</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs font-extrabold tabular-nums ${
                      activeTab === "drafts"
                        ? "bg-slate-700 text-white"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {drafts.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "transaksi"}
                  onClick={() => setActiveTab("transaksi")}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                    activeTab === "transaksi"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <span>Paket &amp; Transaksi</span>
                  {transactions.length > 0 && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-xs font-extrabold tabular-nums ${
                        activeTab === "transaksi"
                          ? "bg-slate-700 text-white"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {transactions.length}
                    </span>
                  )}
                </button>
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

            {/* TAB 1: EDIT PROFIL & KEAMANAN */}
            {activeTab === "profil" && (
              <div className="grid gap-6 lg:grid-cols-3">
                <form
                  onSubmit={handleSaveProfile}
                  className="space-y-5 rounded-2xl border border-slate-300 bg-white p-6 lg:col-span-2"
                >
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">Informasi Profil</h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Nama tampilan ini dipakai saat mengisi kredit kolaborasi Draft LDR dan sapaan
                      akun.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-white">
                      {displayedAvatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={displayedAvatarUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-base font-extrabold text-slate-800">
                          {getInitials(nameDraft || viewer.user.fullName, viewer.user.email)}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-800">Foto Profil</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleAvatarChange(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
                        >
                          <Camera size={14} aria-hidden="true" />
                          <span>Pilih Foto</span>
                        </button>
                        {displayedAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
                              setAvatarBlob(null);
                              setAvatarPreviewUrl(null);
                              setRemoveAvatarFlag(true);
                            }}
                            className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            Hapus Foto
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        JPG, PNG, atau WebP (otomatis dipotong persegi 256 x 256 px, maks. 2MB).
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="profile-fullname"
                      className="mb-1.5 block text-sm font-bold text-slate-800"
                    >
                      Nama Tampilan
                    </label>
                    <input
                      id="profile-fullname"
                      type="text"
                      maxLength={60}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder="Masukkan nama panggilan Anda"
                      className="min-h-11 w-full rounded-xl border border-slate-600 bg-white px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-email-readonly"
                      className="mb-1.5 block text-sm font-bold text-slate-800"
                    >
                      Alamat Email Terdaftar
                    </label>
                    <input
                      id="profile-email-readonly"
                      type="email"
                      readOnly
                      value={viewer.user.email}
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-100 px-3.5 text-sm font-semibold text-slate-700"
                    />
                  </div>

                  {profileFeedback && (
                    <div
                      role={profileFeedback.ok ? "status" : "alert"}
                      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                        profileFeedback.ok
                          ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                          : "border-red-300 bg-red-50 text-red-900"
                      }`}
                    >
                      {profileFeedback.ok && (
                        <CheckCircle2
                          size={15}
                          aria-hidden="true"
                          className="shrink-0 text-emerald-800"
                        />
                      )}
                      <span>{profileFeedback.text}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
                    >
                      {savingProfile ? "Menyimpan..." : "Simpan Perubahan Profil"}
                    </button>
                  </div>
                </form>

                <div className="space-y-6">
                  <section className="rounded-2xl border border-slate-300 bg-white p-6">
                    <h2 className="text-base font-extrabold text-slate-900">Ringkasan Hak Akun</h2>
                    <dl className="mt-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <dt className="text-slate-600">Status Paket</dt>
                        <dd className="font-extrabold text-slate-900">{tierBadge.label}</dd>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <dt className="text-slate-600">Masa Simpan Draft LDR</dt>
                        <dd className="font-extrabold text-slate-900 tabular-nums">
                          {viewer.ldrExpiryHours / 24} hari ({viewer.ldrExpiryHours} jam)
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <dt className="text-slate-600">Watermark Unduhan</dt>
                        <dd className="font-extrabold text-slate-900">
                          {viewer.includeWatermark ? "Aktif" : "Tanpa Watermark"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-600">Live Moment (GIF/WebM)</dt>
                        <dd className="font-extrabold text-slate-900">
                          {viewer.canExportLiveMoment ? "Terbuka" : "Khusus Pro"}
                        </dd>
                      </div>
                    </dl>
                    {viewer.tier === "free" && (
                      <Link
                        href="/pricing"
                        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800"
                      >
                        Lihat Paket FotoKita Pro
                      </Link>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-300 bg-white p-6 space-y-3">
                    <h2 className="text-base font-extrabold text-slate-900">Keamanan &amp; Akun</h2>
                    <Link
                      href="/reset-password"
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                    >
                      <KeyRound size={14} aria-hidden="true" />
                      <span>Ubah Kata Sandi</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteConfirmText("");
                        setDeleteAccountOpen(true);
                      }}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-red-800 transition hover:bg-red-50"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Hapus Akun Permanen</span>
                    </button>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 2: DRAFT LDR SAYA */}
            {activeTab === "drafts" && (
              <section aria-labelledby="profile-drafts-heading" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      id="profile-drafts-heading"
                      className="text-xl font-extrabold tracking-tight text-slate-900"
                    >
                      Riwayat Draft LDR Saya
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-700">
                      Buka kembali editor kolaborasi, salin tautan undangan pasangan, atau hapus
                      draft lebih awal sebelum jadwal pembersihan otomatis.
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
                      Mulai potret bagian Anda terlebih dahulu, lalu kirimkan tautannya agar
                      pasangan atau sahabat bisa menyusul kapan saja.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-2xl border border-slate-300 bg-white">
                    {drafts.map((item) => {
                      const statusBadge = item.isExpired
                        ? { label: "Kedaluwarsa", cls: "bg-[#FEE2E2] text-[#991B1B]" }
                        : item.status === "completed"
                          ? { label: "Selesai Berdua", cls: "bg-[#D1FAE5] text-[#065F46]" }
                          : { label: "Menunggu Pasangan", cls: "bg-[#FEF3C7] text-[#78350F]" };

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
                                      <Check
                                        size={14}
                                        aria-hidden="true"
                                        className="text-emerald-700"
                                      />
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
            )}

            {/* TAB 3: PAKET & TRANSAKSI */}
            {activeTab === "transaksi" && (
              <section aria-labelledby="profile-tx-heading" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      id="profile-tx-heading"
                      className="text-xl font-extrabold tracking-tight text-slate-900"
                    >
                      Paket Langganan &amp; Riwayat Transaksi
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-700">
                      Status paket aktif serta catatan pembayaran FotoKita Pro pada akun Anda.
                    </p>
                  </div>
                  <Link
                    href="/pricing"
                    className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800"
                  >
                    {viewer.tier === "pro" ? "Perpanjang Paket Pro" : "Upgrade ke FotoKita Pro"}
                  </Link>
                </div>

                {isOverviewLoading ? (
                  <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm font-semibold text-slate-700">
                    Memuat riwayat transaksi...
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="rounded-2xl border border-slate-300 bg-white p-8">
                    <p className="text-base font-extrabold text-slate-900">
                      Belum ada riwayat transaksi Pro
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      Anda saat ini menggunakan{" "}
                      <strong className="text-slate-900">{tierBadge.label}</strong>. Jika ingin
                      menghilangkan watermark dan membuka ekspor GIF/WebM serta masa simpan LDR 7
                      hari, lihat pilihan paket di halaman{" "}
                      <Link href="/pricing" className="font-bold text-sky-800 underline">
                        Harga &amp; Pro
                      </Link>
                      .
                    </p>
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
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-300 bg-white py-5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 text-xs font-semibold text-slate-600 sm:px-6">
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

      {/* Modal konfirmasi hapus draft LDR */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => {
            if (!deletingDraft) setDeleteTarget(null);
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
                disabled={deletingDraft}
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
                disabled={deletingDraft}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-400 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingDraft}
                onClick={() => void handleConfirmDeleteDraft()}
                className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deletingDraft ? "Menghapus..." : "Ya, Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal konfirmasi hapus akun sendiri */}
      {deleteAccountOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => {
            if (!deletingAccount) setDeleteAccountOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-own-account-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="delete-own-account-title"
                className="text-lg font-extrabold text-slate-900"
              >
                Hapus Akun FotoKita Permanen?
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Tindakan ini tidak dapat dibatalkan. Profil akun, sisa masa aktif paket, serta seluruh
              Draft LDR yang pernah Anda buat akan langsung dihapus.
            </p>
            <div className="mt-4">
              <label
                htmlFor="confirm-delete-account-input"
                className="mb-1.5 block text-xs font-bold text-slate-800"
              >
                Ketik <span className="font-mono text-red-800">HAPUS</span> untuk konfirmasi
              </label>
              <input
                id="confirm-delete-account-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="HAPUS"
                className="min-h-11 w-full rounded-xl border border-slate-600 bg-white px-3.5 text-sm font-bold text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountOpen(false)}
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-400 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  deletingAccount || deleteConfirmText.trim().toUpperCase() !== "HAPUS"
                }
                onClick={() => void handleConfirmDeleteOwnAccount()}
                className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {deletingAccount ? "Menghapus Akun..." : "Hapus Akun Saya"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
