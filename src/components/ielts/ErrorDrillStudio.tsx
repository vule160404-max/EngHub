"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { isErrorFixMatch } from "@/lib/ielts/diff";
import type { ErrorMasteryState, IeltsErrorDrill } from "@/lib/ielts/types";

interface ErrorDrillStudioProps {
  drills: IeltsErrorDrill[];
  mastery: Record<string, ErrorMasteryState>;
  onAttempt: (errorKey: string, contextTag: string, correct: boolean) => boolean;
}

export function ErrorDrillStudio({ drills, mastery, onAttempt }: ErrorDrillStudioProps) {
  const [filterMode, setFilterMode] = useState<string>("all");
  const [idx, setIdx] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [typedAnswer, setTypedAnswer] = useState<string>("");
  const [submitted, setSubmitted] = useState<{ correct: boolean; newlyMastered: boolean } | null>(
    null,
  );

  const filteredDrills = useMemo(() => {
    const base =
      filterMode === "all" ? drills : drills.filter((d) => d.drillMode === filterMode);
    // Show unmastered errors first
    const unmastered = base.filter((d) => !mastery[d.errorKey]?.mastered);
    const done = base.filter((d) => mastery[d.errorKey]?.mastered);
    return [...unmastered, ...done];
  }, [drills, filterMode, mastery]);

  const uniqueErrorKeys = useMemo(() => Array.from(new Set(drills.map((d) => d.errorKey))), [drills]);
  const masteredErrorCount = useMemo(
    () => uniqueErrorKeys.filter((k) => mastery[k]?.mastered).length,
    [uniqueErrorKeys, mastery],
  );

  const current = filteredDrills[idx % Math.max(1, filteredDrills.length)] || null;
  if (!current) return null;

  const state = mastery[current.errorKey] || { contextsPassed: [], mastered: false, attempts: 0 };
  const isTyping = current.drillMode === "TYPING" || current.options.length === 0;

  function handleSubmit(optionOverride?: string) {
    if (!current || submitted) return;
    const answerText = isTyping ? typedAnswer.trim() : optionOverride ?? selectedOption;
    if (!answerText) return;
    const correct = isTyping
      ? isErrorFixMatch(answerText, current.answer)
      : answerText === current.answer;
    const newlyMastered = onAttempt(current.errorKey, current.contextTag, correct);
    setSubmitted({ correct, newlyMastered });
  }

  function handleNext() {
    setSubmitted(null);
    setSelectedOption("");
    setTypedAnswer("");
    setIdx((prev) => (prev + 1) % Math.max(1, filteredDrills.length));
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Header Filter + Mastery Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `Tất cả (${drills.length})` },
            { id: "GRAMMAR_MCQ", label: "Ngữ pháp MCQ" },
            { id: "MINI_CASE", label: "Bẫy Reading" },
            { id: "TYPING", label: "Gõ chính xác" },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setFilterMode(m.id);
                setIdx(0);
                setSubmitted(null);
              }}
              className={`eh-press rounded-lg px-2.5 py-1 text-xs font-semibold ${
                filterMode === m.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 tabular-nums">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Trị dứt điểm: {masteredErrorCount}/{uniqueErrorKeys.length} nhóm lỗi
        </span>
      </div>

      {/* Active Drill Card */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
              {current.category}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              Ngữ cảnh: {current.contextTag}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
              state.mastered
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {state.mastered ? "✅ Đã trị dứt điểm" : `Mastery ${state.contextsPassed.length}/3`}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
          <span>Lỗi hay gặp:</span>
          <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700 line-through">
            {current.wrongText}
          </span>
          <span>→</span>
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
            {current.rightText}
          </span>
        </div>

        <h3 className="mt-4 whitespace-pre-line text-sm font-bold leading-relaxed text-slate-900 sm:text-base">
          {current.stem}
        </h3>

        {isTyping ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              type="text"
              disabled={Boolean(submitted)}
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              placeholder="Gõ đáp án chuẩn vào đây..."
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            {!submitted && (
              <button
                type="submit"
                className="eh-press rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
              >
                Kiểm tra
              </button>
            )}
          </form>
        ) : (
          <div className="mt-4 space-y-2">
            {current.options.map((opt, i) => {
              const isSelected = selectedOption === opt;
              const isCorrectOpt = opt === current.answer;
              let cls =
                "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40";
              if (submitted) {
                if (isCorrectOpt) cls = "border-emerald-400 bg-emerald-50 text-emerald-900 font-bold";
                else if (isSelected) cls = "border-red-300 bg-red-50 text-red-800";
                else cls = "border-slate-100 bg-slate-50 text-slate-400";
              } else if (isSelected) {
                cls = "border-blue-500 bg-blue-50 text-blue-900 font-semibold";
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(submitted)}
                  onClick={() => {
                    setSelectedOption(opt);
                    handleSubmit(opt);
                  }}
                  className={`eh-press flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-xs leading-relaxed sm:text-sm ${cls}`}
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="flex-1">{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {submitted && (
          <div
            className={`eh-animate-in mt-4 rounded-2xl border p-4 text-xs leading-relaxed ${
              submitted.correct
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                : "border-red-200 bg-red-50/70 text-red-950"
            }`}
          >
            <div className="flex items-center gap-1.5 font-extrabold">
              {submitted.correct ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    {submitted.newlyMastered
                      ? "Chính xác! Bạn vừa trị dứt điểm nhóm lỗi này (3/3 ngữ cảnh)!"
                      : "Chính xác!"}
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-red-600" />
                  <span>Chưa đúng — Đáp án chuẩn: {current.answer}</span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-slate-700">{current.rationaleVi}</p>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Câu tiếp theo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
