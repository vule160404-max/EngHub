"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Crown,
  FolderHeart,
  GraduationCap,
  LogOut,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { BrandLogo } from "./BrandLogo";
import { FREE_OPEN_ACCESS_MODE, SUBSCRIPTION_PLANS } from "@/lib/plans";

export function Navbar() {
  const { profile, entitlements, logout } = useAuth();
  const pathname = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.photoURL]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const plan = entitlements ? SUBSCRIPTION_PLANS[entitlements.effectivePlanId] : null;
  const daysLeft =
    entitlements?.expiresAtMs && entitlements.expiresAtMs > Date.now()
      ? Math.max(1, Math.ceil((entitlements.expiresAtMs - Date.now()) / 86_400_000))
      : null;
  const isLowFreeQuota =
    entitlements && !entitlements.isPaidActive && entitlements.freeDownloadsRemaining <= 2;

  const links = [
    { href: "/", label: "Đề thi", match: (p: string) => p === "/" || p.startsWith("/doc/") },
    { href: "/ielts", label: "Luyện IELTS", match: (p: string) => p.startsWith("/ielts") },
    { href: "/library", label: "Thư viện của tôi", match: (p: string) => p === "/library" },
    ...(!FREE_OPEN_ACCESS_MODE
      ? [{ href: "/pricing", label: "Bảng giá", match: (p: string) => p === "/pricing" }]
      : []),
    ...(profile?.role === "admin"
      ? [{ href: "/admin", label: "Quản trị", match: (p: string) => p === "/admin" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="eh-press shrink-0 rounded-xl">
            <BrandLogo size="md" showTag={false} />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Menu chính">
            {links.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {!FREE_OPEN_ACCESS_MODE && entitlements && (
            <Link
              href="/pricing"
              className={`eh-press hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold sm:inline-flex ${
                entitlements.isPaidActive
                  ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : isLowFreeQuota
                    ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              <span>
                {entitlements.isPaidActive
                  ? `${plan?.name}${daysLeft ? ` · ${daysLeft} ngày` : ""}`
                  : `Miễn phí · Còn ${entitlements.freeDownloadsRemaining}/10 lượt`}
              </span>
              {!entitlements.isPaidActive && <ArrowRight className="h-3 w-3 opacity-75" />}
            </Link>
          )}

          {profile ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="eh-press flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1 pr-2.5 hover:border-slate-300 hover:bg-slate-50"
              >
                {profile.photoURL && !avatarFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                    {profile.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="hidden max-w-[120px] truncate text-sm font-semibold text-slate-700 sm:inline">
                  {profile.displayName}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="eh-pop-in absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="truncate text-sm font-bold text-slate-900">{profile.displayName}</p>
                    <p className="truncate text-xs text-slate-500">{profile.email}</p>
                  </div>

                  <div className="py-1 text-sm font-medium text-slate-700">
                    <Link
                      href="/library"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-slate-50"
                    >
                      <FolderHeart className="h-4 w-4 text-blue-600" />
                      Thư viện của tôi
                    </Link>
                    <Link
                      href="/ielts"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-slate-50"
                    >
                      <GraduationCap className="h-4 w-4 text-violet-600" />
                      Luyện IELTS
                    </Link>
                    {!FREE_OPEN_ACCESS_MODE && (
                      <Link
                        href="/pricing"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-slate-50"
                      >
                        <Crown className="h-4 w-4 text-amber-600" />
                        Quản lý gói cước
                      </Link>
                    )}
                    {profile.role === "admin" && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-slate-50"
                      >
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        Trang quản trị
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <UserCircle2 className="h-4 w-4" />
              Đăng nhập
            </Link>
          )}
        </div>
      </div>

      {/* Phone: the same links in a compact wrap row so no link is clipped on 390px */}
      <nav
        className="flex flex-wrap items-center gap-1 border-t border-slate-100 px-3 py-1.5 md:hidden"
        aria-label="Menu chính (điện thoại)"
      >
        {links.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                active ? "bg-blue-50 text-blue-700" : "text-slate-600"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
