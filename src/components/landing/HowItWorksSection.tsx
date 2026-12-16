import Link from "next/link";

const STEPS = [
  {
    num: "01",
    title: "Pilih rasio kertas strip dan sumber foto",
    desc: "Tentukan format 4-Cut Classic, 2x2 Grid, 3-Cut, atau Polaroid. Gunakan webcam langsung di browser atau unggah foto dari galeri perangkat.",
    spec: "WebRTC / Unggah galeri",
  },
  {
    num: "02",
    title: "Atur warna live dan sensor gestur tangan",
    desc: "Terapkan salah satu dari 8 preset warna beserta pengatur kecerahan dan kontras. Aktifkan deteksi gestur dua jari (Peace) untuk efek FotoKitaBlur atau hitung mundur tanpa sentuh.",
    spec: "8 filter + MediaPipe lokal",
  },
  {
    num: "03",
    title: "Susun bingkai atau kirim link Draft LDR",
    desc: "Sesuaikan warna kertas, unggah frame PNG sendiri, dan tempel stiker SVG. Untuk mode LDR, kirim link 21 karakter atau QR agar pasangan memotret bagiannya memakai Ghost Pose Guide.",
    spec: "Editor kanvas & link privat",
  },
  {
    num: "04",
    title: "Unduh cetakan PNG skala 2x",
    desc: "Hasil ekspor dirender identik dengan pratinjau tanpa distorsi wajah. Pelanggan Pro juga dapat mengunduh rekaman gerak pendek Live Moment (GIF/WebM).",
    spec: "PNG 2x DPR (hingga 3600 px)",
  },
];

export default function HowItWorksSection() {
  return (
    <section
      id="cara-kerja"
      aria-labelledby="how-heading"
      className="scroll-mt-20 border-y border-slate-300 bg-white"
    >
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[310px_1fr] lg:gap-14">
        <div>
          <h2
            id="how-heading"
            className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
          >
            Empat langkah dari buka kamera sampai siap cetak
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
            Alur yang sama berlaku untuk sesi foto sendiri maupun mode pasangan beda kota.
            Tidak perlu memasang aplikasi tambahan dan tidak ada iklan yang menutupi layar kamera.
          </p>
          <div className="mt-5">
            <Link
              href="/ldr"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              Buka Hub Draft LDR
            </Link>
          </div>
        </div>

        <ol className="divide-y divide-slate-200 border-y border-slate-200">
          {STEPS.map((step) => (
            <li
              key={step.num}
              className="grid gap-2 py-5 sm:grid-cols-[44px_minmax(0,1fr)_184px] sm:items-baseline sm:gap-4"
            >
              <span className="font-mono text-sm font-extrabold text-sky-800 tabular-nums">
                {step.num}
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{step.desc}</p>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600 sm:text-right">
                {step.spec}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
