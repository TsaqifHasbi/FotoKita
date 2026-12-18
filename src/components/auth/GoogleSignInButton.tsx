"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { Loader2 } from "lucide-react";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_button?: boolean;
    context?: "signin" | "signup" | "use";
    ux_mode?: "popup" | "redirect";
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdApi } };
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

interface GoogleSignInButtonProps {
  fallbackHref: string;
  onSuccess: (email: string) => void | Promise<void>;
  onError: (message: string) => void;
}

export default function GoogleSignInButton({ fallbackHref, onSuccess, onError }: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rawNonceRef = useRef("");
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const [scriptReady, setScriptReady] = useState(
    () => typeof window !== "undefined" && Boolean(window.google?.accounts?.id),
  );
  const [verifying, setVerifying] = useState(false);
  const [renderNonce, setRenderNonce] = useState(0);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [onSuccess, onError]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !scriptReady) return;
    const api = window.google?.accounts?.id;
    const container = containerRef.current;
    if (!api || !container) return;

    let cancelled = false;
    const rawNonce = randomNonce();
    rawNonceRef.current = rawNonce;

    void sha256Hex(rawNonce).then((hashedNonce) => {
      if (cancelled) return;
      api.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashedNonce,
        context: "signin",
        ux_mode: "popup",
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_button: true,
        callback: async (response) => {
          if (!response.credential) {
            onErrorRef.current("Login Google dibatalkan.");
            return;
          }
          setVerifying(true);
          try {
            const res = await fetch("/api/auth/google-id-token", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ credential: response.credential, nonce: rawNonceRef.current }),
            });
            const json = (await res.json()) as { error?: string; email?: string };
            if (!res.ok) throw new Error(json.error || "Gagal masuk dengan Google.");
            await onSuccessRef.current(json.email ?? "");
          } catch (err) {
            onErrorRef.current(err instanceof Error ? err.message : "Gagal masuk dengan Google.");
            // Nonce is single use, so re-arm the button for the next attempt.
            setRenderNonce((n) => n + 1);
          } finally {
            setVerifying(false);
          }
        },
      });
      container.innerHTML = "";
      const width = Math.min(400, Math.max(200, Math.floor(container.getBoundingClientRect().width)));
      api.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "pill",
        logo_alignment: "center",
        width,
        locale: "id",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [scriptReady, renderNonce]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <a
        href={fallbackHref}
        className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
      >
        Lanjutkan dengan Google
      </a>
    );
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
      />
      <div className="relative flex min-h-11 w-full items-center justify-center">
        <div ref={containerRef} className="flex w-full justify-center" aria-label="Lanjutkan dengan Google" />
        {!scriptReady && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full border border-slate-300 bg-white text-sm font-bold text-slate-700">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            Memuat Google...
          </div>
        )}
        {verifying && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-white/90 text-sm font-bold text-slate-800">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            Memverifikasi akun Google...
          </div>
        )}
      </div>
    </>
  );
}
