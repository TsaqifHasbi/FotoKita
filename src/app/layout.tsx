import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://foto-kita-photobooth.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "FotoKita | Photobooth Online untuk LDR, Teman & Solo",
    template: "%s | FotoKita",
  },
  description:
    "FotoKita: photobooth web modern tanpa iklan. Filter live, kontrol gestur tangan, Async LDR Draft lintas kota, frame & stiker, hasil PNG HD 2x serta animasi GIF/WebM.",
  applicationName: "FotoKita",
  keywords: [
    "photobooth online",
    "photobooth web",
    "photobooth ldr",
    "foto strip korea",
    "4 cut photo",
    "fotokita",
  ],
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: SITE_URL,
    siteName: "FotoKita",
    title: "FotoKita | Photobooth Online untuk LDR, Teman & Solo",
    description:
      "Cetak strip foto di browser tanpa iklan. Potret sendiri atau satukan pose berdua dari kota berbeda lewat Async LDR Draft.",
    images: [
      {
        url: "/brand/fotokita-logo-dark.png",
        width: 512,
        height: 423,
        alt: "FotoKita Photobooth",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "FotoKita | Photobooth Online untuk LDR, Teman & Solo",
    description:
      "Photobooth web tanpa iklan dengan filter live, kontrol gestur tangan, dan mode Async LDR.",
    images: ["/brand/fotokita-logo-dark.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#f6f7f9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
