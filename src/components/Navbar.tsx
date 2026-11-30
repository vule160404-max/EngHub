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
    ...(!FREE_OPEN_ACCESS_MODE && profile
      ? [{ href: "/pricing", label: "Bảng giá", match: (p: string) => p === "/pricing" }]
      : []),
    ...(profile?.role === "admin"
      ? [{ href: "/admin", label: "Quản trị", match: (p: string) => p === "/admin" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E1D8] bg-[#FAF8F5]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="eh-press shrink-0 rounded-lg">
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
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#141413] text-[#FAF8F5]"
                      : "text-[#57544E] hover:bg-[#EFECE6] hover:text-[#141413]"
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
              className={`eh-press hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex ${
                entitlements.isPaidActive
                  ? "border-[#D9C8A9] bg-[#F5EFE2] text-[#5C4722] hover:bg-[#EFE6D4]"
                  : isLowFreeQuota
                    ? "border-[#E5C1B5] bg-[#FDF2EE] text-[#9E3F20] hover:bg-[#F9E5DE]"
                    : "border-[#E6E1D8] bg-white text-[#141413] hover:border-[#C6613F]"
              }`}
            >
              <Crown className="h-3.5 w-3.5 text-[#C6613F]" />
              <span>
                {entitlements.isPaidActive
                  ? `${plan?.tierLabel || plan?.name}${daysLeft ? ` · ${daysLeft} ngày` : ""}`
                  : `Basic · Còn ${entitlements.freeDownloadsRemaining}/10 lượt`}
              </span>
              {!entitlements.isPaidActive && <ArrowRight className="h-3 w-3 opacity-70" />}
            </Link>
          )}

          {profile ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="eh-press flex items-center gap-2 rounded-full border border-[#E6E1D8] bg-white p-1 pr-2.5 hover:border-[#D4CEC3]"
              >
                {profile.photoURL && !avatarFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#141413] text-xs font-semibold text-[#FAF8F5]">
                    {profile.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-[#141413] sm:inline">
                  {profile.displayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#858178] transition-transform duration-150 ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="eh-pop-in absolute right-0 mt-2 w-64 origin-top-right rounded-xl border border-[#E6E1D8] bg-white p-1.5 shadow-lg"
                >
                  <div className="border-b border-[#EFECE6] px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-[#141413]">{profile.displayName}</p>
                    <p className="eh-mono truncate text-[11px] text-[#858178]">{profile.email}</p>
                  </div>

                  <div className="py-1 text-sm font-medium text-[#57544E]">
                    <Link
                      href="/library"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-[#FAF8F5] hover:text-[#141413]"
                    >
                      <FolderHeart className="h-4 w-4 text-[#C6613F]" />
                      Thư viện của tôi
                    </Link>
                    <Link
                      href="/ielts"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-[#FAF8F5] hover:text-[#141413]"
                    >
                      <GraduationCap className="h-4 w-4 text-[#141413]" />
                      Luyện IELTS
                    </Link>
                    {!FREE_OPEN_ACCESS_MODE && (
                      <Link
                        href="/pricing"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-[#FAF8F5] hover:text-[#141413]"
                      >
                        <Crown className="h-4 w-4 text-[#C6613F]" />
                        Quản lý gói cước
                      </Link>
                    )}
                    {profile.role === "admin" && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-[#FAF8F5] hover:text-[#141413]"
                      >
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                        Trang quản trị
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-[#EFECE6] pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#9E3F20] hover:bg-[#FDF2EE]"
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
              className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-3.5 py-2 text-xs font-semibold text-[#FAF8F5] hover:bg-[#2C2B28]"
            >
              <UserCircle2 className="h-4 w-4" />
              Đăng nhập
            </Link>
          )}
        </div>
      </div>

      {/* Phone: compact wrap row */}
      <nav
        className="flex flex-wrap items-center gap-1 border-t border-[#EFECE6] px-3 py-1.5 md:hidden"
        aria-label="Menu chính (điện thoại)"
      >
        {links.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                active ? "bg-[#141413] text-[#FAF8F5]" : "text-[#57544E]"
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
