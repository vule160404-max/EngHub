"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Headphones, RotateCcw, Volume2 } from "lucide-react";
import { computeWordDiff, isTtsSupported, speakText, type DiffToken } from "@/lib/ielts/diff";
import type { DictationAttemptRecord, IeltsDictationItem } from "@/lib/ielts/types";

interface DictationStudioProps {
  items: IeltsDictationItem[];
  bestPct: Record<string, number>;
  attempts?: Record<string, DictationAttemptRecord>;
  lastDictationId?: string;
  onSelectDictation?: (dictationId: string) => void;
  accent: "en-GB" | "en-US";
  onScore: (dictationId: string, pct: number, inputText: string) => void;
}

export function DictationStudio({
  items,
  bestPct,
  attempts = {},
  lastDictationId,
  onSelectDictation,
  accent,
  onScore,
}: DictationStudioProps) {
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [rate, setRate] = useState<number>(1.0);

  const sections = useMemo(() => Array.from(new Set(items.map((x) => x.section))), [items]);
  const filtered = useMemo(
    () => (sectionFilter === "all" ? items : items.filter((x) => x.section === sectionFilter)),
    [items, sectionFilter],
  );

  const initialSelectedId = useMemo(() => {
    if (lastDictationId && filtered.some((x) => x.id === lastDictationId)) {
      return lastDictationId;
    }
    const firstUnfinished = filtered.find((x) => (bestPct[x.id] ?? 0) < 85);
    return firstUnfinished?.id || filtered[0]?.id || items[0]?.id || "";
  }, [filtered, items, lastDictationId, bestPct]);

  const [selectedId, setSelectedId] = useState<string>(initialSelectedId);
  const [inputText, setInputText] = useState<string>("");
  const [result, setResult] = useState<{
    tokens: DiffToken[];
    pct: number;
    wrongWords: string[];
  } | null>(null);

  const currentIndex = Math.max(
    0,
    filtered.findIndex((x) => x.id === selectedId),
  );
  const current = filtered[currentIndex] || filtered[0] || items[0];
  const savedAttempt = current ? attempts[current.id] : undefined;

  // Hydrate saved dictation text and diff result whenever switching sentence or after F5 reload
  useEffect(() => {
    if (!current) return;
    if (savedAttempt && savedAttempt.inputText.trim()) {
      setInputText(savedAttempt.inputText);
      setResult(computeWordDiff(savedAttempt.inputText, current.sentence));
    } else {
      setInputText("");
      setResult(null);
    }
  }, [current?.id, savedAttempt?.updatedAtMs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null;

  function playSentence(customRate = rate) {
    speakText(current.sentence, accent, customRate);
  }

  function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!inputText.trim()) return;
    const diff = computeWordDiff(inputText, current.sentence);
    setResult(diff);
    onScore(current.id, diff.pct, inputText.trim());
  }

  function goToNext() {
    for (let offset = 1; offset <= filtered.length; offset++) {
      const candidate = filtered[(currentIndex + offset) % filtered.length];
      if (candidate && (bestPct[candidate.id] ?? 0) < 85) {
        setSelectedId(candidate.id);
        onSelectDictation?.(candidate.id);
        return;
      }
    }
    const next = filtered[(currentIndex + 1) % filtered.length];
    if (next) {
      setSelectedId(next.id);
      onSelectDictation?.(next.id);
    }
  }

  const completedCount = items.filter((x) => (bestPct[x.id] ?? 0) >= 85).length;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Sentence List */}
      <aside className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs lg:col-span-4">
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-800">Danh sách câu nghe</span>
          <span className="font-semibold text-emerald-700 tabular-nums">
            Đạt ≥85%: {completedCount}/{items.length}
          </span>
        </div>

        <div className="mb-2.5 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSectionFilter("all")}
            className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
              sectionFilter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            Tất cả
          </button>
          {sections.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSectionFilter(s)}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                sectionFilter === s ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {s.replace("Listening ", "")}
            </button>
          ))}
        </div>

        <div className="max-h-[440px] space-y-1.5 overflow-y-auto pr-0.5">
          {filtered.map((item, idx) => {
            const active = item.id === current.id;
            const best = bestPct[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  onSelectDictation?.(item.id);
                }}
                className={`eh-press flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs ${
                  active
                    ? "border-blue-500 bg-blue-50/75 font-bold text-blue-950"
                    : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">
                    #{idx + 1} · {item.trapFocus}
                  </div>
                  <div className="text-[10px] font-medium text-slate-400">{item.section}</div>
                </div>
                {typeof best === "number" && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      best >= 85
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {best}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Dictation Player & Diff Box */}
      <div className="space-y-4 lg:col-span-8">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
                {current.section}
              </span>
              <span className="rounded-md bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Bẫy: {current.trapFocus}
              </span>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
              {[0.85, 1.0, 1.15].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRate(r)}
                  className={`rounded-lg px-2 py-1 tabular-nums ${
                    rate === r ? "bg-white text-blue-700 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>

          {/* Audio Play Box */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-violet-50/50 p-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => playSentence()}
                className="eh-press flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-sm hover:bg-violet-700"
              >
                <Volume2 className="h-5 w-5" />
              </button>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Nghe câu mẫu ({accent}) · Tốc độ {rate}x
                </div>
                <div className="text-xs text-slate-500">
                  {isTtsSupported()
                    ? "Bấm loa để nghe và gõ lại nguyên văn câu tiếng Anh bên dưới."
                    : "Trình duyệt hiện tại không hỗ trợ Web Speech TTS."}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => playSentence(0.8)}
              className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"
            >
              <Headphones className="h-3.5 w-3.5" />
              Nghe chậm 0.8x
            </button>
          </div>

          {/* Dictation Input */}
          <form onSubmit={handleCheck} className="mt-4 space-y-3">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={3}
              placeholder="Gõ chính xác những gì bạn vừa nghe được..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/60 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="eh-press rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  Chấm từng từ (Word Diff)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputText("");
                    setResult(null);
                  }}
                  className="eh-press inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Gõ lại
                </button>
              </div>

              <button
                type="button"
                onClick={goToNext}
                className="eh-press inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Câu tiếp theo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* Word-by-word Diff Result */}
          {result && (
            <div className="eh-animate-in mt-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <CheckCircle2
                    className={`h-4 w-4 ${result.pct >= 85 ? "text-emerald-600" : "text-amber-500"}`}
                  />
                  Độ chính xác: {result.pct}%
                </span>
                <span className="text-[11px] text-slate-500">
                  Xanh = đúng · Đỏ gạch = thừa · Vàng = thiếu
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 text-sm leading-relaxed">
                {result.tokens.map((tok, i) => {
                  if (tok.kind === "ok") {
                    return (
                      <span
                        key={i}
                        className="rounded bg-emerald-100/90 px-1.5 py-0.5 font-semibold text-emerald-900"
                      >
                        {tok.word}
                      </span>
                    );
                  }
                  if (tok.kind === "extra") {
                    return (
                      <span
                        key={i}
                        className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700 line-through"
                      >
                        {tok.word}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={i}
                      className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900"
                    >
                      {tok.word}
                    </span>
                  );
                })}
              </div>

              <div className="border-t border-slate-200/80 pt-2.5 text-xs text-slate-600">
                <div>
                  <strong className="text-slate-800">Câu chuẩn:</strong> {current.sentence}
                </div>
                <div className="mt-1">
                  <strong className="text-slate-800">Nghĩa tiếng Việt:</strong> {current.meaningVi}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
