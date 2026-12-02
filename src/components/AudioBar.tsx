"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Headphones, Lock } from "lucide-react";
import { useAuth } from "./AuthProvider";

interface AudioBarProps {
  examId: string;
  canStreamFull: boolean;
  canDownloadAudio: boolean;
  onDownloaded?: (nextDownloadCount?: number) => void;
}

export function AudioBar({
  examId,
  canStreamFull,
  canDownloadAudio,
  onDownloaded,
}: AudioBarProps) {
  const { authFetch } = useAuth();
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [isPreviewOnly, setIsPreviewOnly] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;

    async function loadAudio() {
      setError(null);
      if (canStreamFull) {
        const res = await authFetch(`/api/exams/${examId}/access`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "audio", disposition: "inline" }),
        });
        const data = await res.json();
        if (!cancelled && res.ok && data.url) {
          setAudioSrc(data.url);
          setIsPreviewOnly(false);
        }
      } else {
        const res = await authFetch(`/api/exams/${examId}/audio-preview`);
        if (!cancelled && res.ok) {
          const blob = await res.blob();
          revokedUrl = URL.createObjectURL(blob);
          setAudioSrc(revokedUrl);
          setIsPreviewOnly(true);
        }
      }
    }

    loadAudio().catch(() => {
      if (!cancelled) setError("Không tải được audio.");
    });

    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [examId, canStreamFull, authFetch]);

  async function handleDownloadAudio() {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(`/api/exams/${examId}/access?stream=1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "audio", disposition: "attachment", stream: true }),
      });
      const ct = res.headers.get("content-type") || "";
      if (!res.ok || ct.includes("application/json")) {
        setError("Cần nâng cấp gói Plus (79k) trở lên để tải MP3.");
        return;
      }
      const hdrCount = Number(res.headers.get("x-download-count") || 0);
      const rawName = res.headers.get("x-file-name");
      const fileName = rawName ? decodeURIComponent(rawName) : `${examId}.mp3`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      onDownloaded?.(hdrCount > 0 ? hdrCount : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-600 text-white">
          <Headphones className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold text-gray-900">Audio luyện nghe đi kèm</div>
          <div className="text-xs text-gray-600">
            {isPreviewOnly
              ? "Đang nghe thử 30 giây đầu · Mở khóa hoặc dùng gói Standard (49k)+ để nghe trọn bài"
              : "Đang phát toàn bộ bài nghe chất lượng gốc"}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
        {audioSrc ? (
          <audio controls src={audioSrc} className="h-9 max-w-md flex-1 min-w-[220px]" />
        ) : (
          <span className="text-xs text-gray-500">Đang chuẩn bị audio...</span>
        )}

        {canDownloadAudio ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadAudio}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {busy ? "Đang tạo link..." : "Tải MP3"}
          </button>
        ) : (
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-white px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100"
          >
            <Lock className="h-3.5 w-3.5" />
            Tải MP3 (Gói Plus 79k+)
          </Link>
        )}
      </div>

      {error && <p className="w-full text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
