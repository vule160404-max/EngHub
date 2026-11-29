"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Columns2,
  Download,
  ExternalLink,
  FileArchive,
  FileCheck2,
  FileText,
  Flag,
  Layers,
  Lock,
  LogIn,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Timer,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { AudioBar } from "@/components/AudioBar";
import { PdfViewer } from "@/components/PdfViewer";
import { useToast } from "@/components/ToastProvider";
import { buildRenderedPageUrl } from "@/lib/r2/page-urls";

export interface ReadableExamItem {
  id: string;
  slug: string;
  title: string;
  level: string;
  grade: number | null;
  examPeriod: string | null;
  provinceName: string | null;
  sourceName: string;
  examCode: string | null;
  year: number | null;
  isOfficial?: boolean;
  hasAnswer: boolean;
  hasAudio: boolean;
  pageCount: number | null;
  examPageCount: number | null;
  answerPageCount: number | null;
  pagesVersion: number | null;
}

type ViewTab = "exam" | "answer" | "combined" | "split";
type ChoiceOption = "A" | "B" | "C" | "D";

interface SavedSheetState {
  totalQuestions: 40 | 50;
  choices: Record<number, ChoiceOption>;
  verdicts: Record<number, "correct" | "wrong">;
}

interface StitchedDocReaderProps {
  exam: ReadableExamItem;
  isSaved?: boolean;
  onToggleSave?: () => void;
  onPrevExam?: (() => void) | null;
  onNextExam?: (() => void) | null;
  prevExamTitle?: string | null;
  nextExamTitle?: string | null;
  standaloneHref?: string | null;
  backHref?: string | null;
  folders?: Array<{ id: string; name: string }>;
  savedFolderId?: string;
  onSavedFolderChange?: (val: string) => void;
  note?: string;
  onNoteChange?: (val: string) => void;
  progressStatus?: string;
  onProgressChange?: (val: string) => void;
  onSaveDetails?: () => void;
}

const LEVEL_LABEL: Record<string, string> = {
  entrance_10: "Thi vào 10",
  university: "THPT Quốc Gia",
  global_success: "Global Success",
  ielts: "IELTS",
};

const WIDTH_MODES = [
  { id: "compact", label: "75%", maxWidth: 680 },
  { id: "standard", label: "100%", maxWidth: 860 },
  { id: "wide", label: "Rộng", maxWidth: 1040 },
] as const;

const GUEST_PREVIEW_PAGES = 2;

interface WebpPageSheetProps {
  url: string;
  alt: string;
  pageNum: number;
  totalPages: number;
  labelPrefix: string;
  tone?: "slate" | "emerald";
  eager?: boolean;
  darkReader?: boolean;
  sheetRef?: (el: HTMLDivElement | null) => void;
  withTopGap?: boolean;
}

function WebpPageSheet({
  url,
  alt,
  pageNum,
  totalPages,
  labelPrefix,
  tone = "slate",
  eager = false,
  darkReader = false,
  sheetRef,
}: WebpPageSheetProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [url]);

  const badgeTone =
    tone === "emerald"
      ? "border-emerald-200/80 bg-white/95 text-emerald-700"
      : "border-slate-200/80 bg-white/95 text-slate-500";

  return (
    <div
      data-page={pageNum}
      ref={sheetRef}
      className={`eh-paper-sheet relative overflow-hidden rounded-xl border transition-shadow duration-200 ${
        darkReader
          ? "border-slate-700/80 bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.65)] ring-1 ring-white/90"
          : "border-slate-200/90 bg-white"
      }`}
    >
      <span
        className={`pointer-events-none absolute right-3 top-2.5 z-10 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums shadow-2xs backdrop-blur-xs ${badgeTone}`}
      >
        {labelPrefix} {pageNum}/{totalPages}
      </span>

      {!loaded && (
        <div
          className="eh-skeleton flex aspect-[210/297] w-full flex-col items-center justify-center gap-2 text-slate-400"
        >
          <FileText className="h-5 w-5 opacity-45" />
          <span className="text-[11px] font-medium">
            Đang tải {labelPrefix.toLowerCase()} {pageNum}...
          </span>
        </div>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={url}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`block w-full h-auto select-none transition-opacity duration-150 ${
          loaded ? "opacity-100" : "pointer-events-none absolute inset-0 opacity-0"
        }`}
      />
    </div>
  );
}

export function StitchedDocReader({
  exam,
  isSaved = false,
  onToggleSave,
  onPrevExam,
  onNextExam,
  prevExamTitle,
  nextExamTitle,
  standaloneHref,
  backHref,
  folders,
  savedFolderId,
  onSavedFolderChange,
  note,
  onNoteChange,
  progressStatus,
  onProgressChange,
  onSaveDetails,
}: StitchedDocReaderProps) {
  const { authFetch, entitlements, profile, signInGoogle } = useAuth();
  const { showToast } = useToast();

  const isGuest = !profile;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  const [viewTab, setViewTab] = useState<ViewTab>("exam");
  const [widthIdx, setWidthIdx] = useState<number>(1);
  const [darkReader, setDarkReader] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [downloadBusy, setDownloadBusy] = useState<boolean>(false);
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);

  // Mobile Answer Comparison Drawer (Bottom Sheet on phones/tablets)
  const [mobileAnswerDrawerOpen, setMobileAnswerDrawerOpen] = useState<boolean>(false);
  const [guestPromptReason, setGuestPromptReason] = useState<string | null>(null);

  // Quick Answer Sheet (Phiếu tô đáp án A/B/C/D)
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [gradingMode, setGradingMode] = useState<boolean>(false);
  const [sheetState, setSheetState] = useState<SavedSheetState>({
    totalQuestions: exam.level === "university" ? 50 : 40,
    choices: {},
    verdicts: {},
  });

  // Study timer
  const defaultMinutes =
    exam.level === "university" ? 50 : exam.level === "global_success" ? 45 : 60;
  const [timerOpen, setTimerOpen] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultMinutes * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const attemptSyncTimerRef = useRef<number | null>(null);

  // Fallback PDF viewer states ONLY when rendered WebP pages don't exist yet
  const [fallbackExamUrl, setFallbackExamUrl] = useState<string | null>(null);
  const [fallbackExamBytes, setFallbackExamBytes] = useState<ArrayBuffer | null>(null);
  const [fallbackAnswerUrl, setFallbackAnswerUrl] = useState<string | null>(null);

  const hasWebpExam = Boolean(exam.examPageCount && exam.examPageCount > 0);
  const hasWebpAnswer = Boolean(exam.hasAnswer && exam.answerPageCount && exam.answerPageCount > 0);

  // Load saved Quick Answer Sheet from localStorage per exam
  useEffect(() => {
    setViewTab("exam");
    setCurrentPage(1);
    setTimerRunning(false);
    setSecondsLeft(defaultMinutes * 60);
    setFallbackExamUrl(null);
    setFallbackExamBytes(null);
    setFallbackAnswerUrl(null);
    setMobileAnswerDrawerOpen(false);
    pageRefs.current = [];

    const defaultQ: 40 | 50 = exam.level === "university" ? 50 : 40;
    try {
      const raw = window.localStorage.getItem(`enghub_exam_scores_v1_${exam.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedSheetState>;
        setSheetState({
          totalQuestions: parsed.totalQuestions === 50 ? 50 : 40,
          choices: parsed.choices && typeof parsed.choices === "object" ? parsed.choices : {},
          verdicts: parsed.verdicts && typeof parsed.verdicts === "object" ? parsed.verdicts : {},
        });
        return;
      }
    } catch {
      // ignore localStorage read issues
    }
    setSheetState({ totalQuestions: defaultQ, choices: {}, verdicts: {} });
  }, [exam.id, exam.level, defaultMinutes]);

  function persistSheetState(next: SavedSheetState) {
    setSheetState(next);
    try {
      window.localStorage.setItem(`enghub_exam_scores_v1_${exam.id}`, JSON.stringify(next));
    } catch {
      // ignore localStorage write errors
    }

    if (profile) {
      if (attemptSyncTimerRef.current) {
        window.clearTimeout(attemptSyncTimerRef.current);
      }
      attemptSyncTimerRef.current = window.setTimeout(() => {
        const ansCnt = Object.keys(next.choices).length;
        const corrCnt = Object.values(next.verdicts).filter((v) => v === "correct").length;
        const grdCnt = Object.keys(next.verdicts).length;
        void authFetch("/api/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save_attempt",
            examId: exam.id,
            examSlug: exam.slug,
            titleSnapshot: exam.title,
            totalQuestions: next.totalQuestions,
            answeredCount: ansCnt,
            correctCount: corrCnt,
            gradedCount: grdCnt,
            choices: next.choices,
            verdicts: next.verdicts,
          }),
        }).catch(() => undefined);
      }, 900);
    }
  }

  function handleSelectChoice(qNum: number, opt: ChoiceOption) {
    const current = sheetState.choices[qNum];
    const nextChoices = { ...sheetState.choices };
    if (current === opt) {
      delete nextChoices[qNum];
    } else {
      nextChoices[qNum] = opt;
    }
    persistSheetState({ ...sheetState, choices: nextChoices });
  }

  function handleToggleVerdict(qNum: number) {
    const current = sheetState.verdicts[qNum];
    const nextVerdicts = { ...sheetState.verdicts };
    if (!current) {
      nextVerdicts[qNum] = "correct";
    } else if (current === "correct") {
      nextVerdicts[qNum] = "wrong";
    } else {
      delete nextVerdicts[qNum];
    }
    persistSheetState({ ...sheetState, verdicts: nextVerdicts });
  }

  function handleResetSheet() {
    const defaultQ: 40 | 50 = sheetState.totalQuestions;
    persistSheetState({ totalQuestions: defaultQ, choices: {}, verdicts: {} });
    setGradingMode(false);
  }

  const answeredCount = Object.keys(sheetState.choices).length;
  const correctCount = Object.values(sheetState.verdicts).filter((v) => v === "correct").length;
  const gradedCount = Object.keys(sheetState.verdicts).length;
  const computedScore10 =
    gradedCount > 0
      ? ((correctCount / sheetState.totalQuestions) * 10).toFixed(2)
      : null;

  useEffect(() => {
    if (!timerRunning) return;
    const t = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [timerRunning]);

  useEffect(() => {
    function onFs() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Load fallback PDF only if this exam hasn't been converted to WebP yet
  useEffect(() => {
    if (hasWebpExam || isGuest) return;
    let cancelled = false;
    async function loadFallbackExam() {
      const res = await authFetch(`/api/exams/${exam.id}/preview`);
      if (cancelled) return;
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const data = await res.json();
        if (res.ok && data.url) setFallbackExamUrl(data.url);
      } else if (res.ok) {
        setFallbackExamBytes(await res.arrayBuffer());
      }
    }
    loadFallbackExam();
    return () => {
      cancelled = true;
    };
  }, [exam.id, hasWebpExam, isGuest, authFetch]);

  useEffect(() => {
    if (!exam.hasAnswer || hasWebpAnswer || isGuest) return;
    if (viewTab !== "answer" && viewTab !== "split" && viewTab !== "combined") return;
    if (fallbackAnswerUrl) return;
    let cancelled = false;
    async function loadFallbackAnswer() {
      const res = await authFetch(`/api/exams/${exam.id}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "answer", disposition: "inline" }),
      });
      const data = await res.json();
      if (!cancelled && res.ok && data.url) {
        setFallbackAnswerUrl(data.url);
      }
    }
    loadFallbackAnswer();
    return () => {
      cancelled = true;
    };
  }, [exam.id, exam.hasAnswer, hasWebpAnswer, isGuest, viewTab, fallbackAnswerUrl, authFetch]);

  const examUrls = useMemo(() => {
    if (!hasWebpExam || !exam.examPageCount) return [];
    return Array.from({ length: exam.examPageCount }, (_, i) => ({
      pageNum: i + 1,
      url: buildRenderedPageUrl(exam.id, "exam", i + 1, exam.pagesVersion),
    }));
  }, [exam.id, exam.examPageCount, exam.pagesVersion, hasWebpExam]);

  const visibleExamUrls = useMemo(() => {
    if (!isGuest) return examUrls;
    return examUrls.slice(0, GUEST_PREVIEW_PAGES);
  }, [examUrls, isGuest]);

  const hiddenGuestPageCount = Math.max(0, examUrls.length - visibleExamUrls.length);

  const answerUrls = useMemo(() => {
    if (!hasWebpAnswer || !exam.answerPageCount) return [];
    return Array.from({ length: exam.answerPageCount }, (_, i) => ({
      pageNum: i + 1,
      url: buildRenderedPageUrl(exam.id, "answer", i + 1, exam.pagesVersion),
    }));
  }, [exam.id, exam.answerPageCount, exam.pagesVersion, hasWebpAnswer]);

  // Track visible page via IntersectionObserver
  useEffect(() => {
    if (!hasWebpExam) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const p = Number(entry.target.getAttribute("data-page") || 0);
            if (p > 0) setCurrentPage(p);
          }
        }
      },
      { rootMargin: "-25% 0px -65% 0px", threshold: 0 },
    );

    for (const el of pageRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [visibleExamUrls, answerUrls, viewTab, hasWebpExam]);

  function scrollToPage(pageNum: number) {
    const maxP = viewTab === "answer" ? answerUrls.length : visibleExamUrls.length;
    const clamped = Math.max(1, Math.min(maxP || 1, pageNum));
    setCurrentPage(clamped);
    const el = pageRefs.current[clamped - 1];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function requireAuthAction(actionLabel: string): Promise<boolean> {
    if (!isGuest) return true;
    setGuestPromptReason(actionLabel);
    return false;
  }

  async function handleSelectViewTab(nextTab: ViewTab) {
    if (nextTab !== "exam" && isGuest) {
      await requireAuthAction("xem Đáp án & lời giải chi tiết");
      return;
    }
    setViewTab(nextTab);
  }

  async function handleDownloadPdf(kind: "exam" | "answer") {
    if (isGuest) {
      await requireAuthAction(kind === "answer" ? "tải file Đáp án PDF" : "tải file Đề thi PDF");
      return;
    }
    setDownloadBusy(true);
    try {
      const res = await authFetch(`/api/exams/${exam.id}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, disposition: "attachment" }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        showToast(data.error || "Không tạo được liên kết tải PDF.", "warning");
        return;
      }
      showToast(
        kind === "answer" ? "Đang tải xuống file Đáp án PDF..." : "Đang tải xuống file Đề thi PDF...",
        "success",
      );
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadBusy(false);
    }
  }

  async function handleDownloadZip() {
    if (isGuest) {
      await requireAuthAction("tải trọn bộ ZIP (Đề + Đáp án)");
      return;
    }
    setDownloadBusy(true);
    try {
      const res = await authFetch("/api/exams/bundle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examIds: [exam.id] }),
      });
      if (!res.ok) {
        showToast("Không tạo được file ZIP lúc này.", "warning");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${exam.slug}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đang tải trọn bộ (Đề + Đáp án) dạng ZIP.", "success");
    } finally {
      setDownloadBusy(false);
    }
  }

  async function toggleFullscreen() {
    const el = rootRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  }

  function handleReportBug() {
    const detail = window.prompt("Mô tả lỗi tài liệu (VD: mờ trang 2, thiếu đáp án):");
    if (detail && detail.trim()) {
      showToast("Cảm ơn bạn! Đã ghi nhận phản hồi để Admin kiểm tra.", "success");
    }
  }

  const widthMode = WIDTH_MODES[widthIdx] || WIDTH_MODES[1];
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const totalPagesActive =
    viewTab === "answer" ? answerUrls.length : examUrls.length;

  const canShowExtras = Boolean(
    folders &&
      (entitlements?.capabilities.personalNotes ||
        entitlements?.capabilities.progressTracking ||
        entitlements?.capabilities.maxFolders === null ||
        (entitlements?.capabilities.maxFolders ?? 0) > 0 ||
        profile?.role === "admin"),
  );

  return (
    <>
      {darkReader && !isFullscreen && (
        <div
          className="fixed inset-0 z-20 bg-slate-950/75 backdrop-blur-[1.5px] transition-opacity duration-200"
          onClick={() => setDarkReader(false)}
          title="Bấm ra ngoài vùng tối để tắt chế độ Tập trung"
        />
      )}
      <div
        ref={rootRef}
        className={`min-w-0 ${
          darkReader ? "relative z-30" : ""
        } ${
          isFullscreen ? "overflow-y-auto h-screen p-4" : ""
        } ${darkReader && isFullscreen ? "bg-slate-950" : ""}`}
      >
        {/* Document Header Card */}
        <div
          className={`mb-3 rounded-2xl border px-4 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors sm:px-5 ${
            darkReader
              ? "border-slate-800 bg-slate-900/95 text-slate-200"
              : "border-slate-200/90 bg-white"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                {backHref && (
                  <Link
                    href={backHref}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
                      darkReader
                        ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-blue-400"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:text-blue-600"
                    }`}
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Quay lại danh sách
                  </Link>
                )}
                <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/10">
                  {LEVEL_LABEL[exam.level] || "Đề thi"}
                </span>
                <span className={darkReader ? "text-slate-300" : "text-slate-600"}>{exam.sourceName}</span>
                {exam.examCode && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    {exam.examCode}
                  </span>
                )}
                {exam.year && <span className="tabular-nums">· {exam.year}</span>}
                {exam.examPageCount ? (
                  <span className="tabular-nums">· {exam.examPageCount} trang</span>
                ) : null}
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  · <Clock className="h-3 w-3" /> {defaultMinutes} phút
                </span>
              </div>

              <h1
                className={`mt-2 text-lg font-extrabold tracking-tight sm:text-[21px] sm:leading-snug ${
                  darkReader ? "text-white" : "text-slate-900"
                }`}
              >
                {exam.title}
              </h1>
            </div>

          {/* Primary Document Actions */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={downloadBusy}
              onClick={() => handleDownloadPdf("exam")}
              className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              Tải Đề PDF
            </button>

            {exam.hasAnswer && (
              <button
                type="button"
                disabled={downloadBusy}
                onClick={() => handleDownloadPdf("answer")}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                Tải Đáp án
              </button>
            )}

            {(exam.hasAnswer || exam.hasAudio) && (
              <button
                type="button"
                disabled={downloadBusy}
                onClick={handleDownloadZip}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
              >
                <FileArchive className="h-3.5 w-3.5 text-blue-600" />
                ZIP
              </button>
            )}

            {onToggleSave && (
              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    void requireAuthAction("lưu đề thi vào tủ sách cá nhân");
                    return;
                  }
                  onToggleSave();
                }}
                className={`eh-press inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  isSaved
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500 text-amber-500" : ""}`}
                />
                {isSaved ? "Đã lưu" : "Lưu"}
              </button>
            )}

            {standaloneHref && (
              <Link
                href={standaloneHref}
                title="Mở liên kết riêng của đề này"
                className="eh-press inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:border-blue-300 hover:text-blue-600"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {canShowExtras && onSaveDetails && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            {folders && onSavedFolderChange && (
              <select
                value={savedFolderId || ""}
                onChange={(e) => onSavedFolderChange(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs text-slate-700"
              >
                <option value="">Thư mục: Mặc định</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            {onProgressChange && (
              <select
                value={progressStatus || ""}
                onChange={(e) => onProgressChange(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs text-slate-700"
              >
                <option value="">Trạng thái: Chưa đánh dấu</option>
                <option value="todo">Chưa làm</option>
                <option value="done">Đã làm xong</option>
                <option value="review">Cần ôn lại</option>
              </select>
            )}
            {onNoteChange && (
              <div className="flex min-w-[200px] flex-1 gap-1.5">
                <input
                  type="text"
                  value={note || ""}
                  onChange={(e) => onNoteChange(e.target.value)}
                  placeholder="Ghi chú cá nhân cho đề này..."
                  className="h-8 flex-1 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={onSaveDetails}
                  className="eh-press rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Lưu ghi chú
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {exam.hasAudio && !isGuest && (
        <AudioBar examId={exam.id} canStreamFull canDownloadAudio />
      )}

      {/* Main Content Area: Stitched WebP Mode (Option B) OR PDF Fallback */}
      {hasWebpExam ? (
        <div
          className={`rounded-2xl border transition-colors ${
            darkReader
              ? "border-slate-800 bg-[#0f172a]"
              : "border-slate-200/90 bg-[#eef2f7]"
          }`}
        >
          {/* Sticky Reading Toolbar */}
          <div
            className={`sticky top-[60px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b px-3.5 py-2 backdrop-blur-md transition-colors ${
              darkReader
                ? "border-slate-800 bg-slate-900/95 text-slate-200"
                : "border-slate-200/80 bg-white/95 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.1)]"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex flex-wrap items-center rounded-xl p-1 ${
                  darkReader ? "bg-slate-800" : "bg-slate-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleSelectViewTab("exam")}
                  className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    viewTab === "exam"
                      ? darkReader
                        ? "bg-slate-700 text-white shadow-xs"
                        : "bg-white text-blue-700 shadow-xs"
                      : darkReader
                        ? "text-slate-300 hover:text-white"
                        : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Đề thi
                </button>

                {exam.hasAnswer && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSelectViewTab("answer")}
                      className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        viewTab === "answer"
                          ? darkReader
                            ? "bg-emerald-900/70 text-emerald-300 shadow-xs"
                            : "bg-white text-emerald-700 shadow-xs"
                          : darkReader
                            ? "text-slate-300 hover:text-white"
                            : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {isGuest ? <Lock className="h-3 w-3" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                      Đáp án
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSelectViewTab("combined")}
                      className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        viewTab === "combined"
                          ? darkReader
                            ? "bg-slate-700 text-white shadow-xs"
                            : "bg-white text-blue-700 shadow-xs"
                          : darkReader
                            ? "text-slate-300 hover:text-white"
                            : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Đề + Đáp án</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSelectViewTab("split")}
                      className={`eh-press hidden md:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        viewTab === "split"
                          ? darkReader
                            ? "bg-slate-700 text-white shadow-xs"
                            : "bg-white text-blue-700 shadow-xs"
                          : darkReader
                            ? "text-slate-300 hover:text-white"
                            : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Song song
                    </button>
                  </>
                )}
              </div>

              {viewTab !== "split" && totalPagesActive > 0 && (
                <div
                  className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 text-xs ${
                    darkReader
                      ? "border-slate-700 bg-slate-800 text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => scrollToPage(currentPage - 1)}
                    className="rounded p-0.5 hover:bg-slate-200/50 disabled:opacity-35"
                    title="Trang trước"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1 font-medium tabular-nums">
                    Trang <strong>{currentPage}</strong> / {totalPagesActive}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= (isGuest ? visibleExamUrls.length : totalPagesActive)}
                    onClick={() => scrollToPage(currentPage + 1)}
                    className="rounded p-0.5 hover:bg-slate-200/50 disabled:opacity-35"
                    title="Trang sau"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              {/* Quick Answer Sheet Toggle */}
              <button
                type="button"
                onClick={() => setSheetOpen((v) => !v)}
                className={`eh-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                  sheetOpen
                    ? "border-blue-600 bg-blue-600 text-white"
                    : darkReader
                      ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Phiếu trả lời
                {computedScore10 ? (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 font-bold text-emerald-600 dark:text-emerald-300">
                    {computedScore10}đ
                  </span>
                ) : answeredCount > 0 ? (
                  <span className="tabular-nums opacity-75">
                    ({answeredCount}/{sheetState.totalQuestions})
                  </span>
                ) : null}
              </button>

              {/* Reading tools are tucked away so the first screen stays simple */}
              <button
                type="button"
                onClick={() => setToolsOpen((v) => !v)}
                aria-expanded={toolsOpen}
                title="Bấm giờ làm bài, đọc nền tối, phóng to chữ, toàn màn hình"
                className={`eh-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                  darkReader
                    ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Công cụ đọc</span>
                <ChevronRight
                  className={`h-3.5 w-3.5 transition-transform ${toolsOpen ? "rotate-90" : ""}`}
                />
              </button>
            </div>

            {/* Right Reading Controls */}
            <div
              className={`${toolsOpen ? "flex" : "hidden"} w-full flex-wrap items-center justify-end gap-1.5`}
            >
              {viewTab !== "split" && (
                <div
                  className={`flex items-center gap-0.5 rounded-lg border p-0.5 ${
                    darkReader
                      ? "border-slate-700 bg-slate-800"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <button
                    type="button"
                    disabled={widthIdx <= 0}
                    onClick={() => setWidthIdx((i) => Math.max(0, i - 1))}
                    className={`rounded p-1 disabled:opacity-35 ${
                      darkReader
                        ? "text-slate-300 hover:bg-slate-700"
                        : "text-slate-600 hover:bg-white"
                    }`}
                    title="Thu gọn"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className={`min-w-9 text-center text-[11px] font-bold tabular-nums ${
                      darkReader ? "text-slate-200" : "text-slate-700"
                    }`}
                  >
                    {widthMode.label}
                  </span>
                  <button
                    type="button"
                    disabled={widthIdx >= WIDTH_MODES.length - 1}
                    onClick={() => setWidthIdx((i) => Math.min(WIDTH_MODES.length - 1, i + 1))}
                    className={`rounded p-1 disabled:opacity-35 ${
                      darkReader
                        ? "text-slate-300 hover:bg-slate-700"
                        : "text-slate-600 hover:bg-white"
                    }`}
                    title="Mở rộng"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Countdown Timer */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTimerOpen((v) => !v)}
                  className={`eh-press inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold ${
                    timerRunning
                      ? "border-blue-400 bg-blue-50 text-blue-700"
                      : darkReader
                        ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                  title="Đồng hồ bấm giờ làm bài"
                >
                  <Timer className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">
                    {timerOpen || timerRunning ? `${mins}:${secs}` : "Bấm giờ"}
                  </span>
                </button>
                {timerOpen && (
                  <div
                    className={`eh-pop-in flex items-center gap-1 rounded-lg border p-1 ${
                      darkReader ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setTimerRunning((v) => !v)}
                      className="rounded bg-blue-600 p-1 text-white hover:bg-blue-700"
                    >
                      {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimerRunning(false);
                        setSecondsLeft(defaultMinutes * 60);
                      }}
                      className={`rounded p-1 ${
                        darkReader
                          ? "text-slate-300 hover:bg-slate-700"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDarkReader((v) => !v)}
                className={`eh-press inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${
                  darkReader
                    ? "border-amber-400 bg-amber-500 text-slate-950 font-bold"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title="Chế độ tập trung: làm tối vùng xung quanh để tờ đề thi sáng rõ nổi bật"
              >
                {darkReader ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span className="hidden md:inline">{darkReader ? "Tắt tập trung" : "Chế độ tập trung"}</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className={`eh-press rounded-lg border p-1.5 ${
                  darkReader
                    ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleReportBug}
                className={`eh-press rounded-lg border p-1.5 ${
                  darkReader
                    ? "border-slate-700 bg-slate-800 text-slate-300 hover:border-red-500/60 hover:text-red-300"
                    : "border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                }`}
                title="Báo lỗi đề thi"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Collapsible Quick Answer Sheet (Phiếu trả lời A/B/C/D) */}
          {sheetOpen && (
            <div
              className={`border-b px-4 py-3.5 ${
                darkReader
                  ? "border-slate-800 bg-slate-900/90 text-slate-200"
                  : "border-slate-200/80 bg-blue-50/40 text-slate-800"
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                    Phiếu tô đáp án nhanh
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold text-slate-700">
                    {([40, 50] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() =>
                          persistSheetState({ ...sheetState, totalQuestions: cnt })
                        }
                        className={`rounded-md px-2 py-0.5 ${
                          sheetState.totalQuestions === cnt
                            ? "bg-blue-600 text-white"
                            : "hover:bg-slate-100"
                        }`}
                      >
                        {cnt} câu
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setGradingMode((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      gradingMode
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    }`}
                  >
                    {gradingMode ? "Đang chấm Đúng/Sai (bấm vào câu)" : "Tự chấm Đúng/Sai"}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold">
                    Đã chọn: <strong>{answeredCount}</strong>/{sheetState.totalQuestions}
                  </span>
                  {gradedCount > 0 && (
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1 font-extrabold text-emerald-800">
                      Điểm: {computedScore10}/10 ({correctCount} đúng)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleResetSheet}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Xóa phiếu
                  </button>
                </div>
              </div>

              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
                {Array.from({ length: sheetState.totalQuestions }, (_, idx) => {
                  const qNum = idx + 1;
                  const picked = sheetState.choices[qNum];
                  const verdict = sheetState.verdicts[qNum];
                  return (
                    <div
                      key={qNum}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1 text-xs ${
                        verdict === "correct"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : verdict === "wrong"
                            ? "border-rose-300 bg-rose-50 text-rose-900"
                            : darkReader
                              ? "border-slate-700 bg-slate-800"
                              : "border-slate-200 bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => gradingMode && handleToggleVerdict(qNum)}
                        title={
                          gradingMode
                            ? "Bấm để đánh dấu Đúng / Sai"
                            : "Bật 'Tự chấm Đúng/Sai' để chấm điểm"
                        }
                        className="min-w-7 text-left font-bold tabular-nums"
                      >
                        {qNum}.
                      </button>
                      <div className="flex items-center gap-0.5">
                        {(["A", "B", "C", "D"] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleSelectChoice(qNum, opt)}
                            className={`h-5 w-5 rounded text-[11px] font-bold transition-colors ${
                              picked === opt
                                ? "bg-blue-600 text-white"
                                : darkReader
                                  ? "text-slate-300 hover:bg-slate-700"
                                  : "text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                        {gradingMode && (
                          <button
                            type="button"
                            onClick={() => handleToggleVerdict(qNum)}
                            className={`ml-1 flex h-5 w-5 items-center justify-center rounded border text-[10px] font-bold ${
                              verdict === "correct"
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : verdict === "wrong"
                                  ? "border-rose-600 bg-rose-600 text-white"
                                  : "border-slate-300 bg-slate-50 text-slate-500"
                            }`}
                            title="Đánh dấu Đúng (✓) hoặc Sai (✕)"
                          >
                            {verdict === "correct" ? (
                              <Check className="h-3 w-3" />
                            ) : verdict === "wrong" ? (
                              <X className="h-3 w-3" />
                            ) : (
                              "?"
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Document Body */}
          <div key={exam.id} className="eh-doc-swap p-3 sm:p-5">
            {viewTab === "split" && exam.hasAnswer && !isGuest ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3">
                  <div
                    className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                      darkReader
                        ? "border-slate-800 bg-slate-900 text-blue-300"
                        : "border-slate-200/90 bg-white text-blue-800 shadow-2xs"
                    }`}
                  >
                    Đề thi ({examUrls.length} trang)
                  </div>
                  <div className="space-y-3">
                    {examUrls.map((item) => (
                      <WebpPageSheet
                        key={`${exam.id}-split-e-${item.pageNum}`}
                        url={item.url}
                        alt={`${exam.title} - Trang ${item.pageNum}`}
                        pageNum={item.pageNum}
                        totalPages={examUrls.length}
                        labelPrefix="Đề"
                        eager={item.pageNum <= 2}
                        darkReader={darkReader}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div
                    className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                      darkReader
                        ? "border-emerald-900/60 bg-slate-900 text-emerald-300"
                        : "border-emerald-200/90 bg-emerald-50/90 text-emerald-800 shadow-2xs"
                    }`}
                  >
                    Đáp án &amp; Lời giải chi tiết
                  </div>
                  {hasWebpAnswer ? (
                    <div className="space-y-3">
                      {answerUrls.map((item) => (
                        <WebpPageSheet
                          key={`${exam.id}-split-a-${item.pageNum}`}
                          url={item.url}
                          alt={`${exam.title} - Đáp án trang ${item.pageNum}`}
                          pageNum={item.pageNum}
                          totalPages={answerUrls.length}
                          labelPrefix="Đáp án"
                          tone="emerald"
                          eager={item.pageNum <= 2}
                          darkReader={darkReader}
                        />
                      ))}
                    </div>
                  ) : (
                    <PdfViewer
                      sourceUrl={fallbackAnswerUrl}
                      darkModeAllowed
                      cleanPrintAllowed
                      defaultTimerMinutes={defaultMinutes}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div
                style={{ maxWidth: `${widthMode.maxWidth}px` }}
                className="mx-auto space-y-5"
              >
                {(viewTab === "exam" || viewTab === "combined") && (
                  <div className="space-y-3.5">
                    {visibleExamUrls.map((item, idx) => (
                      <WebpPageSheet
                        key={`${exam.id}-e-${item.pageNum}`}
                        url={item.url}
                        alt={`${exam.title} - Trang ${item.pageNum}`}
                        pageNum={item.pageNum}
                        totalPages={examUrls.length}
                        labelPrefix="Trang"
                        eager={idx <= 1}
                        darkReader={darkReader}
                        sheetRef={(el) => {
                          pageRefs.current[idx] = el;
                        }}
                      />
                    ))}

                    {/* Guest 2-Page Preview Gate Card */}
                    {isGuest && (
                      <div className="rounded-2xl border-2 border-blue-200 bg-gradient-to-b from-white to-blue-50/80 p-6 text-center shadow-sm">
                        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xs">
                          <Lock className="h-5 w-5" />
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                          {hiddenGuestPageCount > 0
                            ? `Đăng nhập miễn phí để đọc tiếp ${hiddenGuestPageCount} trang còn lại & xem Đáp án`
                            : "Đăng nhập miễn phí để xem Đáp án chi tiết & tải PDF"}
                        </h3>
                        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
                          Bạn đang xem trước {visibleExamUrls.length} trang đầu của đề thi. Đăng nhập 1 chạm bằng Google để mở khóa toàn bộ đề, đáp án chi tiết và tải PDF không giới hạn.
                        </p>
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void signInGoogle()}
                            className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                          >
                            <LogIn className="h-4 w-4" />
                            Đăng nhập Google miễn phí (1 chạm)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(viewTab === "answer" || viewTab === "combined") && exam.hasAnswer && !isGuest && (
                  <div className="space-y-3.5">
                    <div
                      className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${
                        darkReader
                          ? "border-emerald-900/60 bg-slate-900 text-emerald-300"
                          : "border-emerald-200/90 bg-emerald-50/90 text-emerald-800 shadow-2xs"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
                        <FileCheck2 className="h-4 w-4" />
                        Đáp án &amp; Lời giải chi tiết
                      </span>
                      {hasWebpAnswer && (
                        <span className="text-[11px] font-semibold tabular-nums">
                          {answerUrls.length} trang
                        </span>
                      )}
                    </div>

                    {hasWebpAnswer ? (
                      <div className="space-y-3.5">
                        {answerUrls.map((item, idx) => (
                          <WebpPageSheet
                            key={`${exam.id}-a-${item.pageNum}`}
                            url={item.url}
                            alt={`${exam.title} - Đáp án trang ${item.pageNum}`}
                            pageNum={item.pageNum}
                            totalPages={answerUrls.length}
                            labelPrefix="Đáp án"
                            tone="emerald"
                            eager={idx <= 1}
                            darkReader={darkReader}
                            sheetRef={(el) => {
                              if (viewTab === "answer") pageRefs.current[idx] = el;
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <PdfViewer
                        sourceUrl={fallbackAnswerUrl}
                        darkModeAllowed
                        cleanPrintAllowed
                        defaultTimerMinutes={defaultMinutes}
                      />
                    )}
                  </div>
                )}

                {/* Bottom Prev / Next Bar */}
                {(onPrevExam || onNextExam) && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                      darkReader
                        ? "border-slate-800 bg-slate-900"
                        : "border-slate-200/90 bg-white shadow-2xs"
                    }`}
                  >
                    {onPrevExam ? (
                      <button
                        type="button"
                        onClick={onPrevExam}
                        title={prevExamTitle || undefined}
                        className={`eh-press inline-flex max-w-[44%] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          darkReader
                            ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-blue-500"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                        }`}
                      >
                        <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{prevExamTitle || "Đề trước"}</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                      className={`eh-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        darkReader
                          ? "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      Lên đầu
                    </button>

                    {onNextExam ? (
                      <button
                        type="button"
                        onClick={onNextExam}
                        title={nextExamTitle || undefined}
                        className="eh-press inline-flex max-w-[44%] items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <span className="truncate">{nextExamTitle || "Đề tiếp theo"}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Graceful fallback for any unconverted exam */
        <PdfViewer
          sourceUrl={
            viewTab === "answer" ? fallbackAnswerUrl : fallbackExamUrl
          }
          sourceBytes={viewTab === "exam" ? fallbackExamBytes : null}
          darkModeAllowed
          cleanPrintAllowed
          defaultTimerMinutes={defaultMinutes}
          onReportClick={handleReportBug}
          quickTabSlot={
            exam.hasAnswer ? (
              <div className="inline-flex items-center rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewTab("exam")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    viewTab === "exam" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"
                  }`}
                >
                  Đề thi
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelectViewTab("answer")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    viewTab === "answer" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600"
                  }`}
                >
                  Đáp án
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {/* Mobile Floating Button + Bottom Sheet for Answer Comparison */}
      {exam.hasAnswer && hasWebpAnswer && !isGuest && viewTab === "exam" && (
        <>
          <div className="fixed bottom-4 left-4 z-30 md:hidden">
            <button
              type="button"
              onClick={() => setMobileAnswerDrawerOpen((v) => !v)}
              className="eh-press inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/25 hover:bg-emerald-700"
            >
              <FileCheck2 className="h-4 w-4" />
              {mobileAnswerDrawerOpen ? "Đóng ngăn Đáp án" : "Đối chiếu Đáp án"}
            </button>
          </div>

          {mobileAnswerDrawerOpen && (
            <div className="fixed inset-x-0 bottom-0 z-40 flex h-[52vh] flex-col rounded-t-2xl border-t-2 border-emerald-500 bg-white shadow-2xl md:hidden">
              <div className="flex items-center justify-between border-b border-slate-200 bg-emerald-50/90 px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                  Đáp án đối chiếu ({answerUrls.length} trang) — Cuộn đề phía trên, xem đáp án phía dưới
                </span>
                <button
                  type="button"
                  onClick={() => setMobileAnswerDrawerOpen(false)}
                  className="rounded-lg border border-emerald-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                  aria-label="Đóng ngăn đáp án"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-100 p-3">
                {answerUrls.map((item) => (
                  <WebpPageSheet
                    key={`${exam.id}-mob-a-${item.pageNum}`}
                    url={item.url}
                    alt={`${exam.title} - Đáp án trang ${item.pageNum}`}
                    pageNum={item.pageNum}
                    totalPages={answerUrls.length}
                    labelPrefix="Đáp án"
                    tone="emerald"
                    eager={item.pageNum === 1}
                    darkReader={darkReader}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Guest Sign-In Confirmation Modal */}
      {guestPromptReason && isGuest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          onClick={() => setGuestPromptReason(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Đăng nhập miễn phí để mở khóa"
            className="eh-pop-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xs">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
              Đăng nhập miễn phí để {guestPromptReason}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Tài khoản Google trên EngHub hoàn toàn miễn phí, mở khóa ngay toàn bộ trang đề thi, đáp án chi tiết, file nghe và tải PDF/ZIP.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => {
                  setGuestPromptReason(null);
                  void signInGoogle();
                }}
                className="eh-press inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                <LogIn className="h-4 w-4" />
                Đăng nhập bằng Google
              </button>
              <button
                type="button"
                onClick={() => setGuestPromptReason(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Để sau
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
