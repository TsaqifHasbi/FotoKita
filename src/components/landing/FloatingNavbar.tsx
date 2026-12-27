"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Menu, Shield, X } from "lucide-react";
import { useViewer } from "@/hooks/useViewer";

const LINKS = [
  { href: "#cara-kerja", label: "Cara Kerja" },
  { href: "#layouts", label: "Format Strip" },
  { href: "#template", label: "Template" },
  { href: "/pricing", label: "Harga & Pro" },
  { href: "#faq", label: "FAQ" },
];

export default function FloatingNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { viewer, loading } = useViewer();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<{ href: string; from: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (viewer.isAdmin) {
      router.prefetch("/admin");
    }
  }, [viewer.isAdmin, router]);

  const isPending = (href: string) =>
    pendingNav !== null && pendingNav.href === href && pendingNav.from === pathname;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const tierBadgeClass =
    viewer.tier === "pro" || viewer.tier === "admin"
      ? "bg-emerald-100 text-emerald-900"
      : "bg-slate-200 text-slate-900";
  const userDisplayLabel =
    viewer.user?.fullName?.trim() || viewer.user?.email || "Profil Saya";
  const userInitial = (userDisplayLabel[0] || "F").toUpperCase();

  return (
    <header className="sticky top-0 z-50 border-b border-slate-300 bg-white">
      <nav
        aria-label="Navigasi beranda"
        className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6"
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
        >
          <Image
            src="/brand/fotokita-mark-dark.png"
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 object-contain"
            priority
          />
          <span>FotoKita</span>
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              {l.href.startsWith("/") ? (
                <Link
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200"
                >
                  {l.label}
                </Link>
              ) : (
                <a
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200"
                >
                  {l.label}
                </a>
              )}
            </li>
          ))}
          {viewer.isAdmin && (
            <li>
              <Link
                href="/admin"
                onClick={() => setPendingNav({ href: "/admin", from: pathname })}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition ${
                  isPending("/admin")
                    ? "bg-slate-900 text-white"
                    : "text-slate-800 hover:bg-slate-100 active:bg-slate-200"
                }`}
              >
                {isPending("/admin") ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Shield size={15} aria-hidden="true" />
                )}
                <span>{isPending("/admin") ? "Membuka Admin..." : "Admin"}</span>
              </Link>
            </li>
          )}
        </ul>

        <div className="hidden items-center gap-2.5 md:flex">
          {loading ? (
            <span className="px-2 text-xs font-semibold text-slate-600">Memuat akun...</span>
          ) : viewer.user ? (
            <Link
              href="/profile"
              title="Buka Profil & Draft LDR Saya"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-500 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              <span className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-slate-50">
                {viewer.user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={viewer.user.avatarUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-[11px] font-extrabold text-slate-800">
                    {userInitial}
                  </span>
                )}
              </span>
              <span className="max-w-[125px] truncate">{userDisplayLabel}</span>
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${tierBadgeClass}`}>
                {viewer.tier.toUpperCase()}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-500 bg-white px-3.5 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
            >
              Masuk
            </Link>
          )}
          <Link
            href="/studio"
            className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
          >
            Buka Studio
          </Link>
        </div>

        <button
          ref={triggerRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="landing-mobile-nav"
          onClick={() => setMenuOpen((v) => !v)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 md:hidden"
        >
          {menuOpen ? (
            <X size={17} aria-hidden="true" />
          ) : (
            <Menu size={17} aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </nav>

      {menuOpen && (
        <div
          id="landing-mobile-nav"
          className="border-t border-slate-300 bg-white px-4 py-3 md:hidden"
        >
          <ul className="flex flex-col gap-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                {l.href.startsWith("/") ? (
                  <Link
                    href={l.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  >
                    {l.label}
                  </Link>
                ) : (
                  <a
                    href={l.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                  >
                    {l.label}
                  </a>
                )}
              </li>
            ))}
            {viewer.isAdmin && (
              <li>
                <Link
                  href="/admin"
                  onClick={() => {
                    setPendingNav({ href: "/admin", from: pathname });
                    setMenuOpen(false);
                  }}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                >
                  {isPending("/admin") ? (
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Shield size={15} aria-hidden="true" />
                  )}
                  <span>{isPending("/admin") ? "Membuka Admin..." : "Admin Dashboard"}</span>
                </Link>
              </li>
            )}
          </ul>
          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2.5">
            <Link
              href={viewer.user ? "/profile" : "/login"}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-600 bg-white px-3 text-sm font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              {viewer.user ? `Profil (${viewer.tier.toUpperCase()})` : "Masuk / Daftar"}
            </Link>
            <Link
              href="/studio"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-3 text-sm font-bold text-white hover:bg-sky-800 active:bg-sky-900"
            >
              Buka Studio
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
