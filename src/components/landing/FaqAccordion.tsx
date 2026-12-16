"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Apakah FotoKita benar-benar gratis dan bebas iklan?",
    a: "Sesi Solo Booth, 8 filter kamera, dan fitur gestur FotoKitaBlur dapat langsung dipakai gratis tanpa iklan dan tanpa wajib login. Akun gratis sudah bisa membuat Draft LDR, sedangkan paket Pro membuka penghapusan watermark, aset eksklusif, masa simpan draft 7 hari, dan ekspor Live Moment.",
  },
  {
    q: "Apakah foto kamera saya dikirim ke server?",
    a: "Pada Solo Booth, seluruh pemrosesan kamera, filter warna, deteksi tangan MediaPipe, dan penyusunan file PNG berjalan 100 persen di browser perangkat Anda. Pada mode Async LDR Draft, hanya potongan gambar draft yang disimpan terenkripsi di bucket privat menggunakan Signed URL sementara hingga masa kedaluwarsa habis.",
  },
  {
    q: "Bagaimana cara kerja sensor tangan FotoKitaBlur dan rana tanpa sentuh?",
    a: "Aktifkan panel Gesture Magic di Studio. Saat Anda mengangkat gestur dua jari (Peace) di depan kamera, layar dapat langsung menerapkan Gaussian Blur (mode FotoKitaBlur) atau memulai hitung mundur otomatis setelah ditahan 1,5 detik. Anda juga bisa menyalakan gestur jempol untuk pindah slot dan kepalan tangan untuk membatalkan hitung mundur.",
  },
  {
    q: "Bagaimana pasangan saya di kota lain melanjutkan foto LDR?",
    a: "Buka halaman Buat Draft LDR, pilih tema latar, lalu potret bagian Anda terlebih dahulu. Sistem menghasilkan tautan 21 karakter, QR code, serta opsi kunci PIN 4 digit. Saat pasangan membuka tautan tersebut, potongan pose Anda tampil langsung di layar kameranya sebagai Ghost Pose Guide agar tinggi bahu dan arah gaya sejajar.",
  },
  {
    q: "Apa yang harus dilakukan jika kamera tidak terbaca di browser?",
    a: "Pastikan izin akses kamera pada bilah alamat browser sudah diizinkan dan situs diakses melalui protokol aman (HTTPS atau localhost). Jika perangkat tidak memiliki webcam, Anda tetap dapat mengunggah foto dari galeri untuk setiap slot.",
  },
  {
    q: "Berapa resolusi gambar PNG yang diunduh?",
    a: "Setiap layout dirender pada skala 2x DPR agar tajam saat dicetak maupun diunggah, misalnya 1200 x 3600 piksel untuk 4-Cut Classic dan 2000 x 2700 piksel untuk 2x2 Grid.",
  },
];

export default function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="grid gap-8 lg:grid-cols-[330px_1fr] lg:gap-14">
        <div>
          <h2
            id="faq-heading"
            className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
          >
            Pertanyaan seputar kamera, privasi, dan mode LDR
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
            Rincian teknis mengenai pemrosesan kamera lokal, masa aktif tautan draft pasangan,
            serta perbedaan fitur akun gratis dan pelanggan Pro.
          </p>
          <div className="mt-5">
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              Bandingkan Paket Free &amp; Pro
            </Link>
          </div>
        </div>

        <div className="divide-y divide-slate-300 border-y border-slate-300">
          {FAQS.map((item, i) => {
            const isOpen = openIndex === i;
            const panelId = `faq-panel-${i}`;
            const buttonId = `faq-btn-${i}`;
            return (
              <div key={item.q}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    className="flex min-h-12 w-full items-center justify-between gap-4 py-4 text-left text-base font-extrabold text-slate-900 transition hover:text-sky-800"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={19}
                      aria-hidden="true"
                      className={`shrink-0 text-slate-700 transition-transform duration-150 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="pb-5 pr-6 text-sm leading-relaxed text-slate-700"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
