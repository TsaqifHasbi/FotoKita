"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ExternalLink, Eye, EyeOff, Loader2, MailCheck, X } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import { useViewer } from "@/hooks/useViewer";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";

interface SuccessPopupState {
  kind: "confirm_email" | "email_confirmed" | "authenticated";
  title: string;
  message: string;
  email: string;
}

const AUTH_BROADCAST_CHANNEL = "fotokita_auth_sync";
const CONFIRMED_STORAGE_KEY = "fotokita_email_confirmed";

const CONFIRM_EMAIL_STEPS = [
  "Buka email Anda sekarang (periksa Kotak Masuk, Spam, atau Promosi).",
  "Klik tautan verifikasi di dalam pesan tersebut, lalu tunggu sebentar sampai verifikasi selesai.",
  "Kembali ke halaman ini (atau gunakan tab baru yang terbuka): email dan kata sandi Anda otomatis terisi sehingga tinggal klik Masuk.",
];

function LoginFormContent() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next") || "/";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const oauthNotice = params.get("oauth_notice");
  const confirmedParam = params.get("confirmed");
  const confirmedEmailParam = params.get("email")?.trim() ?? "";

  const { viewer, allowDevMock, supabaseConfigured, refresh } = useViewer();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState(() => (confirmedParam === "1" ? confirmedEmailParam : ""));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [grantDevAdmin, setGrantDevAdmin] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [successPopup, setSuccessPopup] = useState<SuccessPopupState | null>(() =>
    confirmedParam === "1"
      ? {
          kind: "email_confirmed",
          title: "Email Berhasil Terverifikasi",
          message:
            "Akun Anda sudah aktif. Email Anda sudah terisi di form masuk di bawah, silakan klik Masuk untuk melanjutkan.",
          email: confirmedEmailParam,
        }
      : null,
  );

  // Keeps pending credentials strictly in React RAM (never written to localStorage) so
  // clicking the confirmation link in another tab seamlessly syncs & pre-fills both tabs.
  const pendingCredentialsRef = useRef<{ email: string; password: string } | null>(null);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const applyConfirmedVerification = useCallback(
    (verifiedEmail: string, verifiedPassword?: string) => {
      const cleanEmail = verifiedEmail.trim();
      setMode("login");
      if (cleanEmail) setEmail(cleanEmail);
      if (verifiedPassword) {
        setPassword(verifiedPassword);
        pendingCredentialsRef.current = null;
      }
      setError(null);
      setErrorCode(null);
      setSuccessPopup({
        kind: "email_confirmed",
        title: "Email Berhasil Terverifikasi",
        message: verifiedPassword
          ? "Akun Anda sudah aktif, dan email beserta kata sandi Anda sudah otomatis terisi di form. Tinggal klik Masuk."
          : "Akun Anda sudah aktif dan email Anda sudah terisi di form masuk.",
        email: cleanEmail,
      });
    },
    [],
  );

  // Cross-tab verification sync via BroadcastChannel + localStorage email ping
  useEffect(() => {
    if (typeof window === "undefined") return;
    const bc =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(AUTH_BROADCAST_CHANNEL)
        : null;

    const handleVerifiedOnWaitingTab = (confirmedEmail: string) => {
      const pending = pendingCredentialsRef.current;
      if (!pending) return;
      if (
        !confirmedEmail ||
        pending.email.toLowerCase() === confirmedEmail.toLowerCase()
      ) {
        applyConfirmedVerification(pending.email, pending.password);
        try {
          window.localStorage.removeItem(CONFIRMED_STORAGE_KEY);
        } catch {
          /* ignore */
        }
      }
    };

    if (bc) {
      bc.onmessage = (ev: MessageEvent<Record<string, unknown>>) => {
        const msg = ev.data;
        if (!msg || typeof msg.type !== "string") return;

        if (msg.type === "request_prefill" || msg.type === "email_confirmed") {
          const pending = pendingCredentialsRef.current;
          const reqEmail = typeof msg.email === "string" ? msg.email : "";
          if (
            pending &&
            (!reqEmail || pending.email.toLowerCase() === reqEmail.toLowerCase())
          ) {
            bc.postMessage({
              type: "prefill_credentials",
              email: pending.email,
              password: pending.password,
            });
            handleVerifiedOnWaitingTab(pending.email);
          }
          return;
        }

        if (msg.type === "prefill_credentials" && confirmedParam === "1") {
          const e = typeof msg.email === "string" ? msg.email : "";
          const p = typeof msg.password === "string" ? msg.password : "";
          if (e || p) {
            applyConfirmedVerification(e || confirmedEmailParam, p || undefined);
          }
        }
      };
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== CONFIRMED_STORAGE_KEY || !ev.newValue) return;
      try {
        const parsed = JSON.parse(ev.newValue) as { email?: string; ts?: number };
        if (parsed.ts && Date.now() - parsed.ts < 120_000) {
          handleVerifiedOnWaitingTab(parsed.email ?? "");
        }
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("storage", onStorage);

    if (confirmedParam === "1") {
      try {
        window.localStorage.setItem(
          CONFIRMED_STORAGE_KEY,
          JSON.stringify({ email: confirmedEmailParam, ts: Date.now() }),
        );
      } catch {
        /* ignore */
      }
      if (bc) {
        bc.postMessage({ type: "email_confirmed", email: confirmedEmailParam });
        bc.postMessage({ type: "request_prefill", email: confirmedEmailParam });
      }
      void refresh();
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      bc?.close();
    };
  }, [confirmedParam, confirmedEmailParam, applyConfirmedVerification, refresh]);

  useEffect(() => {
    if (!successPopup) return;
    if (successPopup.kind === "authenticated") {
      const timer = window.setTimeout(() => {
        router.push(safeNext);
        router.refresh();
      }, 1100);
      return () => window.clearTimeout(timer);
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setSuccessPopup(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [successPopup, router, safeNext]);

  useEffect(() => {
    if (!forgotOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !forgotSubmitting) setForgotOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forgotOpen, forgotSubmitting]);

  const handleForgotPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const target = forgotEmail.trim();
    if (!target) return;
    setForgotSubmitting(true);
    setForgotFeedback(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim email reset kata sandi.");
      }
      setForgotFeedback({
        ok: true,
        text:
          json.message ||
          "Tautan atur ulang kata sandi telah dikirim. Periksa kotak masuk atau folder Spam Anda.",
      });
    } catch (err) {
      setForgotFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal mengirim email reset kata sandi.",
      });
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setErrorCode(null);
    setResendFeedback(null);
    setSuccessPopup(null);

    const submittedMode = mode;
    const trimmedEmail = email.trim();

    try {
      const endpoint = submittedMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          fullName: fullName.trim(),
          grantDevAdmin: submittedMode === "register" ? grantDevAdmin : false,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        code?: string;
        needsEmailConfirm?: boolean;
      };
      if (!res.ok) {
        setErrorCode(json.code ?? null);
        throw new Error(json.error || "Autentikasi gagal diproses.");
      }

      if (json.needsEmailConfirm) {
        pendingCredentialsRef.current = { email: trimmedEmail, password };
        setSuccessPopup({
          kind: "confirm_email",
          title: "Buka Email untuk Konfirmasi",
          message:
            "Pendaftaran berhasil. Jangan lanjutkan dari halaman ini dulu, silakan buka kotak masuk email Anda untuk memverifikasi akun:",
          email: trimmedEmail,
        });
        return;
      }

      pendingCredentialsRef.current = null;
      await refresh();
      setSuccessPopup({
        kind: "authenticated",
        title: submittedMode === "register" ? "Akun Berhasil Dibuat" : "Berhasil Masuk",
        message:
          submittedMode === "register"
            ? "Akun Anda langsung aktif. Anda akan diarahkan ke FotoKita..."
            : "Selamat datang kembali di FotoKita. Mengalihkan halaman...",
        email: trimmedEmail,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses permintaan.");
    } finally {
      setSubmitting(false);
    }
  };

  const loginWithFormValues = async (targetEmail: string, targetPassword: string) => {
    setSubmitting(true);
    setError(null);
    setErrorCode(null);
    setResendFeedback(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail.trim(), password: targetPassword }),
      });
      const json = (await res.json()) as { error?: string; code?: string };
      if (!res.ok) {
        setErrorCode(json.code ?? null);
        setSuccessPopup(null);
        throw new Error(json.error || "Autentikasi gagal diproses.");
      }
      pendingCredentialsRef.current = null;
      await refresh();
      setSuccessPopup({
        kind: "authenticated",
        title: "Berhasil Masuk",
        message: "Selamat datang kembali di FotoKita. Mengalihkan halaman...",
        email: targetEmail.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses permintaan.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async (targetEmail: string, showInErrorContext = false) => {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) return;
    setResendingEmail(true);
    setResendFeedback(null);
    try {
      const res = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim ulang email konfirmasi.");
      }
      if (showInErrorContext) {
        setError(null);
        setErrorCode(null);
        setSuccessPopup({
          kind: "confirm_email",
          title: "Email Konfirmasi Dikirim Ulang",
          message:
            "Tautan verifikasi baru sudah dikirim ke email Anda. Ikuti langkah berikut sebelum masuk:",
          email: cleanEmail,
        });
      } else {
        setResendFeedback({
          ok: true,
          text: json.message || "Email konfirmasi baru telah dikirim ke kotak masuk Gmail Anda.",
        });
      }
    } catch (err) {
      setResendFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal mengirim ulang email konfirmasi.",
      });
    } finally {
      setResendingEmail(false);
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

          {oauthNotice === "confirm_failed" && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              Tautan konfirmasi email sudah kedaluwarsa atau telah dipakai. Masukkan email Anda di bawah untuk masuk atau kirim ulang verifikasi.
            </div>
          )}

          {oauthNotice === "recovery_failed" && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              Tautan reset kata sandi sudah kedaluwarsa atau tidak valid. Klik Lupa kata sandi di bawah untuk meminta tautan baru.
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
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-bold text-slate-800"
                >
                  Kata Sandi
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email.trim());
                      setForgotFeedback(null);
                      setForgotOpen(true);
                    }}
                    className="inline-flex min-h-11 items-center px-1 text-xs font-bold text-sky-800 underline hover:text-sky-900"
                  >
                    Lupa kata sandi?
                  </button>
                )}
              </div>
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
                className="space-y-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
              >
                <p>{error}</p>
                {errorCode === "email_not_confirmed" && email.trim() && (
                  <button
                    type="button"
                    disabled={resendingEmail}
                    onClick={() => void handleResendConfirmation(email, true)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-red-400 bg-white px-3 text-xs font-extrabold text-red-900 transition hover:bg-red-100 disabled:opacity-60"
                  >
                    {resendingEmail ? "Mengirim ulang..." : "Kirim Ulang Email Konfirmasi ke Gmail"}
                  </button>
                )}
              </div>
            )}

            {resendFeedback && !resendFeedback.ok && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-900"
              >
                {resendFeedback.text}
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

          <GoogleSignInButton
            fallbackHref={`/api/auth/oauth/google?next=${encodeURIComponent(safeNext)}`}
            onSuccess={async (googleEmail) => {
              setError(null);
              setErrorCode(null);
              await refresh();
              setSuccessPopup({
                kind: "authenticated",
                title: "Berhasil Masuk",
                message: "Selamat datang di FotoKita. Mengalihkan halaman...",
                email: googleEmail,
              });
            }}
            onError={(message) => {
              setErrorCode(null);
              setError(message);
            }}
          />

          <p className="mt-4 text-center text-xs text-slate-700">
            Ingin memotret sendiri tanpa akun?{" "}
            <Link href="/studio" className="inline-flex min-h-11 items-center font-bold text-sky-800 underline">
              Buka Solo Booth sebagai Guest
            </Link>
          </p>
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

      {successPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (successPopup.kind !== "authenticated") setSuccessPopup(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-success-dialog-title"
            aria-describedby="auth-success-dialog-desc"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
                  {successPopup.kind === "confirm_email" ? (
                    <MailCheck size={22} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={22} aria-hidden="true" />
                  )}
                </span>
                <div>
                  <h2
                    id="auth-success-dialog-title"
                    className="text-base font-extrabold text-slate-900"
                  >
                    {successPopup.title}
                  </h2>
                  {successPopup.email && (
                    <p className="mt-0.5 max-w-[260px] truncate text-xs font-semibold text-slate-600">
                      {successPopup.email}
                    </p>
                  )}
                </div>
              </div>

              {successPopup.kind === "email_confirmed" && (
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setSuccessPopup(null)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              id="auth-success-dialog-desc"
              className="mt-4 space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm leading-relaxed text-slate-800"
            >
              <p className="font-semibold">{successPopup.message}</p>
              {successPopup.kind === "confirm_email" && (
                <>
                  <ol className="list-decimal space-y-1.5 pl-5 text-xs font-medium text-slate-800">
                    {CONFIRM_EMAIL_STEPS.map((stepText) => (
                      <li key={stepText}>{stepText}</li>
                    ))}
                  </ol>
                  <div className="flex items-center gap-2 pt-1 text-xs font-bold text-sky-800">
                    <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
                    <span>Menunggu klik verifikasi dari email Anda...</span>
                  </div>
                </>
              )}
            </div>

            {successPopup.kind === "confirm_email" && resendFeedback && (
              <p
                role={resendFeedback.ok ? "status" : "alert"}
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-bold ${
                  resendFeedback.ok
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-red-300 bg-red-50 text-red-900"
                }`}
              >
                {resendFeedback.text}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2">
              {successPopup.kind === "confirm_email" ? (
                <>
                  <a
                    href="https://mail.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
                  >
                    <span>Buka Gmail Sekarang</span>
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                  {successPopup.email && (
                    <button
                      type="button"
                      disabled={resendingEmail}
                      onClick={() => void handleResendConfirmation(successPopup.email, false)}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
                    >
                      {resendingEmail ? "Mengirim ulang..." : "Belum masuk? Kirim Ulang Email Konfirmasi"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setSuccessPopup(null);
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    Ubah email / kembali ke form masuk
                  </button>
                </>
              ) : successPopup.kind === "email_confirmed" ? (
                <>
                  {viewer.user ? (
                    <button
                      type="button"
                      onClick={() => {
                        router.push(safeNext);
                        router.refresh();
                      }}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 active:bg-emerald-900"
                    >
                      Masuk &amp; Lanjutkan ke FotoKita
                    </button>
                  ) : email.trim() && password ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void loginWithFormValues(email, password)}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 active:bg-emerald-900 disabled:opacity-60"
                    >
                      {submitting ? "Sedang Masuk..." : "Masuk Sekarang (Email & Sandi Terisi)"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSuccessPopup(null);
                        setMode("login");
                      }}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 active:bg-emerald-900"
                    >
                      Isi Kata Sandi &amp; Masuk
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessPopup(null);
                      setMode("login");
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                  >
                    Tutup &amp; Lihat Form Masuk
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    router.push(safeNext);
                    router.refresh();
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800 active:bg-emerald-900"
                >
                  Lanjutkan Sekarang
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!forgotSubmitting) setForgotOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-password-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="forgot-password-dialog-title"
                  className="text-lg font-extrabold text-slate-900"
                >
                  Atur Ulang Kata Sandi
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  Masukkan alamat email akun FotoKita Anda. Kami akan mengirimkan tautan untuk
                  membuat kata sandi baru.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                disabled={forgotSubmitting}
                onClick={() => setForgotOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleForgotPasswordSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="forgot-email-input"
                  className="mb-1.5 block text-xs font-bold text-slate-800"
                >
                  Alamat Email
                </label>
                <input
                  id="forgot-email-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="min-h-11 w-full rounded-xl border border-slate-600 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>

              {forgotFeedback && (
                <div
                  role={forgotFeedback.ok ? "status" : "alert"}
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                    forgotFeedback.ok
                      ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                      : "border-red-300 bg-red-50 text-red-900"
                  }`}
                >
                  {forgotFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={forgotSubmitting}
                  onClick={() => setForgotOpen(false)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-400 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-60"
                >
                  {forgotSubmitting ? "Mengirim..." : "Kirim Tautan Reset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
