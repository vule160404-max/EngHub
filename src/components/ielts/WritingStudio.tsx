"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { parseChartSpec, renderChartInnerHtml } from "@/lib/ielts/charts";
import { buildWritingCopyPrompt, countWords } from "@/lib/ielts/gemini";
import type {
  IeltsTrack,
  IeltsWritingPrompt,
  WritingGradeResult,
  WritingSubmissionRecord,
} from "@/lib/ielts/types";
import { useToast } from "@/components/ToastProvider";

interface WritingStudioProps {
  track: IeltsTrack;
  prompts: IeltsWritingPrompt[];
  history: Record<string, WritingSubmissionRecord>;
  lastPromptId?: string;
  onSelectPrompt?: (promptId: string) => void;
  onSaveSubmission: (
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
  ) => void;
}

const MODE_LABEL: Record<string, string> = {
  all: "Tất cả",
  paragraph_90: "Body 90 từ",
  task1: "Task 1 (Biểu đồ)",
  task2: "Task 2 (Essay)",
};

export function WritingStudio({
  track,
  prompts,
  history,
  lastPromptId,
  onSelectPrompt,
  onSaveSubmission,
}: WritingStudioProps) {
  const { profile, authFetch, signInGoogle } = useAuth();
  const { showToast } = useToast();
  const [modeFilter, setModeFilter] = useState<string>("all");
  const filteredPrompts = useMemo(
    () => (modeFilter === "all" ? prompts : prompts.filter((p) => p.mode === modeFilter)),
    [prompts, modeFilter],
  );

  const [selectedId, setSelectedId] = useState<string>(
    lastPromptId && prompts.some((p) => p.id === lastPromptId)
      ? lastPromptId
      : prompts[0]?.id || "",
  );
  const activePrompt = useMemo(
    () => filteredPrompts.find((p) => p.id === selectedId) || filteredPrompts[0] || prompts[0],
    [filteredPrompts, selectedId, prompts],
  );

  const [essay, setEssay] = useState<string>("");
  const [showOutline, setShowOutline] = useState<boolean>(false);
  const [chartZoomOpen, setChartZoomOpen] = useState<boolean>(false);
  const [grading, setGrading] = useState<boolean>(false);
  const [gradeResult, setGradeResult] = useState<WritingGradeResult | null>(null);
  const [gradedModel, setGradedModel] = useState<string>("");
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const defaultSecs =
    activePrompt?.mode === "task2" ? 40 * 60 : activePrompt?.mode === "task1" ? 20 * 60 : 10 * 60;
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultSecs);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    if (lastPromptId && prompts.some((p) => p.id === lastPromptId) && selectedId !== lastPromptId) {
      setSelectedId(lastPromptId);
    }
  }, [lastPromptId]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedRecForActive = activePrompt ? history[activePrompt.id] : undefined;

  useEffect(() => {
    if (!activePrompt) return;
    setEssay(savedRecForActive?.essay || "");
    setGradeResult(savedRecForActive?.gradeResult || null);
    setGradedModel(savedRecForActive?.gradedModel || "");
    setTimerRunning(false);
    const secs =
      activePrompt.mode === "task2" ? 40 * 60 : activePrompt.mode === "task1" ? 20 * 60 : 10 * 60;
    setSecondsLeft(secs);
  }, [activePrompt?.id, savedRecForActive?.updatedAtMs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save essay draft while typing so pressing F5 never loses what the student wrote
  useEffect(() => {
    if (!activePrompt) return;
    const savedEssay = history[activePrompt.id]?.essay || "";
    if (essay === savedEssay) return;
    if (!essay.trim() && !savedEssay) return;
    const t = window.setTimeout(() => {
      onSaveSubmission(activePrompt.id, essay, countWords(essay), undefined, {
        title: activePrompt.title,
        silentLog: true,
      });
    }, 600);
    return () => window.clearTimeout(t);
  }, [essay, activePrompt?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!timerRunning) return;
    const t = window.setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [timerRunning]);

  const chartSpec = useMemo(
    () => parseChartSpec(activePrompt?.chartSpecJson),
    [activePrompt?.chartSpecJson],
  );
  const chartHtml = useMemo(
    () => (chartSpec ? renderChartInnerHtml(chartSpec) : ""),
    [chartSpec],
  );

  if (!activePrompt) return null;

  const words = countWords(essay);
  const wordPct = Math.min(100, Math.round((words / Math.max(1, activePrompt.targetWords)) * 100));
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  async function handleCopyPrompt() {
    const fullPrompt = buildWritingCopyPrompt(activePrompt, essay, track);
    try {
      await navigator.clipboard.writeText(fullPrompt);
      setCopiedPrompt(true);
      showToast("Đã copy Prompt chấm bài — dán thẳng vào ChatGPT / Gemini web!", "success");
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      showToast("Không truy cập được clipboard trình duyệt.", "warning");
    }
  }

  function handleMarkDone() {
    if (words < 20) {
      showToast("Hãy viết ít nhất 20 từ trước khi lưu tiến độ.", "warning");
      return;
    }
    onSaveSubmission(activePrompt.id, essay, words, undefined, {
      title: activePrompt.title,
    });
    showToast("Đã lưu bài viết vào lịch sử ôn tập của bạn!", "success");
  }

  async function handleGradeAi() {
    if (!profile) {
      showToast("Đăng nhập Google miễn phí để hệ thống AI chấm điểm bài viết của bạn.", "info");
      void signInGoogle();
      return;
    }
    if (words < 25) {
      showToast("Hãy viết ít nhất 25 từ để AI chấm điểm chính xác.", "warning");
      return;
    }
    setGrading(true);
    try {
      const res = await authFetch("/api/ielts/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: activePrompt,
          essay,
          track,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || "Chấm bài AI thất bại.", "warning");
        return;
      }
      const result = data.result as WritingGradeResult;
      const model = String(data.model || "NVIDIA AI");
      setGradeResult(result);
      setGradedModel(model);
      onSaveSubmission(activePrompt.id, essay, words, result.overall, {
        title: activePrompt.title,
        gradeResult: result,
        gradedModel: model,
      });
      showToast(`Chấm xong! Overall Band ${result.overall.toFixed(1)}`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Chấm bài AI thất bại.", "error");
    } finally {
      setGrading(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Prompt Selector */}
      <aside className="space-y-3 lg:col-span-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "paragraph_90", "task1", "task2"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`eh-press rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  modeFilter === m
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-[480px] space-y-1.5 overflow-y-auto pr-0.5">
            {filteredPrompts.map((p) => {
              const active = p.id === activePrompt.id;
              const rec = history[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id);
                    onSelectPrompt?.(p.id);
                  }}
                  className={`eh-press flex w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? "border-blue-500 bg-blue-50/75"
                      : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {p.mode === "paragraph_90" ? "Body 90" : p.mode.toUpperCase()}
                    </span>
                    {rec ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 tabular-nums">
                        <CheckCircle2 className="h-3 w-3" />
                        {rec.overallBand ? `Band ${rec.overallBand.toFixed(1)}` : `${rec.wordCount} từ`}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">{p.topic}</span>
                    )}
                  </div>
                  <div className="line-clamp-2 text-xs font-bold text-slate-900">{p.title}</div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right Writing Workspace */}
      <div className="space-y-4 lg:col-span-8">
        {/* Prompt + SVG Chart Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                Track {track}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {activePrompt.topic}
              </span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                Mục tiêu ≥ {activePrompt.targetWords} từ
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className={`eh-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  timerRunning
                    ? "border-blue-300 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {mins}:{secs}
                {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(defaultSecs);
                }}
                title="Đặt lại đồng hồ"
                className="eh-press rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <h2 className="mt-2.5 text-base font-extrabold text-slate-900 sm:text-lg">
            {activePrompt.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{activePrompt.prompt}</p>

          {/* Task 1 Cambridge SVG Visual */}
          {chartHtml && (
            <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Biểu đồ Task 1 ({chartSpec?.type})
                </span>
                <button
                  type="button"
                  onClick={() => setChartZoomOpen(true)}
                  className="eh-press inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                >
                  <Maximize2 className="h-3 w-3" />
                  Phóng to biểu đồ
                </button>
              </div>
              <div
                className="ielts-chart-box overflow-x-auto text-slate-800"
                dangerouslySetInnerHTML={{ __html: chartHtml }}
              />
            </div>
          )}

          {/* Target Vocab + Outline Hint */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Từ nên dùng:</span>
              {activePrompt.targetVocab.map((v) => {
                const used = essay.toLowerCase().includes(v.toLowerCase());
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setEssay((prev) => (prev ? `${prev.trimEnd()} ${v} ` : `${v} `))}
                    title="Bấm để chèn vào bài viết"
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      used
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                    }`}
                  >
                    {used ? "✓ " : "+ "}
                    {v}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowOutline((v) => !v)}
              className="eh-press inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {showOutline ? "Ẩn dàn ý" : "Xem gợi ý dàn ý"}
            </button>
          </div>

          {showOutline && (
            <pre className="eh-pop-in mt-3 whitespace-pre-wrap rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 font-sans text-xs leading-relaxed text-amber-950">
              {activePrompt.outlineHint}
            </pre>
          )}
        </div>

        {/* Essay Editor Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800">Bài viết của bạn</span>
            <span
              className={`font-semibold tabular-nums ${
                words >= activePrompt.targetWords ? "text-emerald-700" : "text-slate-500"
              }`}
            >
              {words} / {activePrompt.targetWords} từ ({wordPct}%)
            </span>
          </div>

          <textarea
            value={essay}
            onChange={(e) => setEssay(e.target.value)}
            rows={10}
            placeholder="Bắt đầu viết bài tiếng Anh của bạn tại đây..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={grading}
                onClick={handleGradeAi}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {grading ? "Đang chấm điểm bằng AI..." : "Chấm điểm AI tự động"}
              </button>

              <button
                type="button"
                onClick={handleCopyPrompt}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedPrompt ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedPrompt ? "Đã sao chép câu lệnh!" : "Copy câu lệnh chấm miễn phí"}
              </button>

              <button
                type="button"
                onClick={handleMarkDone}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Lưu bài viết
              </button>
            </div>

            {profile?.role === "admin" && (
              <Link
                href="/admin?tab=ai"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Cấu hình khóa NVIDIA / Gemini (Admin)
              </Link>
            )}
          </div>
        </div>

        {/* AI Grading Result */}
        {gradeResult && (
          <div className="eh-animate-in space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Kết quả chấm IELTS Writing
                </h3>
                <p className="text-[11px] text-slate-500">Chấm qua {gradedModel}</p>
              </div>
              <div className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-sm font-extrabold text-white tabular-nums">
                Overall {gradeResult.overall.toFixed(1)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "Task (TA/TR)", val: gradeResult.ta },
                { label: "Coherence (CC)", val: gradeResult.cc },
                { label: "Lexical (LR)", val: gradeResult.lr },
                { label: "Grammar (GRA)", val: gradeResult.gra },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 text-center"
                >
                  <div className="text-[11px] font-medium text-slate-500">{s.label}</div>
                  <div className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums">
                    {s.val.toFixed(1)}
                  </div>
                </div>
              ))}
            </div>

            {gradeResult.summaryVi && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs leading-relaxed text-slate-800">
                <strong className="text-blue-900">Nhận xét trọng tâm: </strong>
                {gradeResult.summaryVi}
              </div>
            )}

            {gradeResult.corrections.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800">Lỗi cần sửa ngay</div>
                <div className="space-y-2">
                  {gradeResult.corrections.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700 line-through">
                          {c.wrong}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                          {c.right}
                        </span>
                        <span className="ml-auto rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {c.category}
                        </span>
                      </div>
                      {c.reason && <p className="mt-1 text-slate-600">{c.reason}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {gradeResult.rewrite && (
              <div>
                <div className="mb-1.5 text-xs font-bold text-slate-800">
                  Bản viết nâng cấp (Band {track === "8.0" ? "8.0" : "7.0"})
                </div>
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {gradeResult.rewrite}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chart Zoom Modal */}
      {chartZoomOpen && chartHtml && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setChartZoomOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePrompt.title}
            className="eh-pop-in max-h-[90vh] w-full max-w-4xl overflow-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{activePrompt.title}</h3>
              <button
                type="button"
                aria-label="Đóng biểu đồ"
                onClick={() => setChartZoomOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="ielts-chart-box text-slate-800"
              dangerouslySetInnerHTML={{ __html: chartHtml }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
