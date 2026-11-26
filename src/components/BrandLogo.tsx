"use client";

import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showTag?: boolean;
}

export function BrandLogo({ size = "md", showTag = true }: BrandLogoProps) {
  const imgSize =
    size === "lg" ? "h-11 w-11" : size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const textSize =
    size === "lg" ? "text-xl" : size === "sm" ? "text-base" : "text-lg";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`flex ${imgSize} shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.jpg"
          alt="EngHub Logo"
          className="h-full w-full object-contain p-0.5 mix-blend-multiply"
        />
      </span>
      <span className="flex items-center gap-1.5">
        <span className={`${textSize} font-extrabold tracking-tight text-[#0d3166]`}>
          EngHub
        </span>
        {showTag && (
          <span className="hidden sm:inline-flex rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-100">
            Kho Đề
          </span>
        )}
      </span>
    </span>
  );
}
