import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FotoKita | Photobooth Online untuk LDR, Teman & Solo",
  description:
    "FotoKita: photobooth web modern tanpa iklan. Filter live, gestur tangan, frame & stiker, hasil PNG HD 2x. Cocok untuk pasangan LDR, teman, dan solo.",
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
