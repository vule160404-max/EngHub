"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Headphones,
  KeyRound,
  Layers,
  PenTool,
  Settings2,
  ShieldAlert,
  Sparkles,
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
  loadLocalGeminiKey,
  mergeIeltsProgress,
  recordDictationScore,
  recordErrorDrillAttempt,
  recordVocabReview,
  recordWritingPractice,
  saveIeltsProgress,
  saveLocalGeminiKey,
} from "@/lib/ielts/storage";
import type { IeltsProgressState, IeltsTrack } from "@/lib/ielts/types";

type StudioTab = "writing" | "vocab" | "errors" | "dictation";

export default function IeltsStudioPage() {
  const { profile, authFetch } = useAuth();
  const { showToast } = useToast();
  const uid = profile?.uid || "guest";

  const [tab, setTab] = useState<StudioTab>("writing");
  const [progress, setProgress] = useState<IeltsProgressState>(() => createDefaultProgress("6.5"));
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);
  const [geminiKey, setGeminiKey] = useState<string>("");
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [paraphraseOpen, setParaphraseOpen] = useState<boolean>(false);
  const [keyDraft, setKeyDraft] = useState<string>("");
  const [tipDismissed, setTipDismissed] = useState<boolean>(true);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    initTtsVoices();
    const loaded = loadIeltsProgress(uid);
    const savedKey = loadLocalGeminiKey();
    setProgress(loaded);
    setGeminiKey(savedKey);
    setKeyDraft(savedKey);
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

  // Alt+1..4 tab switching
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey) return;
      if (e.key === "1") {
        e.preventDefault();
        setTab("writing");
      } else if (e.key === "2") {
        e.preventDefault();
        setTab("vocab");
      } else if (e.key === "3") {
        e.preventDefault();
        setTab("errors");
      } else if (e.key === "4") {
        e.preventDefault();
        setTab("dictation");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
      updateProgress((prev) => recordVocabReview(prev, vocabId, quality));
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
    (errorKey: string, contextTag: string, correct: boolean): boolean => {
      let newly = false;
      updateProgress((prev) => {
        const res = recordErrorDrillAttempt(prev, errorKey, contextTag, correct);
        newly = res.newlyMastered;
        return res.nextState;
      });
      return newly;
    },
    [updateProgress],
  );

  const handleDictationScore = useCallback(
    (dictationId: string, pct: number) => {
      updateProgress((prev) => recordDictationScore(prev, dictationId, pct));
    },
    [updateProgress],
  );

  const handleWritingSave = useCallback(
    (promptId: string, essay: string, wordCount: number, overallBand?: number) => {
      updateProgress((prev) => recordWritingPractice(prev, promptId, essay, wordCount, overallBand));
    },
    [updateProgress],
  );

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    saveLocalGeminiKey(keyDraft);
    setGeminiKey(keyDraft.trim());
    setSettingsOpen(false);
    showToast("Đã lưu cài đặt chấm điểm AI trên trình duyệt của bạn.", "success");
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
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                  Luyện IELTS mỗi ngày
                </h1>
                {profile && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {cloudSynced ? "Đã đồng bộ tài khoản" : "Đang đồng bộ..."}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-base text-slate-600">
                Chọn một kỹ năng bên dưới. Tiến độ học của bạn được tự động đồng bộ giữa máy tính và điện thoại.
                {dailyTotalActions > 0 ? ` Hôm nay bạn đã hoàn thành ${dailyTotalActions} lượt luyện.` : ""}
              </p>
            </div>

            <div className="flex flex-col gap-1.5 sm:items-end">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Mục tiêu của bạn
              </span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Chọn mục tiêu điểm IELTS">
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
                    className={`eh-press rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
                      track === t.id
                        ? "bg-white text-blue-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 big skill cards: each says what it does */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { id: "writing", label: "Viết bài", desc: "Làm đề Writing, AI chấm điểm 4 tiêu chí", count: trackWriting.length, unit: "đề", icon: PenTool, keyHint: "Alt+1" },
                { id: "vocab", label: "Từ vựng", desc: "Học thẻ từ, tự nhắc ôn đúng lúc (SM-2)", count: trackVocab.length, unit: "thẻ", icon: Layers, keyHint: "Alt+2" },
                { id: "errors", label: "Sửa lỗi sai", desc: "Luyện các lỗi ngữ pháp hay mất điểm", count: trackDrills.length, unit: "bài", icon: ShieldAlert, keyHint: "Alt+3" },
                { id: "dictation", label: "Nghe chép", desc: "Nghe một câu rồi gõ lại chính xác", count: trackDictations.length, unit: "câu", icon: Headphones, keyHint: "Alt+4" },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  title={`Phím tắt ${item.keyHint}`}
                  onClick={() => setTab(item.id)}
                  className={`eh-press flex items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-colors ${
                    active
                      ? "border-blue-600 bg-blue-50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-extrabold text-slate-950">{item.label}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-slate-600">{item.desc}</span>
                    <span className="mt-1.5 block text-xs font-semibold text-slate-500 tabular-nums">
                      {item.count} {item.unit}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setParaphraseOpen(true)}
              className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BookOpenCheck className="h-4 w-4 text-emerald-600" />
              Bảng từ đồng nghĩa (Reading)
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`eh-press inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold ${
                geminiKey
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Settings2 className="h-4 w-4" />
              {geminiKey ? "Đã bật chấm điểm AI tự động" : "Cài đặt giọng đọc & chấm điểm AI"}
            </button>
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
                geminiKey={geminiKey}
                onOpenSettings={() => setSettingsOpen(true)}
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
                onAttempt={handleErrorAttempt}
              />
            )}

            {tab === "dictation" && (
              <DictationStudio
                items={trackDictations}
                bestPct={progress.dictationBestPct}
                accent={progress.ttsAccent}
                onScore={handleDictationScore}
              />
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

      {/* Student-Friendly AI Grading & Accent Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cài đặt chấm điểm AI và giọng đọc"
            className="eh-pop-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <KeyRound className="h-4 w-4 text-blue-600" />
                Cài đặt chấm điểm AI &amp; giọng đọc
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
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-slate-700">
                <div className="font-bold text-blue-900">
                  2 cách chấm điểm bài viết IELTS Writing hoàn toàn miễn phí:
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                  <li>
                    <strong>Cách nhanh nhất (không cần mã):</strong> Bấm nút{" "}
                    <strong>Copy câu lệnh chấm miễn phí</strong> dưới khung soạn bài rồi dán vào ChatGPT hoặc Gemini.
                  </li>
                  <li>
                    <strong>Chấm tự động ngay trên web:</strong> Lấy mã Gemini miễn phí của Google tại{" "}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-bold text-blue-700 underline"
                    >
                      Google AI Studio <ExternalLink className="h-3 w-3" />
                    </a>{" "}
                    rồi dán vào ô bên dưới.
                  </li>
                </ol>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Mã Google Gemini miễn phí (tùy chọn)
                </label>
                <input
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder="Dán mã bắt đầu bằng AIzaSy..."
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-mono text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                  Mã này chỉ lưu riêng trên trình duyệt máy bạn, không gửi về máy chủ EngHub.
                </p>
              </div>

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
                  Đóng
                </button>
                <button
                  type="submit"
                  className="eh-press rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  Lưu cài đặt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
