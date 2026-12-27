"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { viewer, loading, refresh } = useViewer();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Kata sandi baru minimal terdiri dari 6 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak sama dengan kata sandi baru.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memperbarui kata sandi.");
      }
      await refresh();
      setDone(true);
      window.setTimeout(() => {
        router.push("/profile");
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui kata sandi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="paper-surface min-h-screen flex flex-col">
      <SiteTopbar />

      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
        <div className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Atur Kata Sandi Baru
          </h1>
          <p className="mt-1.5 text-sm text-slate-700">
            Masukkan kata sandi baru minimal 6 karakter untuk akun FotoKita Anda.
          </p>

          {loading ? (
            <p className="mt-6 text-sm font-semibold text-slate-600">
              Memeriksa sesi pemulihan akun...
            </p>
          ) : !viewer.user ? (
            <div className="mt-6 space-y-4">
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-semibold leading-relaxed text-amber-950"
              >
                Sesi pemulihan belum aktif atau tautan email sudah kedaluwarsa. Silakan minta tautan
                reset baru dari halaman Masuk.
              </div>
              <Link
                href="/login"
                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800"
              >
                Kembali ke Halaman Masuk
              </Link>
            </div>
          ) : done ? (
            <div
              role="status"
              className="mt-6 space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950"
            >
              <div className="flex items-center gap-2 font-extrabold">
                <CheckCircle2 size={18} aria-hidden="true" className="text-emerald-800" />
                <span>Kata Sandi Berhasil Diperbarui</span>
              </div>
              <p className="text-xs font-semibold text-emerald-900">
                Kata sandi untuk {viewer.user.email} sudah tersimpan. Mengalihkan ke halaman profil...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                Akun: <strong className="text-slate-900">{viewer.user.email}</strong>
              </div>

              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-sm font-bold text-slate-800"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative flex items-center">
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="min-h-11 w-full rounded-xl border border-slate-600 bg-white pl-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword}
                    className="absolute right-0 grid h-11 w-11 place-items-center rounded-r-xl text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {showPassword ? (
                      <EyeOff size={18} aria-hidden="true" />
                    ) : (
                      <Eye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="mb-1.5 block text-sm font-bold text-slate-800"
                >
                  Ulangi Kata Sandi Baru
                </label>
                <input
                  id="confirm-new-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  className="min-h-11 w-full rounded-xl border border-slate-600 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
              >
                {submitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs font-semibold text-slate-600">
        <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4">
          <span>FotoKita Photobooth Studio</span>
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900">
            Syarat &amp; Ketentuan
          </Link>
        </div>
      </footer>
    </div>
  );
}
