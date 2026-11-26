"use client";

import React from "react";
import { MessageCircle } from "lucide-react";

const ZALO_URL = "https://zalo.me/0916045202";

export function ZaloFloatingButton() {
  return (
    <a
      href={ZALO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hỗ trợ nhanh qua Zalo 0916045202"
      title="Hỗ trợ nhanh qua Zalo: 0916 045 202"
      className="eh-press group fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#0068FF] px-3.5 py-2.5 text-white shadow-lg shadow-[#0068FF]/30 ring-2 ring-white transition-transform duration-150 hover:bg-[#0057d9] sm:px-4"
    >
      <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-white/15">
        <MessageCircle className="h-4 w-4 fill-white/20 text-white" />
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0068FF] bg-emerald-400" />
      </span>
      <span className="text-xs font-bold tracking-tight">
        Zalo hỗ trợ
      </span>
    </a>
  );
}
