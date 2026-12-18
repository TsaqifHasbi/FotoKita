import type { Metadata } from "next";
import Link from "next/link";
import SiteTopbar from "@/components/common/SiteTopbar";

export const metadata: Metadata = {
  title: "Kebijakan Privasi (Privacy Policy) | FotoKita",
  description:
    "Penjelasan cara FotoKita memproses kamera secara lokal di browser, menyimpan Draft LDR privat dengan kedaluwarsa otomatis, dan melindungi data akun pengguna.",
};

const UPDATED_DATE = "18 Desember 2026";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F8FBFF] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <article className="rounded-2xl border border-slate-300 bg-white p-6 shadow-[0_12px_32px_-20px_rgba(15,23,42,0.12)] sm:p-10">
          <div className="border-b border-slate-200 pb-6">
            <p className="text-xs font-extrabold tracking-wide text-sky-800 uppercase">
              Dokumen Resmi FotoKita · Privacy Policy
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Kebijakan Privasi FotoKita
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Terakhir diperbarui: <time dateTime="2026-12-18">{UPDATED_DATE}</time> · Berlaku untuk{" "}
              <span className="font-semibold text-slate-800">
                https://foto-kita-photobooth.vercel.app
              </span>
            </p>
          </div>

          <div className="mt-6 space-y-7 text-sm leading-relaxed text-slate-700 sm:text-base">
            <section aria-labelledby="pp-intro">
              <h2 id="pp-intro" className="text-lg font-extrabold text-slate-900">
                1. Ringkasan Komitmen Privasi
              </h2>
              <p className="mt-2">
                FotoKita adalah layanan photobooth web untuk sesi solo dan kolaborasi pasangan jarak
                jauh (Async LDR). Kami merancang aplikasi ini tanpa iklan pihak ketiga dan menjaga
                agar pemrosesan kamera berjalan langsung di perangkat Anda.
              </p>
            </section>

            <section aria-labelledby="pp-camera">
              <h2 id="pp-camera" className="text-lg font-extrabold text-slate-900">
                2. Akses Kamera &amp; Pemrosesan AI di Browser
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong>Solo Booth:</strong> Aliran video kamera (WebRTC), filter warna, efek
                  reaksi gestur tangan (MediaPipe HandLandmarker), dan penggabungan foto berjalan{" "}
                  <strong>100% secara lokal di browser Anda</strong>. Foto Solo Booth tidak diunggah
                  ke server kami.
                </li>
                <li>
                  <strong>LDR Studio (Penghapusan Latar Belakang):</strong> Segmentasi orang dari
                  latar belakang (MediaPipe ImageSegmenter) juga dijalankan langsung di perangkat
                  Anda sebelum potongan gambar siap dikirim.
                </li>
              </ul>
            </section>

            <section aria-labelledby="pp-account">
              <h2 id="pp-account" className="text-lg font-extrabold text-slate-900">
                3. Data Akun &amp; Masuk dengan Google (Google User Data)
              </h2>
              <p className="mt-2">
                Anda dapat memakai Solo Booth sebagai Guest tanpa akun. Bila Anda mendaftar atau
                masuk menggunakan Email atau tombol <strong>Lanjutkan dengan Google</strong> melalui
                Supabase Auth, kami hanya mengakses dan menyimpan informasi profil dasar:
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Alamat email untuk identifikasi akun, verifikasi, dan korespondensi layanan.</li>
                <li>Nama tampilan dan URL foto profil (jika tersedia dari penyedia Google).</li>
                <li>Status paket akun (Free, Pro, atau Admin) serta masa aktif langganan.</li>
              </ul>
              <p className="mt-2">
                Data akun Google Anda <strong>tidak pernah dijual, disewakan, atau dibagikan</strong>{" "}
                ke pihak pengiklan dan hanya digunakan untuk menjalankan autentikasi serta fitur
                FotoKita.
              </p>
            </section>

            <section aria-labelledby="pp-ldr">
              <h2 id="pp-ldr" className="text-lg font-extrabold text-slate-900">
                4. Penyimpanan Draft LDR &amp; Penghapusan Otomatis
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  Saat Anda membuat atau bergabung ke <strong>Draft LDR</strong>, potongan gambar
                  PNG/WebP dan latar kustom yang Anda unggah disimpan di bucket penyimpanan privat
                  (bukan folder publik) dan hanya dapat diakses lewat Signed URL sementara melalui
                  token tautan acak (21 karakter).
                </li>
                <li>
                  Pembuat draft dapat mengaktifkan kunci <strong>PIN 4 digit</strong> tambahan untuk
                  membatasi akses tautan pasangan.
                </li>
                <li>
                  <strong>Retensi Otomatis:</strong> Draft LDR beserta file gambar di dalamnya
                  memiliki masa berlaku <strong>72 jam (3 hari)</strong> untuk akun Free atau{" "}
                  <strong>168 jam (7 hari)</strong> untuk pelanggan FotoKita Pro, dan dihapus
                  secara otomatis oleh tugas pembersihan harian setelah melewati batas waktu
                  kedaluwarsa.
                </li>
              </ul>
            </section>

            <section aria-labelledby="pp-payment">
              <h2 id="pp-payment" className="text-lg font-extrabold text-slate-900">
                5. Transaksi Langganan &amp; Telemetri Operasional
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  Untuk peningkatan paket ke FotoKita Pro, kami menyimpan kode referensi transaksi,
                  nominal paket, metode pembayaran yang dipilih, nama pengirim (bila diisi opsional),
                  dan status verifikasi transaksi.
                </li>
                <li>
                  Kami juga mencatat statistik agregat pemakaian jenis frame/border (tanpa konten
                  foto pengguna) guna meningkatkan katalog desain.
                </li>
                <li>
                  Cookie sesi autentikasi hanya dipakai untuk menjaga status login Anda tetap aktif
                  dan aman di browser.
                </li>
              </ul>
            </section>

            <section aria-labelledby="pp-rights">
              <h2 id="pp-rights" className="text-lg font-extrabold text-slate-900">
                6. Hak Pengguna &amp; Penghapusan Akun
              </h2>
              <p className="mt-2">
                Anda berhak meminta pembaruan informasi profil atau penghapusan permanen akun beserta
                data profil terkait. Permintaan penghapusan akun dapat diajukan ke administrator
                FotoKita melalui kontak di bawah.
              </p>
            </section>

            <section aria-labelledby="pp-contact">
              <h2 id="pp-contact" className="text-lg font-extrabold text-slate-900">
                7. Kontak Pengelola Layanan
              </h2>
              <p className="mt-2">
                Jika Anda memiliki pertanyaan mengenai Kebijakan Privasi ini atau pengelolaan data
                akun Google Anda, silakan hubungi pengelola FotoKita melalui email:{" "}
                <a
                  href="mailto:tsaqifhasbi1717@gmail.com"
                  className="font-bold text-sky-800 underline hover:text-sky-900"
                >
                  tsaqifhasbi1717@gmail.com
                </a>
                .
              </p>
            </section>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
            >
              Baca Syarat &amp; Ketentuan
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </article>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 text-xs font-semibold text-slate-600 sm:px-6">
          <span>FotoKita Photobooth Studio</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="inline-flex min-h-11 items-center font-bold text-slate-900">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-slate-900">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
