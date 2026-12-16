"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";

function LoginFormContent() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next") || "/";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const oauthNotice = params.get("oauth_notice");

  const { allowDevMock, supabaseConfigured, refresh } = useViewer();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [grantDevAdmin, setGrantDevAdmin] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setInfo(null);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          grantDevAdmin: mode === "register" ? grantDevAdmin : false,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        needsEmailConfirm?: boolean;
      };
      if (!res.ok) {
        throw new Error(json.error || "Autentikasi gagal diproses.");
      }

      if (json.needsEmailConfirm) {
        setInfo(
          "Pendaftaran berhasil. Periksa kotak masuk email Anda untuk tautan konfirmasi sebelum masuk.",
        );
        setMode("login");
        return;
      }

      await refresh();
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses permintaan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl border border-slate-300 bg-white p-6 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.14)] sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {mode === "login" ? "Masuk ke FotoKita" : "Buat Akun FotoKita"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-700">
            {mode === "login"
              ? "Masuk untuk membuat Draft LDR, mengelola langganan Pro, atau membuka kembali hasil kolaborasi."
              : "Akun gratis memberi akses penuh ke pembuatan dan penggabungan Draft LDR dengan masa aktif 3 hari."}
          </p>

          <div
            role="tablist"
            aria-label="Pilih mode autentikasi"
            className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`min-h-11 rounded-lg text-sm font-bold transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`min-h-11 rounded-lg text-sm font-bold transition ${
                mode === "register"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Daftar Baru
            </button>
          </div>

          {oauthNotice === "local_dev" && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
            >
              Login Google membutuhkan variabel NEXT_PUBLIC_SUPABASE_URL dan
              NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local. Gunakan form email di bawah untuk
              pengujian lokal.
            </div>
          )}

          {oauthNotice === "failed" && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              Sesi login Google gagal diverifikasi. Silakan coba kembali atau masuk memakai email.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="mb-1.5 block text-sm font-bold text-slate-800"
                >
                  Nama Tampilan
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama panggilan Anda"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-bold text-slate-800"
              >
                Alamat Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-sm font-bold text-slate-800"
              >
                Kata Sandi
              </label>
              <div className="relative flex items-center">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white pl-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                  className="absolute right-0 grid h-11 w-11 place-items-center rounded-r-xl text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200"
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === "register" && allowDevMock && !supabaseConfigured && (
              <label
                htmlFor="dev-admin-flag"
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-700"
              >
                <input
                  id="dev-admin-flag"
                  type="checkbox"
                  checked={grantDevAdmin}
                  onChange={(e) => setGrantDevAdmin(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sky-700"
                />
                <span>
                  Berikan role Admin pada akun ini (opsi khusus testing mode development lokal).
                </span>
              </label>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
              >
                {error}
              </div>
            )}

            {info && (
              <div
                role="status"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900"
              >
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-60"
            >
              {submitting
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk dengan Email"
                  : "Buat Akun Gratis"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-semibold text-slate-600">atau</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <a
            href={`/api/auth/oauth/google?next=${encodeURIComponent(safeNext)}`}
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
          >
            Lanjutkan dengan Google
          </a>

          <p className="mt-4 text-center text-xs text-slate-700">
            Ingin memotret sendiri tanpa akun?{" "}
            <Link href="/studio" className="inline-flex min-h-11 items-center font-bold text-sky-800 underline">
              Buka Solo Booth sebagai Guest
            </Link>
          </p>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs font-semibold text-slate-600">
        FotoKita Photobooth Studio
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F7F9]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
