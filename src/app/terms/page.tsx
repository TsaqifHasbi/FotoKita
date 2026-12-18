import type { Metadata } from "next";
import Link from "next/link";
import SiteTopbar from "@/components/common/SiteTopbar";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan (Terms of Service) | FotoKita",
  description:
    "Ketentuan penggunaan layanan photobooth FotoKita, hak cipta foto pengguna, aturan kolaborasi Draft LDR, dan langganan FotoKita Pro.",
};

const UPDATED_DATE = "18 Desember 2026";

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#F8FBFF] text-slate-900">
      <SiteTopbar />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <article className="rounded-2xl border border-slate-300 bg-white p-6 shadow-[0_12px_32px_-20px_rgba(15,23,42,0.12)] sm:p-10">
          <div className="border-b border-slate-200 pb-6">
            <p className="text-xs font-extrabold tracking-wide text-sky-800 uppercase">
              Dokumen Resmi FotoKita · Terms of Service
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Syarat &amp; Ketentuan Layanan FotoKita
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Terakhir diperbarui: <time dateTime="2026-12-18">{UPDATED_DATE}</time> · Berlaku untuk{" "}
              <span className="font-semibold text-slate-800">
                https://foto-kita-photobooth.vercel.app
              </span>
            </p>
          </div>

          <div className="mt-6 space-y-7 text-sm leading-relaxed text-slate-700 sm:text-base">
            <section aria-labelledby="tos-acceptance">
              <h2 id="tos-acceptance" className="text-lg font-extrabold text-slate-900">
                1. Penerimaan Ketentuan
              </h2>
              <p className="mt-2">
                Dengan mengakses atau menggunakan situs web <strong>FotoKita</strong> (termasuk Solo
                Booth, Draft LDR, editor strip foto, dan paket FotoKita Pro), Anda menyetujui untuk
                terikat dengan Syarat &amp; Ketentuan ini serta{" "}
                <Link href="/privacy" className="font-bold text-sky-800 underline">
                  Kebijakan Privasi FotoKita
                </Link>
                .
              </p>
            </section>

            <section aria-labelledby="tos-service">
              <h2 id="tos-service" className="text-lg font-extrabold text-slate-900">
                2. Ruang Lingkup Layanan &amp; Akun
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong>Guest:</strong> Dapat langsung menggunakan Solo Booth tanpa mendaftar akun.
                  Hasil ekspor menyertakan watermark FotoKita.
                </li>
                <li>
                  <strong>Akun Free:</strong> Dapat mendaftar memakai Email atau Google untuk
                  membuat dan menggabungkan Async LDR Draft dengan masa simpan tautan 3 hari.
                </li>
                <li>
                  <strong>FotoKita Pro:</strong> Memberikan ekspor bersih tanpa watermark, tema LDR
                  eksklusif, background bokeh, unggah frame/latar kustom, masa simpan draft 7 hari,
                  serta ekspor animasi GIF dan WebM.
                </li>
              </ul>
            </section>

            <section aria-labelledby="tos-user-content">
              <h2 id="tos-user-content" className="text-lg font-extrabold text-slate-900">
                3. Kepemilikan Foto &amp; Aturan Penggunaan Wajar
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong>Hak Cipta Foto Milik Anda:</strong> Seluruh foto yang Anda ambil atau
                  unggah tetap menjadi hak milik penuh Anda dan pasangan kolaborasi Anda. FotoKita
                  tidak mengklaim kepemilikan atas foto pribadi Anda.
                </li>
                <li>
                  <strong>Larangan Penyalahgunaan:</strong> Pengguna dilarang mengunggah konten yang
                  melanggar hukum Indonesia, mengandung kekerasan, pornografi, pelecehan, pelanggaran
                  hak cipta pihak lain, maupun mencoba merusak/menyalahgunakan endpoint API dan
                  penyimpanan server.
                </li>
                <li>
                  <strong>Tanggung Jawab Tautan LDR:</strong> Anda bertanggung jawab menjaga
                  kerahasiaan tautan undangan Draft LDR dan PIN 4 digit ketika membagikannya ke
                  pasangan atau teman Anda.
                </li>
              </ul>
            </section>

            <section aria-labelledby="tos-ip">
              <h2 id="tos-ip" className="text-lg font-extrabold text-slate-900">
                4. Aset Bawaan &amp; Atribusi
              </h2>
              <p className="mt-2">
                Desain antarmuka, kode sumber aplikasi, serta preset latar/stiker bawaan disediakan
                untuk penggunaan pribadi non-komersial dalam menghasilkan cetakan digital foto Anda.
                Beberapa ikon bertema klub sepakbola dan karakter yang menggunakan ikon pihak ketiga
                menyertakan atribusi resmi sesuai lisensi masing-masing penyedia (seperti Icons8).
              </p>
            </section>

            <section aria-labelledby="tos-billing">
              <h2 id="tos-billing" className="text-lg font-extrabold text-slate-900">
                5. Ketentuan Paket Langganan Pro &amp; Pembayaran
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  Langganan FotoKita Pro tersedia dalam durasi Mingguan (7 hari) dan Bulanan (30
                  hari) dan tidak melakukan penagihan otomatis berulang tanpa persetujuan Anda.
                </li>
                <li>
                  Pastikan nominal transfer melalui QRIS atau rekening bank sesuai dengan total
                  tagihan agar admin atau gateway pembayaran dapat memverifikasi status Pro akun
                  Anda secara cepat.
                </li>
                <li>
                  Pembayaran yang telah diverifikasi dan mengaktifkan fitur Pro bersifat final,
                  kecuali terjadi kegagalan sistem yang dapat dibuktikan sehingga hak akses Pro tidak
                  diterima.
                </li>
              </ul>
            </section>

            <section aria-labelledby="tos-liability">
              <h2 id="tos-liability" className="text-lg font-extrabold text-slate-900">
                6. Ketersediaan Layanan &amp; Pembatasan Tanggung Jawab
              </h2>
              <p className="mt-2">
                Layanan FotoKita disediakan sebagaimana adanya (&quot;as is&quot;). Kami berupaya
                menjaga ketersediaan sistem sebaik mungkin, namun tidak bertanggung jawab atas
                kehilangan draft setelah masa retensi 3 atau 7 hari berakhir, gangguan perangkat
                kamera browser pengguna, maupun pemadaman penyedia infrastruktur pihak ketiga.
              </p>
            </section>

            <section aria-labelledby="tos-contact">
              <h2 id="tos-contact" className="text-lg font-extrabold text-slate-900">
                7. Perubahan Ketentuan &amp; Hubungi Kami
              </h2>
              <p className="mt-2">
                FotoKita dapat memperbarui dokumen ini sewaktu-waktu seiring pengembangan fitur.
                Untuk pertanyaan, laporan penyalahgunaan, atau bantuan transaksi Pro, silakan
                hubungi:{" "}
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
              href="/privacy"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100"
            >
              Baca Kebijakan Privasi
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
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-slate-900">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center font-bold text-slate-900">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
