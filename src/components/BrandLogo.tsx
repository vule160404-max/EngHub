"use client";

import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showTag?: boolean;
}

export function BrandLogo({ size = "md", showTag = true }: BrandLogoProps) {
  const imgSize =
    size === "lg" ? "h-10 w-10" : size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const textSize =
    size === "lg" ? "text-xl" : size === "sm" ? "text-base" : "text-[17px]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`flex ${imgSize} shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E6E1D8] bg-[#FAF8F5]`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.jpg"
          alt="EngHub Logo"
          className="h-full w-full object-contain p-0.5 mix-blend-multiply"
        />
      </span>
      <span className="flex items-center gap-2">
        <span className={`eh-serif ${textSize} font-bold tracking-tight text-[#141413]`}>
          EngHub
        </span>
      </span>
    </span>
  );
}
