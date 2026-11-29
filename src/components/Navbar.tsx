"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Crown,
  FolderHeart,
  LogOut,
  Search,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { BrandLogo } from "./BrandLogo";
import { FREE_OPEN_ACCESS_MODE, SUBSCRIPTION_PLANS } from "@/lib/plans";

interface NavbarProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: () => void;
  onLogoReset?: () => void;
}

export function Navbar({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogoReset,
}: NavbarProps) {
  const { profile, entitlements, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [localSearch, setLocalSearch] = useState(searchQuery ?? "");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (searchQuery !== undefined) setLocalSearch(searchQuery);
  }, [searchQuery]);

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

  function handleSearchFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit();
    } else {
      const q = localSearch.trim();
      router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 shadow-[0_1px_3px_rgba(15,23,42,0.03)] backdrop-blur-md">
      <div className="mx-auto flex h-[60px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4 lg:gap-5">
          <Link
            href="/"
            onClick={() => onLogoReset?.()}
            className="shrink-0 eh-press rounded-xl"
          >
            <BrandLogo size="md" showTag />
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
            {[
              { href: "/", label: "Kho đề", match: (p: string) => p === "/" || p.startsWith("/doc/") },
              { href: "/library", label: "Thư viện", match: (p: string) => p === "/library" },
              ...(!FREE_OPEN_ACCESS_MODE
                ? [{ href: "/pricing", label: "Bảng giá", match: (p: string) => p === "/pricing" }]
                : []),
              ...(profile?.role === "admin"
                ? [{ href: "/admin", label: "Quản trị & Upload", match: (p: string) => p === "/admin" }]
                : []),
            ].map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <form onSubmit={handleSearchFormSubmit} className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={onSearchChange ? (searchQuery ?? "") : localSearch}
            onChange={(e) => {
              if (onSearchChange) onSearchChange(e.target.value);
              else setLocalSearch(e.target.value);
            }}
            placeholder="Tìm đề Hà Nội, Vũ Mai Phương, THPT QG..."
            className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-100/70 pl-9 pr-3.5 text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </form>

        <div className="flex items-center gap-2 sm:gap-2.5">
          {FREE_OPEN_ACCESS_MODE ? (
            profile && (
              <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Mở khóa miễn phí
              </span>
            )
          ) : (
            entitlements && (
              <Link
                href="/pricing"
                className={`eh-press hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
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
                    : `Free · Còn ${entitlements.freeDownloadsRemaining}/10 lượt`}
                </span>
                {!entitlements.isPaidActive && <ArrowRight className="h-3 w-3 opacity-75" />}
              </Link>
            )
          )}

          {profile && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="eh-press flex items-center gap-2 rounded-full border border-slate-200/90 bg-white p-1 pr-2.5 hover:border-slate-300 hover:bg-slate-50"
              >
                {profile.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                    {profile.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="hidden max-w-[110px] truncate text-xs font-semibold text-slate-700 xl:inline">
                  {profile.displayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="eh-pop-in origin-top-right absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {profile.displayName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{profile.email}</p>
                    {!FREE_OPEN_ACCESS_MODE && entitlements && (
                      <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        <Crown className="h-3 w-3" />
                        {entitlements.isPaidActive
                          ? plan?.name
                          : `Free · Còn ${entitlements.freeDownloadsRemaining}/10 lượt`}
                      </span>
                    )}
                    {FREE_OPEN_ACCESS_MODE && (
                      <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Toàn quyền miễn phí
                      </span>
                    )}
                  </div>

                  <div className="py-1 text-xs font-medium text-slate-700">
                    <Link
                      href="/"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-slate-50 md:hidden"
                    >
                      <BookOpen className="h-4 w-4 text-slate-500" />
                      Kho đề thi
                    </Link>
                    <Link
                      href="/library"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-slate-50"
                    >
                      <FolderHeart className="h-4 w-4 text-blue-600" />
                      Thư viện &amp; Lịch sử tải đề
                    </Link>
                    {!FREE_OPEN_ACCESS_MODE && (
                      <Link
                        href="/pricing"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-slate-50"
                      >
                        <Crown className="h-4 w-4 text-amber-600" />
                        Quản lý gói cước
                      </Link>
                    )}
                    {profile.role === "admin" && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-slate-50"
                      >
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        Bảng điều khiển Quản trị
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
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Đăng xuất tài khoản
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!profile && (
            <Link
              href="/login"
              className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <UserCircle2 className="h-4 w-4" />
              Đăng nhập
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
