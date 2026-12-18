import Image from "next/image";
import Link from "next/link";
import FloatingNavbar from "@/components/landing/FloatingNavbar";
import HeroSection from "@/components/landing/HeroSection";
import HowItWorksSection from "@/components/landing/HowItWorksSection";
import LayoutsGallery from "@/components/landing/LayoutsGallery";
import TemplatesShowcase from "@/components/landing/TemplatesShowcase";
import FaqAccordion from "@/components/landing/FaqAccordion";

export default function LandingPage() {
  return (
    <div className="paper-surface min-h-screen">
      <FloatingNavbar />
      <main>
        <HeroSection />
        <HowItWorksSection />
        <LayoutsGallery />
        <TemplatesShowcase />
        <FaqAccordion />

        <section
          aria-labelledby="closing-studio-heading"
          className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20"
        >
          <div className="flex flex-col justify-between gap-6 rounded-2xl bg-slate-900 px-6 py-8 text-white sm:px-10 sm:py-10 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2
                id="closing-studio-heading"
                className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              >
                Masuk ke ruang foto sekarang
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
                Ruang kamera otomatis memakai latar gelap agar cahaya layar tidak memantul ke wajah.
                Mulai sesi sendiri tanpa akun, atau buat link draft untuk pasangan di kota lain.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/studio"
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
              >
                Buka Solo Booth
              </Link>
              <Link
                href="/ldr/create"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-500 bg-slate-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-700 active:bg-slate-950"
              >
                Buat Draft LDR
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-300 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-6 text-sm sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5 text-slate-700">
            <Image
              src="/brand/fotokita-mark-dark.png"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 shrink-0 object-contain"
            />
            <span className="font-extrabold text-slate-900">FotoKita</span>
            <span className="text-slate-600">
              Studio photobooth web untuk sesi solo dan pasangan LDR.
            </span>
          </div>

          <nav aria-label="Navigasi kaki halaman" className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Link
              href="/studio"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Solo Booth
            </Link>
            <Link
              href="/ldr"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Hub LDR
            </Link>
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Harga &amp; Pro
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Masuk Akun
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Kebijakan Privasi
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center font-bold text-slate-700 hover:text-slate-900"
            >
              Syarat &amp; Ketentuan
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
