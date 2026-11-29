"use client";

import React from "react";
import { BrandLogo } from "./BrandLogo";

interface WorkspaceLoaderProps {
  title?: string;
  subtitle?: string;
  stepText?: string;
}

/**
 * Warm Editorial Minimalist loading transition inspired by Claude Code:
 * Warm parchment canvas (#FAF8F5), subtle 1px hairline frame, terracotta pulse indicator,
 * and smooth GPU-composited indeterminate progress bar.
 */
export function WorkspaceLoader({
  title = "Đang mở không gian học của bạn",
  subtitle = "Đồng bộ kho đề, thư viện cá nhân & tiến độ IELTS",
  stepText = "WORKSPACE · READY",
}: WorkspaceLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FAF8F5] px-4 text-[#141413]"
    >
      <div className="eh-pop-in flex w-full max-w-sm flex-col items-center rounded-2xl border border-[#E6E1D8] bg-white p-7 text-center shadow-[0_12px_32px_-16px_rgba(20,20,19,0.1)]">
        {/* Minimalist Logo + Terracotta Activity Dot */}
        <div className="relative flex items-center justify-center">
          <BrandLogo size="lg" showTag={false} />
          <span className="absolute -right-2.5 -top-1 flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C6613F] opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#C6613F]" />
          </span>
        </div>

        {/* Editorial Serif Title */}
        <h2 className="eh-serif mt-5 text-xl font-semibold tracking-tight text-[#141413]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#57544E]">
          {subtitle}
        </p>

        {/* Smooth Indeterminate Progress Track */}
        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-[#F2EFE9]">
          <div className="eh-loader-bar h-full w-2/5 rounded-full bg-[#141413]" />
        </div>

        {/* Monospace Terminal Status Pill */}
        <div className="eh-mono mt-4 inline-flex items-center gap-2 rounded-md border border-[#E6E1D8] bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-medium tracking-wider text-[#858178]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C6613F]" />
          <span>{stepText}</span>
        </div>
      </div>
    </div>
  );
}
