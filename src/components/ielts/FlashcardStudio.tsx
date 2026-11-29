"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, EyeOff, RotateCw, Search, Volume2 } from "lucide-react";
import { highlightWordInExample, makeCardClozeHtml, speakText } from "@/lib/ielts/diff";
import { isCardDue, type Sm2Quality } from "@/lib/ielts/srs";
import type { IeltsVocabItem, Sm2CardState } from "@/lib/ielts/types";

interface FlashcardStudioProps {
  cards: IeltsVocabItem[];
  sm2: Record<string, Sm2CardState>;
  hiddenIds: string[];
  accent: "en-GB" | "en-US";
  onReview: (vocabId: string, quality: Sm2Quality) => void;
  onHideCard: (vocabId: string) => void;
}

type CardFaceMode = "word" | "cloze" | "audio";

export function FlashcardStudio({
  cards,
  sm2,
  hiddenIds,
  accent,
  onReview,
  onHideCard,
}: FlashcardStudioProps) {
  const [topic, setTopic] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [faceMode, setFaceMode] = useState<CardFaceMode>("word");
  const [flipped, setFlipped] = useState<boolean>(false);
  const [cursor, setCursor] = useState<number>(0);

  const topics = useMemo(
    () => Array.from(new Set(cards.map((c) => c.topic))).sort((a, b) => a.localeCompare(b)),
    [cards],
  );

  const visibleCards = useMemo(() => {
    const hiddenSet = new Set(hiddenIds);
    const q = searchQuery.trim().toLowerCase();
    const filtered = cards.filter((c) => {
      if (hiddenSet.has(c.id)) return false;
      if (topic !== "all" && c.topic !== topic) return false;
      if (q) {
        return (
          c.word.toLowerCase().includes(q) ||
          c.meaning.toLowerCase().includes(q) ||
          c.topic.toLowerCase().includes(q)
        );
      }
      return true;
    });
    // Prioritize cards due today first
    const due = filtered.filter((c) => isCardDue(sm2[c.id]));
    const later = filtered.filter((c) => !isCardDue(sm2[c.id]));
    return [...due, ...later];
  }, [cards, hiddenIds, topic, searchQuery, sm2]);

  const dueCount = useMemo(
    () => visibleCards.filter((c) => isCardDue(sm2[c.id])).length,
    [visibleCards, sm2],
  );

  const learnedCount = useMemo(
    () => visibleCards.filter((c) => (sm2[c.id]?.reps ?? 0) >= 1).length,
    [visibleCards, sm2],
  );

  const activeCard = visibleCards[cursor % Math.max(1, visibleCards.length)] || null;

  const handleGrade = useCallback(
    (quality: Sm2Quality) => {
      if (!activeCard) return;
      // When a due card is graded Good/Easy, it moves from the `due` head of visibleCards to `later`,
      // so the next due card shifts into the same `cursor` index! Only advance cursor if the card stays due (quality === 0) or no cards are due.
      const wasDue = isCardDue(sm2[activeCard.id]);
      onReview(activeCard.id, quality);
      setFlipped(false);
      if (!wasDue || quality === 0) {
        setCursor((c) => (visibleCards.length > 1 ? (c + 1) % visibleCards.length : 0));
      } else {
        setCursor(0);
      }
    },
    [activeCard, onReview, sm2, visibleCards.length],
  );

  // Keyboard shortcuts: Space to flip, 1..4 to grade when flipped
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && e.key >= "1" && e.key <= "4") {
        e.preventDefault();
        handleGrade((Number(e.key) - 1) as Sm2Quality);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, handleGrade]);

  // Auto-speak in audio-first mode
  useEffect(() => {
    if (faceMode === "audio" && activeCard && !flipped) {
      speakText(activeCard.word.split("(")[0].trim(), accent, 0.95);
    }
  }, [faceMode, activeCard, flipped, accent]);

  const cardState = activeCard ? sm2[activeCard.id] : undefined;
  const speakWord = () => {
    if (!activeCard) return;
    speakText(activeCard.word.split("(")[0].trim(), accent, 0.95);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Top Controls & Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setCursor(0);
              setFlipped(false);
            }}
            aria-label="Lọc chủ đề từ vựng"
            className="h-8.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="all">Tất cả chủ đề ({visibleCards.length})</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCursor(0);
                setFlipped(false);
              }}
              placeholder="Tìm từ vựng hoặc nghĩa..."
              aria-label="Tìm từ vựng hoặc nghĩa"
              className="h-8.5 w-44 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none sm:w-52"
            />
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-[11px] font-semibold">
            {(
              [
                { id: "word", label: "Mặt từ" },
                { id: "cloze", label: "Đục lỗ" },
                { id: "audio", label: "Nghe trước" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setFaceMode(m.id);
                  setFlipped(false);
                }}
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  faceMode === m.id
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
          <span className="text-blue-700">Cần ôn hôm nay: {dueCount}</span>
          <span className="text-emerald-700">Đã học: {learnedCount}/{visibleCards.length}</span>
        </div>
      </div>

      {!activeCard ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="mt-2 text-sm font-bold text-slate-900">
            {searchQuery.trim()
              ? `Không tìm thấy thẻ nào khớp với “${searchQuery.trim()}”`
              : "Không còn thẻ nào trong chủ đề này"}
          </p>
          {(searchQuery.trim() || topic !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setTopic("all");
                setCursor(0);
              }}
              className="eh-press mt-3 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              Xóa bộ lọc tìm kiếm
            </button>
          )}
        </div>
      ) : (
        /* Main Flashcard */
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
              {activeCard.topic}
            </span>
            {cardState ? (
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                Đã học ({cardState.reps} lần · hẹn ôn: {cardState.dueDate})
              </span>
            ) : (
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                Thẻ mới
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {cardState && cardState.lapses >= 2 && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                Từ hay quên ({cardState.lapses})
              </span>
            )}
            <button
              type="button"
              onClick={speakWord}
              className="eh-press inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Nghe ({accent})
            </button>
            <button
              type="button"
              onClick={() => {
                onHideCard(activeCard.id);
                setFlipped(false);
              }}
              title="Ẩn thẻ đã thuộc hẳn"
              className="eh-press rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-slate-700"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Front Content */}
        <div
          onClick={() => setFlipped((v) => !v)}
          className="mt-6 flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center transition-colors hover:border-blue-300 hover:bg-blue-50/30"
        >
          {faceMode === "word" && (
            <div className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              {activeCard.word}
            </div>
          )}

          {faceMode === "cloze" && (
            <div
              className="max-w-xl text-base leading-relaxed font-medium text-slate-800 [&_.cloze-blank]:mx-1 [&_.cloze-blank]:rounded [&_.cloze-blank]:bg-blue-100 [&_.cloze-blank]:px-2 [&_.cloze-blank]:py-0.5 [&_.cloze-blank]:font-bold [&_.cloze-blank]:text-blue-700"
              dangerouslySetInnerHTML={{
                __html: makeCardClozeHtml(activeCard),
              }}
            />
          )}

          {faceMode === "audio" && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakWord();
                }}
                className="eh-press mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-md hover:bg-blue-700"
              >
                <Volume2 className="h-6 w-6" />
              </button>
              <p className="text-xs font-semibold text-slate-500">
                Nghe phát âm rồi bấm lật thẻ để kiểm tra
              </p>
            </div>
          )}

          {!flipped && (
            <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              <RotateCw className="h-3 w-3" />
              Bấm vào thẻ hoặc nhấn phím Space để xem nghĩa &amp; ví dụ
            </span>
          )}
        </div>

        {/* Back Answer + SM-2 Grade Buttons */}
        {flipped ? (
          <div className="eh-animate-in mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {activeCard.word}
              </div>
              <div className="mt-1 text-base font-bold text-slate-900">{activeCard.meaning}</div>
              <div
                className="mt-2 text-sm leading-relaxed text-slate-700 [&_mark]:rounded [&_mark]:bg-amber-200/70 [&_mark]:px-1 [&_mark]:font-semibold"
                dangerouslySetInnerHTML={{
                  __html: highlightWordInExample(activeCard.example, activeCard.word),
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { q: 0 as Sm2Quality, keyNum: "1", label: "Quên", sub: "Ôn lại ngay", cls: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" },
                  { q: 1 as Sm2Quality, keyNum: "2", label: "Khó", sub: "1 ngày", cls: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100" },
                  { q: 2 as Sm2Quality, keyNum: "3", label: "Tốt", sub: "3 ngày+", cls: "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100" },
                  { q: 3 as Sm2Quality, keyNum: "4", label: "Dễ", sub: "7 ngày+", cls: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" },
                ]
              ).map((btn) => (
                <button
                  key={btn.q}
                  type="button"
                  onClick={() => handleGrade(btn.q)}
                  className={`eh-press flex flex-col items-center rounded-xl border px-3 py-2.5 text-center ${btn.cls}`}
                >
                  <span className="text-xs font-extrabold">
                    [{btn.keyNum}] {btn.label}
                  </span>
                  <span className="text-[10px] opacity-80">{btn.sub}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="eh-press rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Hiện đáp án (Space)
            </button>
          </div>
        )}
        </div>
      )}
    </div>
  );
}
