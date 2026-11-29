"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Flag,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Scan,
  Sun,
  Timer,
  Unlock,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface PdfViewerProps {
  sourceUrl?: string | null;
  sourceBytes?: ArrayBuffer | null;
  isTruncatedPreview?: boolean;
  totalPagesKnown?: number | null;
  freeRemaining?: number;
  darkModeAllowed?: boolean;
  cleanPrintAllowed?: boolean;
  defaultTimerMinutes?: number;
  quickTabSlot?: React.ReactNode;
  onUnlockClick?: () => void;
  onReportClick?: () => void;
  onDarkUpgradeHint?: () => void;
  unlockBusy?: boolean;
  protectFromContextMenu?: boolean;
}

export function PdfViewer({
  sourceUrl,
  sourceBytes,
  isTruncatedPreview = false,
  totalPagesKnown = null,
  freeRemaining = 0,
  darkModeAllowed = false,
  cleanPrintAllowed = false,
  defaultTimerMinutes = 60,
  quickTabSlot,
  onUnlockClick,
  onReportClick,
  onDarkUpgradeHint,
  unlockBusy = false,
  protectFromContextMenu = false,
}: PdfViewerProps) {
  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<HTMLDivElement[]>([]);

  const [docPageCount, setDocPageCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.15);
  const [darkReader, setDarkReader] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  // Study countdown timer
  const [timerOpen, setTimerOpen] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultTimerMinutes * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    setSecondsLeft(defaultTimerMinutes * 60);
  }, [defaultTimerMinutes]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function renderPdf() {
      if (!sourceUrl && !sourceBytes) return;
      setLoading(true);
      setRenderError(null);
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = sourceBytes
          ? pdfjsLib.getDocument({ data: sourceBytes.slice(0) })
          : pdfjsLib.getDocument({ url: sourceUrl! });

        const pdf = await loadingTask.promise;
        if (cancelled) return;

        setDocPageCount(pdf.numPages);
        const host = containerRef.current;
        if (!host) return;
        host.innerHTML = "";
        pageRefs.current = [];

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          if (cancelled) break;
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale });

          const wrapper = document.createElement("div");
          wrapper.className =
            "mb-4 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs";

          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          const ratio = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.style.maxWidth = "100%";
          canvas.style.height = "auto";

          if (ctx) {
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            await page.render({ canvasContext: ctx, viewport }).promise;
          }

          wrapper.appendChild(canvas);
          host.appendChild(wrapper);
          pageRefs.current.push(wrapper);
        }
      } catch {
        if (!cancelled) {
          setRenderError(
            "Không thể hiển thị tài liệu PDF này. Hãy thử tải xuống hoặc tải lại trang.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
    };
  }, [sourceUrl, sourceBytes, scale]);

  function scrollToPage(targetPage: number) {
    const clamped = Math.max(1, Math.min(docPageCount || 1, targetPage));
    setCurrentPage(clamped);
    const el = pageRefs.current[clamped - 1];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleFitWidth() {
    const width = containerRef.current?.clientWidth || 760;
    const ideal = Math.max(0.8, Math.min(1.6, Number(((width - 24) / 612).toFixed(2))));
    setScale(ideal);
  }

  async function toggleFullscreen() {
    const el = viewerRootRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  }

  const totalDisplay = totalPagesKnown && totalPagesKnown > 0 ? totalPagesKnown : docPageCount;
  const hasHiddenPages = Boolean(isTruncatedPreview && totalDisplay > docPageCount);
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div
      ref={viewerRootRef}
      className={`rounded-xl border border-slate-200 ${
        isFullscreen ? "overflow-y-auto h-screen rounded-none border-none" : ""
      } ${darkReader ? "bg-slate-900 text-slate-100" : "bg-[#f1f5f9] text-slate-900"}`}
      onContextMenu={protectFromContextMenu ? (e) => e.preventDefault() : undefined}
    >
      {/* Sticky Toolbar */}
      <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 py-2 backdrop-blur rounded-t-xl">
        <div className="flex flex-wrap items-center gap-2">
          {quickTabSlot}

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-[#f8fafc] px-1.5 py-1 text-xs">
            <button
              type="button"
              onClick={() => scrollToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200/70 disabled:opacity-35"
              title="Trang trước"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 font-medium text-slate-700">
              Trang{" "}
              <input
                type="number"
                min={1}
                max={Math.max(1, docPageCount)}
                value={currentPage}
                onChange={(e) => scrollToPage(Number(e.target.value) || 1)}
                className="w-9 rounded border border-slate-200 bg-white px-1 text-center font-bold text-slate-900"
              />{" "}
              / {totalDisplay || docPageCount || "—"}
            </span>
            <button
              type="button"
              onClick={() => scrollToPage(currentPage + 1)}
              disabled={currentPage >= docPageCount}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200/70 disabled:opacity-35"
              title="Trang sau"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Zoom controls */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-[#f8fafc] p-0.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
              className="rounded p-1 text-slate-600 hover:bg-white"
              title="Thu nhỏ"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-10 text-center text-[11px] font-bold text-slate-700">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2, Number((s + 0.15).toFixed(2))))}
              className="rounded p-1 text-slate-600 hover:bg-white"
              title="Phóng to"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleFitWidth}
            className="eh-press inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Vừa chiều rộng"
          >
            <Scan className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Vừa ngang</span>
          </button>

          {/* Study Timer */}
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTimerOpen((v) => !v)}
              className={`eh-press inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold ${
                timerRunning
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              title="Bấm giờ làm đề"
            >
              <Timer className="h-3.5 w-3.5" />
              <span className="font-mono">
                {timerOpen || timerRunning ? `${mins}:${secs}` : "Bấm giờ"}
              </span>
            </button>
            {timerOpen && (
              <div className="eh-pop-in flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className="rounded bg-blue-600 p-1 text-white hover:bg-blue-700"
                  title={timerRunning ? "Tạm dừng" : "Bắt đầu"}
                >
                  {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(defaultTimerMinutes * 60);
                  }}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100"
                  title="Đặt lại"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* Focus Mode toggle (dims surroundings while keeping exam paper bright) */}
          <button
            type="button"
            onClick={() => {
              if (darkModeAllowed) setDarkReader((v) => !v);
              else onDarkUpgradeHint?.();
            }}
            className={`eh-press inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${
              darkReader
                ? "border-amber-400 bg-amber-500 text-slate-950 font-bold"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            title={darkModeAllowed ? "Chế độ tập trung: làm tối xung quanh để đề thi sáng rõ" : "Mở khóa từ gói Focus (79k)"}
          >
            {darkReader ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden lg:inline">{darkReader ? "Tắt tập trung" : "Chế độ tập trung"}</span>
            {!darkModeAllowed && <Lock className="h-3 w-3 text-amber-600" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="eh-press rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          {cleanPrintAllowed && sourceUrl && !isTruncatedPreview && (
            <button
              type="button"
              onClick={() => window.open(sourceUrl, "_blank", "noopener,noreferrer")}
              className="eh-press rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
              title="Mở bản in sạch"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
          )}

          {onReportClick && (
            <button
              type="button"
              onClick={onReportClick}
              className="eh-press rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              title="Báo lỗi tài liệu"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Document Canvas Body */}
      <div className="flex flex-col items-center p-4 sm:p-6">
        {loading && (
          <div className="mb-4 w-full max-w-3xl space-y-4">
            <div className="h-[520px] animate-pulse rounded-lg border border-slate-200 bg-white" />
          </div>
        )}

        {renderError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {renderError}
          </div>
        ) : (
          <div
            ref={containerRef}
            className="relative flex w-full max-w-3xl flex-col items-center"
          />
        )}

        {/* Smart Paywall Box: Fixes short-document (<= 3 pages) UX logic bug */}
        {isTruncatedPreview && !loading && (
          <div
            className={`relative w-full max-w-3xl ${
              hasHiddenPages ? "-mt-24 pt-20" : "mt-2"
            }`}
          >
            {hasHiddenPages && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-transparent via-white/85 to-white backdrop-blur-[2px]" />
            )}

            <div className="relative rounded-2xl border border-blue-200 bg-white p-6 text-center shadow-lg">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Lock className="h-5 w-5" />
              </div>

              {hasHiddenPages ? (
                <>
                  <h4 className="text-base font-bold text-slate-900">
                    Bạn đang xem trước {docPageCount} / {totalDisplay} trang đầu tiên
                  </h4>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    Còn <strong>{totalDisplay - docPageCount} trang nữa</strong> đang bị khóa. Mở khóa tài liệu để đọc trọn bộ không che mờ và tải PDF gốc về máy.
                  </p>
                </>
              ) : (
                <>
                  <h4 className="text-base font-bold text-slate-900">
                    Bạn đã xem hết nội dung đề thi ({docPageCount} trang)
                  </h4>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    Mở khóa tài liệu để <strong>tải file PDF gốc chất lượng cao</strong> về máy và <strong>xem Đáp án chi tiết</strong> đi kèm.
                  </p>
                </>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {freeRemaining > 0 && onUnlockClick && (
                  <button
                    type="button"
                    disabled={unlockBusy}
                    onClick={onUnlockClick}
                    className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Unlock className="h-4 w-4" />
                    {unlockBusy
                      ? "Đang mở khóa..."
                      : `Dùng 1 lượt miễn phí (Còn ${freeRemaining}/10 lượt)`}
                  </button>
                )}
                <Link
                  href="/pricing"
                  className="eh-press inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600"
                >
                  <Crown className="h-4 w-4" />
                  Nâng cấp từ 49.000đ (Tải không giới hạn)
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
