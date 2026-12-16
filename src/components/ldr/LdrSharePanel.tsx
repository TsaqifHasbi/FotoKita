"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  Share2,
  Unlock,
} from "lucide-react";
import { getSavedPinGrant, savePinGrant } from "@/lib/ldr/clientHelpers";

interface LdrSharePanelProps {
  shareToken: string;
  expiresAt: string;
  initialHasPin: boolean;
}

export default function LdrSharePanel({
  shareToken,
  expiresAt,
  initialHasPin,
}: LdrSharePanelProps) {
  const [copied, setCopied] = useState(false);
  const [hasPin, setHasPin] = useState(initialHasPin);
  const [pinInput, setPinInput] = useState("");
  const [pinSaving, setPinSaving] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const shareUrl = `${origin}/ldr/join/${shareToken}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const downloadQrPng = () => {
    const qrCanvas = qrWrapRef.current?.querySelector("canvas");
    if (!qrCanvas) return;

    // Export a styled high-res QR card image
    const pad = 48;
    const W = qrCanvas.width + pad * 2;
    const H = qrCanvas.height + pad * 2 + 56;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(qrCanvas, pad, pad);
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FotoKita LDR • Scan untuk Foto Bareng", W / 2, qrCanvas.height + pad + 34);

    const url = out.toDataURL("image/png");
    out.width = 0;
    out.height = 0;
    const a = document.createElement("a");
    a.href = url;
    a.download = `fotokita-ldr-qr-${shareToken.slice(0, 6)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const updatePin = async (nextPin: string | null) => {
    if (nextPin !== null && !/^\d{4}$/.test(nextPin)) {
      setPinFeedback("PIN harus tepat 4 digit angka (0-9).");
      return;
    }
    setPinSaving(true);
    setPinFeedback(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const grant = getSavedPinGrant(shareToken);
      if (grant) headers["x-ldr-pin-grant"] = grant;

      const res = await fetch(`/api/ldr/drafts/${shareToken}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ action: "set_pin", pin: nextPin }),
      });
      const json = (await res.json()) as {
        hasPin?: boolean;
        pinGrant?: string | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan PIN.");
      }
      setHasPin(Boolean(json.hasPin));
      savePinGrant(shareToken, json.pinGrant ?? null);
      setPinInput("");
      setPinFeedback(
        json.hasPin
          ? "PIN 4 digit berhasil diaktifkan untuk link ini."
          : "Kunci PIN dinonaktifkan.",
      );
    } catch (err) {
      setPinFeedback(err instanceof Error ? err.message : "Gagal memperbarui PIN.");
    } finally {
      setPinSaving(false);
    }
  };

  const expDate = new Date(expiresAt);
  const expFormatted = expDate.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const daysRemaining = Math.max(
    1,
    Math.round((expDate.getTime() - Date.now()) / (86400 * 1000)),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="studio-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
            <Share2 size={14} aria-hidden="true" /> Draft Orang A tersimpan
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 tabular-nums">
            <Clock size={13} aria-hidden="true" className="text-sky-800" /> Berlaku s/d {expFormatted} ({daysRemaining} hari)
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Kirim tautan ini ke pasangan atau sahabat LDR Anda
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          Saat mereka membuka tautan ini, potongan pose Anda otomatis muncul sebagai{" "}
          <strong className="text-sky-800">Ghost Pose Guide</strong> di kamera mereka agar kalian
          menyatu dalam satu bingkai tanpa panggilan video.
        </p>

        <div className="mt-6 grid gap-6 md:grid-cols-[1fr_230px]">
          <div className="space-y-5">
            <div>
              <label htmlFor="ldr-share-url" className="mb-1.5 block text-xs font-extrabold text-slate-800">
                Tautan kolaborasi LDR
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="ldr-share-url"
                  readOnly
                  value={shareUrl}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-500 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900"
                />
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
                >
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? "Tersalin" : "Salin tautan"}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  {hasPin ? (
                    <Lock size={15} aria-hidden="true" className="text-amber-800" />
                  ) : (
                    <Unlock size={15} aria-hidden="true" className="text-slate-700" />
                  )}
                  Kunci PIN 4 digit (opsional)
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    hasPin
                      ? "bg-amber-100 text-amber-900"
                      : "bg-slate-200 text-slate-900"
                  }`}
                >
                  {hasPin ? "Terkunci PIN" : "Tanpa PIN"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="relative flex-1">
                  <KeyRound
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder={hasPin ? "Ganti PIN 4 angka..." : "Atur PIN 4 angka..."}
                    aria-label="PIN 4 digit"
                    className="min-h-11 w-full rounded-xl border border-slate-500 bg-white pl-9 pr-3 text-sm font-bold tracking-widest text-slate-900 placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="button"
                  disabled={pinSaving || pinInput.length !== 4}
                  onClick={() => updatePin(pinInput)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 active:bg-slate-950 disabled:opacity-50"
                >
                  {pinSaving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                  {hasPin ? "Perbarui PIN" : "Simpan PIN"}
                </button>
                {hasPin && (
                  <button
                    type="button"
                    disabled={pinSaving}
                    onClick={() => updatePin(null)}
                    className="min-h-11 rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
                  >
                    Hapus PIN
                  </button>
                )}
              </div>
              {pinFeedback && (
                <p role="status" className="mt-2 rounded-md bg-sky-100 px-2.5 py-1.5 text-xs font-bold text-sky-900">{pinFeedback}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={`/ldr/join/${shareToken}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
              >
                <ExternalLink size={15} aria-hidden="true" /> Buka halaman partner
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
              >
                Kembali ke beranda
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-300 bg-white p-4 text-slate-900">
            <div ref={qrWrapRef} className="rounded-xl bg-white p-1">
              <QRCodeCanvas
                value={shareUrl}
                size={180}
                level="M"
                marginSize={1}
                bgColor="#ffffff"
                fgColor="#0f172a"
              />
            </div>
            <p className="mt-2 text-center text-xs font-bold text-slate-700">
              Pindai QR di ponsel pasangan
            </p>
            <button
              type="button"
              onClick={downloadQrPng}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 active:bg-slate-950"
            >
              <Download size={14} aria-hidden="true" /> Unduh QR PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
