"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, ShieldAlert, XCircle } from "lucide-react";
import { isErrorFixMatch } from "@/lib/ielts/diff";
import type {
  ErrorDrillAttemptRecord,
  ErrorMasteryState,
  IeltsErrorDrill,
} from "@/lib/ielts/types";

interface ErrorDrillStudioProps {
  drills: IeltsErrorDrill[];
  mastery: Record<string, ErrorMasteryState>;
  drillResults?: Record<string, ErrorDrillAttemptRecord>;
  lastDrillId?: string;
  onSelectDrill?: (drillId: string) => void;
  onAttempt: (
    errorKey: string,
    contextTag: string,
    correct: boolean,
    meta?: { drillId: string; answerText: string },
  ) => boolean;
}

export function ErrorDrillStudio({
  drills,
  mastery,
  drillResults = {},
  lastDrillId,
  onSelectDrill,
  onAttempt,
}: ErrorDrillStudioProps) {
  const [filterMode, setFilterMode] = useState<string>("all");

  const filteredDrills = useMemo(() => {
    const base =
      filterMode === "all" ? drills : drills.filter((d) => d.drillMode === filterMode);
    // Keep stable order so question #1..#30 numbers never jump around; only prioritize uncompleted if user hasn't picked one
    return base;
  }, [drills, filterMode]);

  const firstUnansweredOrDefault = useMemo(() => {
    if (lastDrillId && filteredDrills.some((d) => d.id === lastDrillId)) {
      return lastDrillId;
    }
    const nextUnanswered = filteredDrills.find((d) => !drillResults[d.id]?.correct);
    return nextUnanswered?.id || filteredDrills[0]?.id || "";
  }, [filteredDrills, lastDrillId, drillResults]);

  const [selectedId, setSelectedId] = useState<string>(firstUnansweredOrDefault);
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [typedAnswer, setTypedAnswer] = useState<string>("");
  const [submitted, setSubmitted] = useState<{ correct: boolean; newlyMastered: boolean } | null>(
    null,
  );

  const currentIndex = Math.max(
    0,
    filteredDrills.findIndex((d) => d.id === selectedId),
  );
  const current = filteredDrills[currentIndex] || filteredDrills[0] || null;
  const savedAttempt = current ? drillResults[current.id] : undefined;

  // Hydrate previously saved answer when switching questions or after F5 reload
  useEffect(() => {
    if (!current) return;
    if (savedAttempt) {
      const isTyp = current.drillMode === "TYPING" || current.options.length === 0;
      if (isTyp) {
        setTypedAnswer(savedAttempt.answerText);
        setSelectedOption("");
      } else {
        setSelectedOption(savedAttempt.answerText);
        setTypedAnswer("");
      }
      setSubmitted({ correct: savedAttempt.correct, newlyMastered: false });
    } else {
      setSelectedOption("");
      setTypedAnswer("");
      setSubmitted(null);
    }
  }, [current?.id, savedAttempt?.updatedAtMs]); // eslint-disable-line react-hooks/exhaustive-deps

  const uniqueErrorKeys = useMemo(() => Array.from(new Set(drills.map((d) => d.errorKey))), [drills]);
  const masteredErrorCount = useMemo(
    () => uniqueErrorKeys.filter((k) => mastery[k]?.mastered).length,
    [uniqueErrorKeys, mastery],
  );
  const completedDrillsCount = useMemo(
    () => drills.filter((d) => drillResults[d.id]?.correct).length,
    [drills, drillResults],
  );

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
    const newlyMastered = onAttempt(current.errorKey, current.contextTag, correct, {
      drillId: current.id,
      answerText,
    });
    setSubmitted({ correct, newlyMastered });
  }

  function handleRetryCurrent() {
    setSubmitted(null);
    setSelectedOption("");
    setTypedAnswer("");
  }

  function handleNext() {
    // Jump to the next unanswered/wrong drill first, or otherwise the next sequential drill
    for (let offset = 1; offset <= filteredDrills.length; offset++) {
      const candidate = filteredDrills[(currentIndex + offset) % filteredDrills.length];
      if (candidate && !drillResults[candidate.id]?.correct) {
        setSelectedId(candidate.id);
        onSelectDrill?.(candidate.id);
        return;
      }
    }
    const next = filteredDrills[(currentIndex + 1) % filteredDrills.length];
    if (next) {
      setSelectedId(next.id);
      onSelectDrill?.(next.id);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Header Filter + Mastery Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `Tất cả (${drills.length})` },
            { id: "GRAMMAR_MCQ", label: "Trắc nghiệm ngữ pháp" },
            { id: "MINI_CASE", label: "Đọc hiểu" },
            { id: "TYPING", label: "Gõ chính xác" },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setFilterMode(m.id);
                const nextList =
                  m.id === "all" ? drills : drills.filter((d) => d.drillMode === m.id);
                const firstUnanswered = nextList.find((d) => !drillResults[d.id]?.correct);
                const nextId = firstUnanswered?.id || nextList[0]?.id || "";
                setSelectedId(nextId);
                onSelectDrill?.(nextId);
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

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 tabular-nums">
            Đã làm đúng: {completedDrillsCount}/{drills.length} câu
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 tabular-nums">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Trị dứt điểm: {masteredErrorCount}/{uniqueErrorKeys.length} nhóm lỗi
          </span>
        </div>
      </div>

      {/* Numbered Question Navigator Strip (shows ✓ for solved, ✕ for wrong, plain for new) */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xs">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500">
          <span>Bảng câu hỏi (nhớ trạng thái từng câu đã làm):</span>
          <span>
            Câu {currentIndex + 1}/{filteredDrills.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {filteredDrills.map((d, i) => {
            const active = d.id === current.id;
            const rec = drillResults[d.id];
            let btnCls = "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100";
            if (rec?.correct) {
              btnCls = "border-emerald-300 bg-emerald-50 text-emerald-800 font-bold";
            } else if (rec && !rec.correct) {
              btnCls = "border-rose-300 bg-rose-50 text-rose-800 font-bold";
            }
            if (active) {
              btnCls += " ring-2 ring-blue-600 ring-offset-1";
            }
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelectedId(d.id);
                  onSelectDrill?.(d.id);
                }}
                title={`Câu ${i + 1}: ${d.category} (${rec ? (rec.correct ? "Đã làm đúng" : "Làm sai") : "Chưa làm"})`}
                className={`flex h-7 min-w-7 items-center justify-center rounded-lg border px-1.5 text-xs tabular-nums transition-colors ${btnCls}`}
              >
                {i + 1}
                {rec ? (rec.correct ? "✓" : "✕") : ""}
              </button>
            );
          })}
        </div>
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
            {state.mastered ? "✅ Đã trị dứt điểm" : `Tiến độ ${state.contextsPassed.length}/3`}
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

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRetryCurrent}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Làm lại câu này
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Câu chưa làm tiếp theo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
