"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  Columns2,
  Crown,
  Download,
  FileArchive,
  FileCheck2,
  FileText,
  Lock,
  Unlock,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PdfViewer } from "@/components/PdfViewer";
import { AudioBar } from "@/components/AudioBar";
import { useToast } from "@/components/ToastProvider";

interface ExamDetail {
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
  isOfficial: boolean;
  hasAnswer: boolean;
  hasAudio: boolean;
  pageCount: number | null;
}

export default function DocumentPage() {
  const params = useParams<{ id: string }>();
  const idOrSlug = params?.id || "";
  const router = useRouter();
  const {
    loading: authLoading,
    profile,
    entitlements,
    authFetch,
    refreshProfile,
    setSavedLocal,
  } = useAuth();
  const { showToast } = useToast();

  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [folders, setFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [savedFolderId, setSavedFolderId] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [progressStatus, setProgressStatus] = useState<string>("");
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<"exam" | "answer">("exam");
  const [splitView, setSplitView] = useState<boolean>(false);
  const [splitUpsellOpen, setSplitUpsellOpen] = useState<boolean>(false);

  const [examFullUrl, setExamFullUrl] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<ArrayBuffer | null>(null);
  const [previewTotalPages, setPreviewTotalPages] = useState<number | null>(null);
  const [answerInlineUrl, setAnswerInlineUrl] = useState<string | null>(null);

  const [unlockBusy, setUnlockBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !profile) {
      router.replace("/login");
    }
  }, [authLoading, profile, router]);

  const loadMetadata = useCallback(async () => {
    if (!profile || !idOrSlug) return;
    const res = await authFetch(`/api/exams/${encodeURIComponent(idOrSlug)}`);
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Không tìm thấy tài liệu.");
      return;
    }
    setExam(data.exam);
    setIsUnlocked(Boolean(data.isUnlocked));
    setFolders(data.folders || []);
    if (data.saved) {
      setIsSaved(true);
      setSavedFolderId(data.saved.folderId || "");
      setNote(data.saved.note || "");
      setProgressStatus(data.saved.progressStatus || "");
    }

    // Track in localStorage for Sidebar "Đề vừa xem gần đây"
    try {
      const raw = localStorage.getItem("enghub_recent_exams");
      const list: Array<{ id: string; slug: string; title: string }> = raw ? JSON.parse(raw) : [];
      const next = [
        { id: data.exam.id, slug: data.exam.slug, title: data.exam.title },
        ...list.filter((x) => x.id !== data.exam.id),
      ].slice(0, 6);
      localStorage.setItem("enghub_recent_exams", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [profile, idOrSlug, authFetch]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const loadExamPdf = useCallback(async () => {
    if (!exam || !profile) return;
    setErrorMsg(null);
    const res = await authFetch(`/api/exams/${exam.id}/preview`);
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Không thể mở đề thi.");
        return;
      }
      setExamFullUrl(data.url);
      setPreviewBytes(null);
      setPreviewTotalPages(data.totalPages || null);
    } else if (res.ok) {
      const total = Number(res.headers.get("x-total-pages") || 0) || null;
      const buf = await res.arrayBuffer();
      setPreviewBytes(buf);
      setExamFullUrl(null);
      setPreviewTotalPages(total);
    } else {
      setErrorMsg("Không tải được bản xem trước PDF.");
    }
  }, [exam, profile, authFetch]);

  useEffect(() => {
    loadExamPdf();
  }, [loadExamPdf]);

  const isPaidOrAdmin = Boolean(profile?.role === "admin" || entitlements?.isPaidActive);
  const canViewFull = isPaidOrAdmin || isUnlocked;

  const canViewAnswerInline = Boolean(
    profile?.role === "admin" || entitlements?.capabilities.viewAnswerInline || isUnlocked,
  );
  const canDownloadAnswerPdf = Boolean(
    profile?.role === "admin" || entitlements?.capabilities.downloadAnswerPdf,
  );
  const canStreamFullAudio = Boolean(
    profile?.role === "admin" || entitlements?.capabilities.streamAudioFull || isUnlocked,
  );
  const canDownloadAudioMp3 = Boolean(
    profile?.role === "admin" || entitlements?.capabilities.downloadAudioMp3,
  );
  const canSplitView = Boolean(
    profile?.role === "admin" || entitlements?.capabilities.splitView,
  );
  const canBundle = Boolean(
    profile?.role === "admin" || (entitlements?.capabilities.zipBundleLimit ?? 0) > 0,
  );

  useEffect(() => {
    async function loadAnswerInline() {
      if (!exam || !exam.hasAnswer) return;
      if (!canViewAnswerInline) return;
      if (activeTab !== "answer" && !splitView) return;
      if (answerInlineUrl) return;

      const res = await authFetch(`/api/exams/${exam.id}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "answer", disposition: "inline" }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        setAnswerInlineUrl(data.url);
      }
    }
    loadAnswerInline();
  }, [exam, activeTab, splitView, canViewAnswerInline, answerInlineUrl, authFetch]);

  async function handleUnlockOrDownload(
    kind: "exam" | "answer",
    disposition: "inline" | "attachment",
  ) {
    if (!exam) return;
    setUnlockBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/exams/${exam.id}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, disposition }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg =
          data.code === "FREE_QUOTA_EXHAUSTED"
            ? "Bạn đã dùng hết 10 lượt mở khóa miễn phí. Vui lòng nâng cấp gói từ 49k."
            : data.error || "Không thể thực hiện thao tác.";
        setErrorMsg(msg);
        showToast(msg, "warning");
        return;
      }
      setIsUnlocked(true);
      await refreshProfile();
      if (data.newlyUnlocked && !isPaidOrAdmin) {
        showToast("Đã trừ 1 lượt miễn phí và mở khóa đề thành công!", "success");
      } else if (disposition === "attachment") {
        showToast("Đang tải xuống file PDF gốc...", "success");
      }
      if (disposition === "attachment" && data.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
      } else {
        await loadExamPdf();
      }
    } finally {
      setUnlockBusy(false);
    }
  }

  async function handleSaveLibrary() {
    if (!exam) return;
    const payload: Record<string, unknown> = {
      action: "save_exam",
      examId: exam.id,
      titleSnapshot: exam.title,
      folderId: savedFolderId || null,
    };
    if (entitlements?.capabilities.personalNotes || profile?.role === "admin") {
      payload.note = note;
    }
    if (entitlements?.capabilities.progressTracking || profile?.role === "admin") {
      payload.progressStatus = progressStatus || null;
    }
    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Không lưu được vào thư viện.", "warning");
    } else {
      setIsSaved(true);
      setSavedLocal(exam.id, true);
      showToast("Đã lưu tài liệu vào Thư viện của bạn.", "success");
    }
  }

  async function handleZipCombo() {
    if (!exam) return;
    setUnlockBusy(true);
    try {
      const res = await authFetch("/api/exams/bundle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examIds: [exam.id] }),
      });
      if (!res.ok) {
        showToast("Cần gói Pro (129k) trở lên để tải Combo ZIP.", "warning");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${exam.slug}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đang tải gói Combo ZIP (Đề + Đáp án + Audio).", "success");
    } finally {
      setUnlockBusy(false);
    }
  }

  function handleReportBug() {
    const detail = window.prompt("Mô tả lỗi tài liệu (VD: mờ trang 2, thiếu đáp án):");
    if (detail && detail.trim()) {
      showToast("Cảm ơn bạn! Đã ghi nhận báo lỗi để Admin kiểm tra.", "success");
    }
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang tải tài liệu...
      </div>
    );
  }

  const defaultMinutes =
    exam?.level === "university" ? 50 : exam?.level === "global_success" ? 45 : 60;

  const segmentedControl = exam ? (
    <div className="inline-flex items-center rounded-xl bg-slate-100 p-1">
      <button
        type="button"
        onClick={() => {
          setSplitView(false);
          setActiveTab("exam");
        }}
        className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
          !splitView && activeTab === "exam"
            ? "bg-white text-blue-700 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <FileText className="h-3.5 w-3.5" />
        Đề thi
      </button>

      {exam.hasAnswer && (
        <button
          type="button"
          onClick={() => {
            setSplitView(false);
            setActiveTab("answer");
          }}
          className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            !splitView && activeTab === "answer"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileCheck2 className="h-3.5 w-3.5" />
          Đáp án
        </button>
      )}

      {exam.hasAnswer && (
        <button
          type="button"
          onClick={() => {
            if (canSplitView) setSplitView((v) => !v);
            else setSplitUpsellOpen(true);
          }}
          className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            splitView
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Columns2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Song song</span>
          {!canSplitView && <Lock className="h-3 w-3 text-amber-600" />}
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-4 sm:px-6">
        {exam ? (
          <>
            {/* Compact Single-Row Header (pushes PDF content up by >120px) */}
            <div className="mb-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Link
                    href="/"
                    title="Quay lại kho đề"
                    className="eh-press flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-[#f8fafc] text-slate-600 hover:border-blue-300 hover:text-blue-600"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span>{exam.sourceName}</span>
                      {exam.examCode && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                          {exam.examCode}
                        </span>
                      )}
                      {exam.year && <span>• {exam.year}</span>}
                    </div>
                    <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                      {exam.title}
                    </h1>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={unlockBusy}
                    onClick={() => handleUnlockOrDownload("exam", "attachment")}
                    className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
                  >
                    {canViewFull ? <Download className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    {canViewFull ? "Tải Đề PDF" : "Mở khóa & Tải PDF (1 lượt)"}
                  </button>

                  {exam.hasAnswer &&
                    (canDownloadAnswerPdf ? (
                      <button
                        type="button"
                        disabled={unlockBusy}
                        onClick={() => handleUnlockOrDownload("answer", "attachment")}
                        className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"
                      >
                        <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                        Tải Đáp án
                      </button>
                    ) : (
                      <Link
                        href="/pricing"
                        className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50"
                      >
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                        Tải Đáp án (Focus)
                      </Link>
                    ))}

                  {canBundle && (exam.hasAnswer || exam.hasAudio) && (
                    <button
                      type="button"
                      disabled={unlockBusy}
                      onClick={handleZipCombo}
                      className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <FileArchive className="h-3.5 w-3.5" />
                      Tải trọn bộ
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveLibrary}
                    className={`eh-press inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                      isSaved
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500 text-amber-500" : ""}`} />
                    {isSaved ? "Đã lưu" : "Lưu"}
                  </button>
                </div>
              </div>

              {/* Optional compact folder / note / progress strip only for users with those perks */}
              {(entitlements?.capabilities.personalNotes ||
                entitlements?.capabilities.progressTracking ||
                entitlements?.capabilities.maxFolders === null ||
                (entitlements?.capabilities.maxFolders ?? 0) > 0 ||
                profile.role === "admin") && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                  {(entitlements?.capabilities.maxFolders === null ||
                    (entitlements?.capabilities.maxFolders ?? 0) > 0 ||
                    profile.role === "admin") && (
                    <select
                      value={savedFolderId}
                      onChange={(e) => setSavedFolderId(e.target.value)}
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

                  {(entitlements?.capabilities.progressTracking || profile.role === "admin") && (
                    <select
                      value={progressStatus}
                      onChange={(e) => setProgressStatus(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs text-slate-700"
                    >
                      <option value="">Trạng thái: Chưa đánh dấu</option>
                      <option value="todo">Chưa làm</option>
                      <option value="done">Đã làm xong</option>
                      <option value="review">Cần ôn lại</option>
                    </select>
                  )}

                  {(entitlements?.capabilities.personalNotes || profile.role === "admin") && (
                    <div className="flex flex-1 min-w-[200px] gap-1.5">
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ghi chú cá nhân cho đề này..."
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={handleSaveLibrary}
                        className="eh-press rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Lưu
                      </button>
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {errorMsg}
                </div>
              )}
            </div>

            {exam.hasAudio && (
              <AudioBar
                examId={exam.id}
                canStreamFull={canStreamFullAudio}
                canDownloadAudio={canDownloadAudioMp3}
              />
            )}

            {splitView && exam.hasAnswer ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <PdfViewer
                  sourceUrl={examFullUrl}
                  sourceBytes={previewBytes}
                  isTruncatedPreview={!examFullUrl && Boolean(previewBytes)}
                  totalPagesKnown={previewTotalPages}
                  freeRemaining={entitlements?.freeDownloadsRemaining ?? 0}
                  darkModeAllowed={entitlements?.capabilities.darkReader}
                  cleanPrintAllowed={entitlements?.capabilities.cleanPrint}
                  defaultTimerMinutes={defaultMinutes}
                  quickTabSlot={segmentedControl}
                  onUnlockClick={() => handleUnlockOrDownload("exam", "inline")}
                  onReportClick={handleReportBug}
                  onDarkUpgradeHint={() =>
                    showToast("Chế độ Đọc tối mở khóa từ gói Focus (79k).", "info")
                  }
                  unlockBusy={unlockBusy}
                />
                {canViewAnswerInline ? (
                  <PdfViewer
                    sourceUrl={answerInlineUrl}
                    darkModeAllowed={entitlements?.capabilities.darkReader}
                    cleanPrintAllowed={canDownloadAnswerPdf && entitlements?.capabilities.cleanPrint}
                    defaultTimerMinutes={defaultMinutes}
                    onDarkUpgradeHint={() =>
                      showToast("Chế độ Đọc tối mở khóa từ gói Focus (79k).", "info")
                    }
                    protectFromContextMenu={!canDownloadAnswerPdf}
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <Lock className="mx-auto h-8 w-8 text-amber-600" />
                    <p className="mt-3 text-sm font-bold text-slate-900">
                      Cần mở khóa đề hoặc gói Starter (49k)+ để xem đáp án
                    </p>
                  </div>
                )}
              </div>
            ) : activeTab === "exam" ? (
              <PdfViewer
                sourceUrl={examFullUrl}
                sourceBytes={previewBytes}
                isTruncatedPreview={!examFullUrl && Boolean(previewBytes)}
                totalPagesKnown={previewTotalPages}
                freeRemaining={entitlements?.freeDownloadsRemaining ?? 0}
                darkModeAllowed={entitlements?.capabilities.darkReader}
                cleanPrintAllowed={entitlements?.capabilities.cleanPrint}
                defaultTimerMinutes={defaultMinutes}
                quickTabSlot={segmentedControl}
                onUnlockClick={() => handleUnlockOrDownload("exam", "inline")}
                onReportClick={handleReportBug}
                onDarkUpgradeHint={() =>
                  showToast("Chế độ Đọc tối mở khóa từ gói Focus (79k).", "info")
                }
                unlockBusy={unlockBusy}
              />
            ) : canViewAnswerInline ? (
              <PdfViewer
                sourceUrl={answerInlineUrl}
                darkModeAllowed={entitlements?.capabilities.darkReader}
                cleanPrintAllowed={canDownloadAnswerPdf && entitlements?.capabilities.cleanPrint}
                defaultTimerMinutes={defaultMinutes}
                quickTabSlot={segmentedControl}
                onReportClick={handleReportBug}
                onDarkUpgradeHint={() =>
                  showToast("Chế độ Đọc tối mở khóa từ gói Focus (79k).", "info")
                }
                protectFromContextMenu={!canDownloadAnswerPdf}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <div className="mb-4 flex justify-center">{segmentedControl}</div>
                <Lock className="mx-auto h-8 w-8 text-amber-600" />
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  Đáp án chi tiết đang được khóa
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Dùng 1 lượt mở khóa đề miễn phí hoặc nâng cấp gói Starter (49k) để xem đáp án trực tuyến, và gói Focus (79k)+ để tải file đáp án PDF về máy.
                </p>
                <Link
                  href="/pricing"
                  className="eh-press mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Xem bảng giá nâng cấp
                </Link>
              </div>
            )}
          </>
        ) : errorMsg ? (
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center text-sm text-red-700">
            {errorMsg}
          </div>
        ) : (
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
        )}
      </main>

      <Footer />

      {/* Split-View Pro Feature Modal */}
      {splitUpsellOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="eh-pop-in relative w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setSplitUpsellOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Columns2 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              Xem song song Đề thi &amp; Đáp án
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Mở Đề thi ở cột bên trái và đối chiếu Đáp án chi tiết ở cột bên phải cùng lúc mà không cần chuyển qua lại. Tính năng dành cho gói <strong>Pro (129k)</strong> và <strong>Master (229k)</strong>.
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setSplitUpsellOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Để sau
              </button>
              <Link
                href="/pricing"
                className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Crown className="h-3.5 w-3.5" />
                Nâng cấp gói Pro
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
