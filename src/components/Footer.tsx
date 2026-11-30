"use client";

import React from "react";
import Link from "next/link";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { BrandLogo } from "./BrandLogo";
import { FREE_OPEN_ACCESS_MODE } from "@/lib/plans";

export function Footer() {
  const { profile } = useAuth();
  return (
    <footer className="mt-16 border-t border-[#E6E1D8] bg-[#FAF8F5]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link href="/">
              <BrandLogo size="sm" showTag />
            </Link>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-[#57544E]">
              Kho lưu trữ đề thi Tiếng Anh vào 10 các tỉnh, THPT Quốc Gia, Global Success lớp 6–12 và phòng luyện IELTS AI kèm đáp án chi tiết &amp; Audio luyện nghe.
            </p>
          </div>

          <div className="md:col-span-3">
            <h4 className="eh-mono text-[11px] font-semibold uppercase tracking-wider text-[#858178]">
              Không gian học
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-[#57544E]">
              <li>
                <Link href="/" className="hover:text-[#141413] transition-colors">
                  Kho đề thi
                </Link>
              </li>
              <li>
                <Link href="/ielts" className="hover:text-[#141413] transition-colors">
                  Phòng luyện IELTS AI
                </Link>
              </li>
              <li>
                <Link href="/library" className="hover:text-[#141413] transition-colors">
                  Thư viện của tôi
                </Link>
              </li>
              {!FREE_OPEN_ACCESS_MODE && profile && (
                <li>
                  <Link href="/pricing" className="hover:text-[#141413] transition-colors">
                    Bảng giá nâng cấp
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h4 className="eh-mono text-[11px] font-semibold uppercase tracking-wider text-[#858178]">
              Hỗ trợ &amp; Đối soát
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-[#57544E]">
              <li className="flex items-center gap-2">
                <MessageCircle className="h-3.5 w-3.5 text-[#C6613F]" />
                <a
                  href="https://zalo.me/0916045202"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#141413] hover:underline"
                >
                  Zalo hỗ trợ: 0916 045 202
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[#57544E]" />
                <span>vule160404@gmail.com</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-[#23633D]" />
                <span>Kích hoạt VietQR tự động 24/7 · Xác thực Google</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E1D8] pt-5 text-[11px] text-[#858178]">
          <span>© {new Date().getFullYear()} EngHub.</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <Link href="/legal?tab=terms" className="hover:text-[#141413] transition-colors">
              Điều khoản
            </Link>
            <Link href="/legal?tab=privacy" className="hover:text-[#141413] transition-colors">
              Bảo mật
            </Link>
            <Link href="/legal?tab=refund" className="hover:text-[#141413] transition-colors">
              Thanh toán &amp; Hoàn tiền
            </Link>
            <Link href="/legal?tab=copyright" className="hover:text-[#141413] transition-colors">
              Nguồn tài liệu
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
