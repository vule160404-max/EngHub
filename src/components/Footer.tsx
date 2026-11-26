"use client";

import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { FREE_OPEN_ACCESS_MODE } from "@/lib/plans";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link href="/">
              <BrandLogo size="sm" showTag />
            </Link>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-500">
              Thư viện đề thi Tiếng Anh vào 10 các tỉnh, THPT Quốc Gia và đề kiểm tra theo chương trình Global Success lớp 6–12 kèm đáp án chi tiết & Audio luyện nghe.
            </p>
          </div>

          <div className="md:col-span-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Điều hướng
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <Link href="/" className="hover:text-blue-600 transition-colors">
                  Kho đề thi
                </Link>
              </li>
              <li>
                <Link href="/library" className="hover:text-blue-600 transition-colors">
                  Thư viện của tôi
                </Link>
              </li>
              {!FREE_OPEN_ACCESS_MODE && (
                <li>
                  <Link href="/pricing" className="hover:text-blue-600 transition-colors">
                    Bảng giá nâng cấp
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Hỗ trợ & Bảo mật
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <MessageCircle className="h-3.5 w-3.5 text-[#0068FF]" />
                <a
                  href="https://zalo.me/0916045202"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0068FF] hover:underline"
                >
                  Zalo hỗ trợ nhanh: 0916 045 202
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-blue-600" />
                <span>Email hỗ trợ &amp; bản quyền: vule160404@gmail.com</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  {FREE_OPEN_ACCESS_MODE
                    ? "Mở miễn phí toàn bộ tính năng · Đăng nhập an toàn qua Google"
                    : "Chuyển khoản mã QR tự động 24/7 · Đăng nhập an toàn qua Google"}
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 text-[11px] text-slate-500">
          <span>© {new Date().getFullYear()} EngHub. Tổng hợp &amp; lưu trữ tài liệu ôn thi Tiếng Anh.</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <Link href="/legal?tab=terms" className="hover:text-blue-600 transition-colors">
              Điều khoản sử dụng
            </Link>
            <Link href="/legal?tab=privacy" className="hover:text-blue-600 transition-colors">
              Chính sách bảo mật
            </Link>
            <Link href="/legal?tab=refund" className="hover:text-blue-600 transition-colors">
              Thanh toán &amp; Hoàn tiền
            </Link>
            <Link href="/legal?tab=copyright" className="hover:text-blue-600 transition-colors">
              Bản quyền &amp; Nguồn tài liệu
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
