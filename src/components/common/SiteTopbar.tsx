"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, LogOut, Menu, Shield, X } from "lucide-react";
import { useViewer } from "@/hooks/useViewer";

export default function SiteTopbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { viewer, loading, logout } = useViewer();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<{ href: string; from: string } | null>(null);

  useEffect(() => {
    if (viewer.isAdmin && !pathname.startsWith("/admin")) {
      router.prefetch("/admin");
    }
  }, [viewer.isAdmin, pathname, router]);

  const isPending = (href: string) =>
    pendingNav !== null && pendingNav.href === href && pendingNav.from === pathname;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const navItems = [
    { href: "/studio", label: "Solo Booth" },
    { href: "/ldr/create", label: "Draft LDR" },
    { href: "/pricing", label: "Harga & Pro" },
  ];

  const tierLabel =
    viewer.tier === "admin"
      ? "Admin"
      : viewer.tier === "pro"
        ? "Pro"
        : viewer.tier === "free"
          ? "Free"
          : null;

  const userDisplayLabel =
    viewer.user?.fullName?.trim() || viewer.user?.email || "Profil Saya";
  const userInitial = (userDisplayLabel[0] || "F").toUpperCase();
  const isProfileActive = pathname === "/profile" || pathname === "/account";

  return (
    <header className="border-b border-slate-300 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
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

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold transition ${
                  active
                    ? "bg-sky-50 text-sky-800 ring-1 ring-sky-200"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {viewer.isAdmin && (
            <Link
              href="/admin"
              onClick={() => {
                if (!pathname.startsWith("/admin")) {
                  setPendingNav({ href: "/admin", from: pathname });
                }
              }}
              aria-current={pathname.startsWith("/admin") ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition ${
                pathname.startsWith("/admin") || isPending("/admin")
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {isPending("/admin") ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Shield size={15} aria-hidden="true" />
              )}
              <span>{isPending("/admin") ? "Membuka Admin..." : "Admin"}</span>
            </Link>
          )}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {loading ? (
            <span className="text-sm font-semibold text-slate-600">Memuat akun...</span>
          ) : viewer.user ? (
            <>
              <Link
                href="/profile"
                aria-current={isProfileActive ? "page" : undefined}
                title="Buka Profil & Draft LDR Saya"
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition ${
                  isProfileActive
                    ? "border-sky-600 bg-sky-50 text-sky-900"
                    : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                }`}
              >
                <span className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-white">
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
                <span className="max-w-[150px] truncate">{userDisplayLabel}</span>
                {tierLabel && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                      viewer.tier === "pro" || viewer.tier === "admin"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {tierLabel}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-sm font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
            >
              Masuk / Daftar
            </Link>
          )}
        </div>

        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-site-menu"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-sm font-bold text-slate-900 md:hidden"
        >
          {mobileOpen ? (
            <X size={18} aria-hidden="true" />
          ) : (
            <Menu size={18} aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-site-menu"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <nav aria-label="Navigasi mobile" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-3.5 text-sm font-bold ${
                    active ? "bg-sky-50 text-sky-800" : "text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {viewer.isAdmin && (
              <Link
                href="/admin"
                onClick={() => {
                  if (!pathname.startsWith("/admin")) {
                    setPendingNav({ href: "/admin", from: pathname });
                  }
                  setMobileOpen(false);
                }}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                {isPending("/admin") ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Shield size={16} aria-hidden="true" />
                )}
                <span>{isPending("/admin") ? "Membuka Admin..." : "Admin Dashboard"}</span>
              </Link>
            )}
            <div className="mt-2 border-t border-slate-200 pt-2">
              {viewer.user ? (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-11 items-center justify-between rounded-xl border px-3.5 text-xs font-bold ${
                      isProfileActive
                        ? "border-sky-600 bg-sky-50 text-sky-900"
                        : "border-slate-300 bg-slate-50 text-slate-800"
                    }`}
                  >
                    <span className="truncate">Profil Saya ({userDisplayLabel})</span>
                    {tierLabel && (
                      <span className="ml-2 shrink-0 rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-extrabold text-slate-900">
                        {tierLabel}
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800"
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 text-sm font-bold text-white"
                >
                  Masuk / Daftar Akun
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
