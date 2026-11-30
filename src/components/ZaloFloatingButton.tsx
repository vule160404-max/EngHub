"use client";

import React from "react";

const ZALO_URL = "https://zalo.me/0916045202";

export function ZaloFloatingButton() {
  return (
    <div className="fixed bottom-5 right-5 z-40">
      <a
        href={ZALO_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat hỗ trợ nhanh qua Zalo 0916 045 202"
        className="eh-press group relative flex h-12 w-12 items-center justify-center rounded-full border border-[#E6E1D8] bg-white shadow-[0_8px_24px_-6px_rgba(0,104,255,0.32),0_2px_6px_rgba(20,20,19,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0068FF]/40 hover:shadow-[0_12px_28px_-6px_rgba(0,104,255,0.42)]"
      >
        {/* Subtle outer pulse ring */}
        <span className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-[#0068FF]/15 transition-all duration-200 group-hover:ring-4 group-hover:ring-[#0068FF]/25" />

        {/* Circular Zalo Official Brand Disc */}
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#0068FF] to-[#0052CC] text-white shadow-inner">
          <svg
            viewBox="0 0 48 48"
            className="h-6 w-6"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Official Zalo speech bubble silhouette + crisp Z monogram */}
            <path
              d="M24 6C13.507 6 5 13.76 5 23.333c0 5.42 2.742 10.256 7.028 13.43-.24 2.19-.99 4.544-1.028 4.66a.65.65 0 0 0 .812.816c.14-.045 3.44-1.12 5.912-2.297A20.57 20.57 0 0 0 24 40.667c10.493 0 19-7.76 19-17.334C43 13.76 34.493 6 24 6Z"
              fill="#FFFFFF"
            />
            <path
              d="M17.5 18.2h12.2v2.45l-8.35 9.1h8.55v2.65H17.1v-2.45l8.35-9.1H17.5V18.2Z"
              fill="#0068FF"
            />
          </svg>
        </span>

        {/* Online status dot */}
        <span className="absolute right-0 top-0 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white p-0.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
        </span>

        {/* Clean slide-out tooltip on hover (desktop) */}
        <span className="pointer-events-none absolute right-14 whitespace-nowrap rounded-lg border border-[#E6E1D8] bg-[#141413] px-3 py-1.5 text-xs font-medium text-[#FAF8F5] opacity-0 shadow-md transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 translate-x-1">
          Zalo hỗ trợ · 0916 045 202
        </span>
      </a>
    </div>
  );
}
