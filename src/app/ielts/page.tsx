"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Headphones,
  History,
  Layers,
  PenTool,
  Settings2,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useToast } from "@/components/ToastProvider";
import { WritingStudio } from "@/components/ielts/WritingStudio";
import { FlashcardStudio } from "@/components/ielts/FlashcardStudio";
import { ErrorDrillStudio } from "@/components/ielts/ErrorDrillStudio";
import { DictationStudio } from "@/components/ielts/DictationStudio";
import { IELTS_DATASET } from "@/lib/ielts/data";
import { initTtsVoices } from "@/lib/ielts/diff";
import type { Sm2Quality } from "@/lib/ielts/srs";
import {
  createDefaultProgress,
  loadIeltsProgress,
  mergeIeltsProgress,
  recordDictationScore,
  recordErrorDrillAttempt,
  recordVocabReview,
  recordWritingPractice,
  saveIeltsProgress,
} from "@/lib/ielts/storage";
import type { IeltsProgressState, IeltsTrack, WritingGradeResult } from "@/lib/ielts/types";

type StudioTab = "writing" | "vocab" | "errors" | "dictation" | "history";

export default function IeltsStudioPage() {
  const { profile, authFetch } = useAuth();
  const { showToast } = useToast();
  const uid = profile?.uid || "guest";

  const [tab, setTab] = useState<StudioTab>("writing");
  const [progress, setProgress] = useState<IeltsProgressState>(() => createDefaultProgress("6.5"));
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [paraphraseOpen, setParaphraseOpen] = useState<boolean>(false);
  const [tipDismissed, setTipDismissed] = useState<boolean>(true);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    initTtsVoices();
    const loaded = loadIeltsProgress(uid);
    setProgress(loaded);
    if (loaded.activeTab) {
      setTab(loaded.activeTab);
    }
    try {
      setTipDismissed(localStorage.getItem("enghub_ielts_tip_v1") === "1");
    } catch {
      setTipDismissed(false);
    }
    setHydrated(true);
  }, [uid]);

  // Fetch & merge cloud progress when user is logged in
  useEffect(() => {
    if (!profile) {
      setCloudSynced(false);
      return;
    }
    let cancelled = false;
    async function syncFromCloud() {
      try {
        const res = await authFetch("/api/ielts/progress");
        const data = await res.json();
        if (cancelled || !res.ok || !data.ok) return;
        const localNow = loadIeltsProgress(profile!.uid);
        if (data.progress) {
          const merged = mergeIeltsProgress(localNow, data.progress);
          saveIeltsProgress(profile!.uid, merged);
          setProgress(merged);
        } else {
          // First time on cloud: push local progress up
          await authFetch("/api/ielts/progress", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ progress: localNow }),
          });
        }
        if (!cancelled) setCloudSynced(true);
      } catch {
        // fallback gracefully to local progress
      }
    }
    void syncFromCloud();
    return () => {
      cancelled = true;
    };
  }, [profile, authFetch]);

  const scheduleCloudSave = useCallback(
    (nextState: IeltsProgressState) => {
      if (!profile) return;
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        void authFetch("/api/ielts/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ progress: nextState }),
        })
          .then((res) => {
            if (res.ok) setCloudSynced(true);
          })
          .catch(() => undefined);
      }, 1200);
    },
    [profile, authFetch],
  );

  const updateProgress = useCallback(
    (updater: (prev: IeltsProgressState) => IeltsProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        saveIeltsProgress(uid, next);
        scheduleCloudSave(next);
        return next;
      });
    },
    [uid, scheduleCloudSave],
  );

  const handleTabChange = useCallback(
    (nextTab: StudioTab) => {
      setTab(nextTab);
      updateProgress((prev) => ({ ...prev, activeTab: nextTab }));
    },
    [updateProgress],
  );

  // Alt+1..4 tab switching
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey) return;
      if (e.key === "1") {
        e.preventDefault();
        handleTabChange("writing");
      } else if (e.key === "2") {
        e.preventDefault();
        handleTabChange("vocab");
      } else if (e.key === "3") {
        e.preventDefault();
        handleTabChange("errors");
      } else if (e.key === "4") {
        e.preventDefault();
        handleTabChange("dictation");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleTabChange]);

  const track: IeltsTrack = progress.track;

  const trackWriting = useMemo(
    () => IELTS_DATASET.writing.filter((w) => w.track === track),
    [track],
  );
  const trackVocab = useMemo(
    () => IELTS_DATASET.vocab.filter((v) => v.track === track),
    [track],
  );
  const trackDrills = useMemo(
    () => IELTS_DATASET.errorDrills.filter((d) => d.track === track),
    [track],
  );
  const trackDictations = useMemo(
    () => IELTS_DATASET.dictations.filter((d) => d.track === track),
    [track],
  );
  const trackParaphrases = useMemo(
    () => IELTS_DATASET.paraphrases.filter((p) => p.track === track),
    [track],
  );

  const handleTrackSwitch = (nextTrack: IeltsTrack) => {
    updateProgress((prev) => ({ ...prev, track: nextTrack }));
    showToast(`Đã chuyển lộ trình IELTS sang Aim ${nextTrack}`, "info");
  };

  const handleVocabReview = useCallback(
    (vocabId: string, quality: Sm2Quality) => {
      const card = IELTS_DATASET.vocab.find((v) => v.id === vocabId);
      updateProgress((prev) =>
        recordVocabReview(prev, vocabId, quality, {
          word: card?.word,
          topic: card?.topic,
        }),
      );
    },
    [updateProgress],
  );

  const handleHideVocab = useCallback(
    (vocabId: string) => {
      updateProgress((prev) => ({
        ...prev,
        hiddenVocabIds: prev.hiddenVocabIds.includes(vocabId)
          ? prev.hiddenVocabIds
          : [...prev.hiddenVocabIds, vocabId],
      }));
      showToast("Đã ẩn thẻ khỏi hàng đợi ôn tập.", "info");
    },
    [updateProgress, showToast],
  );

  const handleErrorAttempt = useCallback(
    (
      errorKey: string,
      contextTag: string,
      correct: boolean,
      meta?: { drillId: string; answerText: string },
    ): boolean => {
      let newly = false;
      const drill = IELTS_DATASET.errorDrills.find(
        (d) => (meta?.drillId && d.id === meta.drillId) || d.errorKey === errorKey,
      );
      updateProgress((prev) => {
        const res = recordErrorDrillAttempt(prev, errorKey, contextTag, correct, {
          drillId: meta?.drillId,
          answerText: meta?.answerText,
          category: drill?.category,
          rightText: drill?.rightText,
        });
        newly = res.newlyMastered;
        return res.nextState;
      });
      return newly;
    },
    [updateProgress],
  );

  const handleDictationScore = useCallback(
    (dictationId: string, pct: number, inputText: string) => {
      const dt = IELTS_DATASET.dictations.find((d) => d.id === dictationId);
      updateProgress((prev) =>
        recordDictationScore(prev, dictationId, pct, {
          inputText,
          section: dt?.section,
          sentence: dt?.sentence,
        }),
      );
    },
    [updateProgress],
  );

  const handleWritingSave = useCallback(
    (
      promptId: string,
      essay: string,
      wordCount: number,
      overallBand?: number,
      meta?: {
        title?: string;
        gradeResult?: WritingGradeResult;
        gradedModel?: string;
        silentLog?: boolean;
      },
    ) => {
      const p = IELTS_DATASET.writing.find((w) => w.id === promptId);
      updateProgress((prev) =>
        recordWritingPractice(prev, promptId, essay, wordCount, overallBand, {
          title: meta?.title || p?.title,
          gradeResult: meta?.gradeResult,
          gradedModel: meta?.gradedModel,
          silentLog: meta?.silentLog,
        }),
      );
    },
    [updateProgress],
  );

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsOpen(false);
    showToast("Đã lưu tùy chọn giọng đọc.", "success");
  }

  function dismissTip() {
    setTipDismissed(true);
    try {
      localStorage.setItem("enghub_ielts_tip_v1", "1");
    } catch {
      // ignore storage errors
    }
  }

  const dailyTotalActions =
    progress.daily.vocabReviewed +
    progress.daily.drillsDone +
    progress.daily.dictationsDone +
    progress.daily.writingDone;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      {/* Studio Header */}
      <section className="border-b border-[#E6E1D8] bg-[#FAF8F5]">
        <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="eh-serif text-2xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                  Phòng luyện IELTS mỗi ngày
                </h1>
                {profile && (
                  <span className="eh-mono inline-flex items-center gap-1 rounded-full border border-[#E6E1D8] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#23633D]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {cloudSynced ? "Đã đồng bộ đám mây" : "Đang đồng bộ..."}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-[#57544E]">
                Chọn một kỹ năng bên dưới. Tiến độ bài làm được tự động ghi nhớ và đồng bộ giữa máy tính và điện thoại.
                {dailyTotalActions > 0 ? ` Hôm nay bạn đã hoàn thành ${dailyTotalActions} lượt luyện.` : ""}
              </p>
            </div>

            <div className="flex flex-col gap-1.5 sm:items-end">
              <span className="eh-mono text-[11px] font-semibold uppercase tracking-wider text-[#858178]">
                Mục tiêu Band
              </span>
              <div className="inline-flex rounded-xl border border-[#E6E1D8] bg-[#F3F0EA] p-1" role="group" aria-label="Chọn mục tiêu điểm IELTS">
                {(
                  [
                    { id: "6.5", label: "Band 6.5 – 7.0" },
                    { id: "8.0", label: "Band 8.0" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={track === t.id}
                    onClick={() => handleTrackSwitch(t.id)}
                    className={`eh-press rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                      track === t.id
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "text-[#57544E] hover:text-[#141413]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 minimalist skill cards */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                {
                  id: "writing" as const,
                  code: "01",
                  label: "Viết bài (Writing)",
                  desc: "Làm đề Task 1 & 2, AI chấm 4 tiêu chí",
                  done: trackWriting.filter((w) => (progress.writingHistory[w.id]?.wordCount ?? 0) > 0).length,
                  count: trackWriting.length,
                  unit: "đề",
                  icon: PenTool,
                  keyHint: "Alt+1",
                },
                {
                  id: "vocab" as const,
                  code: "02",
                  label: "Từ vựng (SM-2)",
                  desc: "Thẻ từ học thuật, tự nhắc ôn đúng lúc",
                  done: trackVocab.filter((v) => (progress.sm2[v.id]?.reps ?? 0) >= 1).length,
                  count: trackVocab.length,
                  unit: "thẻ",
                  icon: Layers,
                  keyHint: "Alt+2",
                },
                {
                  id: "errors" as const,
                  code: "03",
                  label: "Sửa lỗi sai",
                  desc: "Luyện 30 lỗi ngữ pháp hay mất điểm",
                  done: trackDrills.filter((d) => progress.drillResults?.[d.id]?.correct).length,
                  count: trackDrills.length,
                  unit: "bài",
                  icon: ShieldAlert,
                  keyHint: "Alt+3",
                },
                {
                  id: "dictation" as const,
                  code: "04",
                  label: "Nghe chép",
                  desc: "Nghe câu chuẩn bản xứ rồi gõ lại",
                  done: trackDictations.filter((d) => (progress.dictationBestPct[d.id] ?? 0) > 0).length,
                  count: trackDictations.length,
                  unit: "câu",
                  icon: Headphones,
                  keyHint: "Alt+4",
                },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  title={`Phím tắt ${item.keyHint}`}
                  onClick={() => handleTabChange(item.id)}
                  className={`eh-press flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? "border-[#141413] bg-[#141413] text-[#FAF8F5]"
                      : "border-[#E6E1D8] bg-white text-[#141413] hover:border-[#C7C0B3]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className={`eh-mono text-[11px] ${active ? "text-[#C6613F]" : "text-[#858178]"}`}>
                      /{item.code}
                    </span>
                    <Icon className={`h-4 w-4 ${active ? "text-[#C6613F]" : "text-[#858178]"}`} />
                  </div>
                  <div className="mt-2.5">
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className={`mt-0.5 block text-xs leading-snug ${active ? "text-[#D4CEC3]" : "text-[#57544E]"}`}>
                      {item.desc}
                    </span>
                  </div>
                  <span className="eh-mono mt-3 block text-[11px] font-medium tabular-nums">
                    <span className={active ? "text-[#FAF8F5]" : item.done > 0 ? "text-[#23633D]" : "text-[#858178]"}>
                      Đã hoàn thành {item.done}/{item.count} {item.unit}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleTabChange("history")}
              className={`eh-press inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                tab === "history"
                  ? "border-[#141413] bg-[#141413] text-[#FAF8F5]"
                  : "border-[#E6E1D8] bg-white text-[#141413] hover:border-[#141413]"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Nhật ký ôn tập ({Object.keys(progress.writingHistory).length + (progress.activityLog?.length || 0)})
            </button>
            <button
              type="button"
              onClick={() => setParaphraseOpen(true)}
              className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-3.5 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-[#23633D]" />
              Bảng từ đồng nghĩa (Reading)
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-3.5 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#C6613F]" />
              Giọng đọc ({progress.ttsAccent === "en-US" ? "Anh – Mỹ" : "Anh – Anh"})
            </button>
            {profile?.role === "admin" && (
              <Link
                href="/admin?tab=ai"
                className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-[#E5C1B5] bg-[#FDF2EE] px-3.5 py-2 text-xs font-semibold text-[#9E3F20]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Khóa AI chấm điểm (Admin)
              </Link>
            )}
          </div>
        </div>
      </section>

      {!tipDismissed && (
        <div className="border-b border-blue-100 bg-blue-50">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-3 sm:px-6">
            <p className="flex items-start gap-2 text-sm leading-relaxed text-blue-950">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                <strong>Lần đầu dùng?</strong> Gợi ý 30 phút mỗi ngày: Từ vựng 10 phút → Sửa lỗi sai 10 phút → Nghe chép 5 phút → Viết 1 đoạn ngắn.
              </span>
            </p>
            <button
              type="button"
              onClick={dismissTip}
              aria-label="Đóng gợi ý"
              className="shrink-0 rounded-lg p-1.5 text-blue-700 hover:bg-blue-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Studio Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {!hydrated ? (
          <div className="eh-skeleton h-96 rounded-2xl border border-slate-200/80" />
        ) : (
          <div key={`${track}-${tab}`} className="eh-doc-swap">
            {tab === "writing" && (
              <WritingStudio
                track={track}
                prompts={trackWriting}
                history={progress.writingHistory}
                lastPromptId={progress.lastWritingPromptId}
                onSelectPrompt={(promptId) =>
                  updateProgress((prev) => ({ ...prev, lastWritingPromptId: promptId }))
                }
                onSaveSubmission={handleWritingSave}
              />
            )}

            {tab === "vocab" && (
              <FlashcardStudio
                cards={trackVocab}
                sm2={progress.sm2}
                hiddenIds={progress.hiddenVocabIds}
                accent={progress.ttsAccent}
                onReview={handleVocabReview}
                onHideCard={handleHideVocab}
              />
            )}

            {tab === "errors" && (
              <ErrorDrillStudio
                drills={trackDrills}
                mastery={progress.errorMastery}
                drillResults={progress.drillResults}
                lastDrillId={progress.lastErrorDrillId}
                onSelectDrill={(drillId) =>
                  updateProgress((prev) => ({ ...prev, lastErrorDrillId: drillId }))
                }
                onAttempt={handleErrorAttempt}
              />
            )}

            {tab === "dictation" && (
              <DictationStudio
                items={trackDictations}
                bestPct={progress.dictationBestPct}
                attempts={progress.dictationAttempts}
                lastDictationId={progress.lastDictationId}
                onSelectDictation={(dictationId) =>
                  updateProgress((prev) => ({ ...prev, lastDictationId: dictationId }))
                }
                accent={progress.ttsAccent}
                onScore={handleDictationScore}
              />
            )}

            {tab === "history" && (
              <div className="space-y-6">
                {/* Summary KPI Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-500">Bài viết đã lưu</div>
                    <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                      {Object.keys(progress.writingHistory).length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-500">Từ vựng đã ôn (SM-2)</div>
                    <div className="mt-1 text-2xl font-extrabold text-blue-700 tabular-nums">
                      {Object.keys(progress.sm2).length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-500">Nhóm lỗi đã thuộc (3/3)</div>
                    <div className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
                      {Object.values(progress.errorMastery).filter((e) => e.mastered).length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-500">Câu nghe chép đã làm</div>
                    <div className="mt-1 text-2xl font-extrabold text-violet-700 tabular-nums">
                      {Object.keys(progress.dictationBestPct).length}
                    </div>
                  </div>
                </div>

                {/* Saved Writing Submissions */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Lịch sử bài viết IELTS Writing ({Object.keys(progress.writingHistory).length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Lưu đầy đủ bài làm, số từ, điểm Overall Band và nhận xét chi tiết của AI
                  </p>

                  {Object.keys(progress.writingHistory).length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      Bạn chưa lưu bài viết nào. Hãy chọn mục <strong>Viết bài</strong> để bắt đầu luyện tập.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {Object.values(progress.writingHistory)
                        .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
                        .map((sub) => {
                          const promptMeta = IELTS_DATASET.writing.find((w) => w.id === sub.promptId);
                          return (
                            <div
                              key={sub.promptId}
                              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="mr-2 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                    Track {promptMeta?.track || track} · {promptMeta?.mode?.toUpperCase() || "WRITING"}
                                  </span>
                                  <span className="text-sm font-extrabold text-slate-900">
                                    {promptMeta?.title || sub.promptId}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-xs">
                                  {sub.overallBand && (
                                    <span className="rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white">
                                      Overall Band {sub.overallBand.toFixed(1)}
                                    </span>
                                  )}
                                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700">
                                    {sub.wordCount} từ
                                  </span>
                                  <span className="text-slate-400">
                                    {new Date(sub.updatedAtMs).toLocaleString("vi-VN")}
                                  </span>
                                </div>
                              </div>

                              <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded-lg border border-slate-200/80 bg-white p-3 text-xs leading-relaxed text-slate-700">
                                {sub.essay}
                              </p>

                              {sub.gradeResult?.summaryVi && (
                                <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50/70 p-2.5 text-xs text-slate-800">
                                  <strong className="text-blue-900">Nhận xét AI ({sub.gradedModel || "AI"}): </strong>
                                  {sub.gradeResult.summaryVi}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Chronological Activity Log */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Nhật ký hoạt động gần đây ({progress.activityLog?.length || 0})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Ghi lại 100 lượt ôn từ vựng, sửa lỗi, nghe chép và viết bài gần nhất của bạn
                  </p>

                  {!progress.activityLog || progress.activityLog.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      Chưa có hoạt động nào được ghi nhận.
                    </div>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {progress.activityLog.map((act) => (
                        <div
                          key={act.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                                Track {act.track}
                              </span>
                              <span className="font-bold text-slate-900">{act.title}</span>
                              {act.scoreLabel && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                  {act.scoreLabel}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-slate-500">{act.detail}</p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {new Date(act.timestampMs).toLocaleString("vi-VN")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MIT Attribution Note */}
        <p className="mt-8 text-center text-[11px] text-slate-400">
          Kho bài học &amp; thuật toán luyện tập IELTS (SM-2, SVG Task 1, Word Diff, Error Drills) được chuyển thể từ dự án mã nguồn mở{" "}
          <a
            href={IELTS_DATASET.meta.sourceRepo}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-500 underline hover:text-blue-600"
          >
            XD4T-1ELTS
          </a>{" "}
          (MIT License, Copyright © 2026 XD4T). Tiến độ học được đồng bộ an toàn theo tài khoản của bạn.
        </p>
      </main>

      <Footer />

      {/* Paraphrase Reference Modal */}
      {paraphraseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setParaphraseOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Bảng Paraphrase Reading (Track ${track})`}
            className="eh-pop-in max-h-[85vh] w-full max-w-3xl overflow-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Bảng Paraphrase Reading (Track {track})
                </h2>
                <p className="text-xs text-slate-500">
                  Cặp từ đồng nghĩa &amp; bẫy thường gặp trong Cambridge IELTS
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng bảng từ đồng nghĩa"
                onClick={() => setParaphraseOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {trackParaphrases.map((p) => (
                <div key={p.id} className="grid gap-1.5 p-3 text-xs sm:grid-cols-12">
                  <div className="font-bold text-blue-800 sm:col-span-3">{p.questionTerm}</div>
                  <div className="font-medium text-slate-800 sm:col-span-4">
                    {p.passageParaphrase}
                  </div>
                  <div className="text-slate-500 sm:col-span-5">
                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {p.sourceType}
                    </span>
                    {p.trapNote}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Voice Accent Settings Modal (Student-facing; API Keys are Admin-only in /admin) */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cài đặt giọng đọc luyện nghe"
            className="eh-pop-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Volume2 className="h-4 w-4 text-blue-600" />
                Tùy chọn giọng đọc IELTS
              </h2>
              <button
                type="button"
                aria-label="Đóng cài đặt"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Giọng đọc luyện nghe &amp; thẻ từ vựng
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "en-GB", label: "Anh – Anh (en-GB)" },
                      { id: "en-US", label: "Anh – Mỹ (en-US)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateProgress((prev) => ({ ...prev, ttsAccent: opt.id }))}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                        progress.ttsAccent === opt.id
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Xong
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
