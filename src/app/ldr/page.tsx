"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteTopbar from "@/components/common/SiteTopbar";

export default function LdrHubPage() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    const match = trimmed.match(/([A-Za-z0-9_-]{21})(?:\/|\?|$)/);
    const token = match ? match[1] : /^[A-Za-z0-9_-]{21}$/.test(trimmed) ? trimmed : null;
    if (!token) {
      setErr("Masukkan tautan /ldr/join/... atau kode token 21 karakter yang valid.");
      return;
    }
    setErr(null);
    router.push(`/ldr/join/${token}`);
  };

  return (
    <div className="paper-surface min-h-screen">
      <SiteTopbar />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Mode Async LDR Draft
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            Potret satu frame berdua dari kota maupun zona waktu berbeda tanpa panggilan video.
            Orang pertama membuat draft terlebih dahulu, lalu orang kedua menyesuaikan posisi
            bahunya memakai Ghost Pose Guide.
          </p>
          <p className="mt-2 text-sm text-slate-700">
            Pernah membuat draft sebelumnya?{" "}
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center font-bold text-sky-800 underline hover:text-sky-900"
            >
              Buka Profil &amp; Riwayat Draft LDR Saya
            </Link>
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <section
            aria-labelledby="ldr-create-heading"
            className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6"
          >
            <div>
              <span className="font-mono text-xs font-extrabold text-sky-800">
                Langkah 01 · Orang A
              </span>
              <h2
                id="ldr-create-heading"
                className="mt-2 text-xl font-extrabold text-slate-900"
              >
                Mulai Draft Baru
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Pilih format strip (4-Cut, 2x2, atau 3-Cut) serta tema latar ruangan. Potret bagian
                Anda dengan pemisah latar lokal di browser, lalu bagikan tautan dan QR code ke
                pasangan atau sahabat.
              </p>
            </div>

            <Link
              href="/ldr/create"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800 active:bg-slate-950"
            >
              Buat Draft LDR Baru
            </Link>
          </section>

          <form
            onSubmit={handleJoin}
            aria-labelledby="ldr-join-heading"
            className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6"
          >
            <div>
              <span className="font-mono text-xs font-extrabold text-slate-600">
                Langkah 02 · Orang B
              </span>
              <h2
                id="ldr-join-heading"
                className="mt-2 text-xl font-extrabold text-slate-900"
              >
                Lanjutkan Draft Pasangan
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Tempel tautan undangan atau token 21 karakter untuk membuka layar kamera dengan
                bayangan pose pasangan Anda.
              </p>

              <div className="mt-4">
                <label
                  htmlFor="ldr-token-input"
                  className="block text-xs font-bold text-slate-800"
                >
                  Tautan undangan atau kode token (21 karakter)
                </label>
                <input
                  id="ldr-token-input"
                  type="text"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    if (err) setErr(null);
                  }}
                  placeholder="Contoh: https://.../ldr/join/AbCdEfGhIjKlMnOpQrStU"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-600 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>

              {err && (
                <p
                  role="alert"
                  className="mt-2.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900"
                >
                  {err}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-sky-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
            >
              Buka Draft Pasangan
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
