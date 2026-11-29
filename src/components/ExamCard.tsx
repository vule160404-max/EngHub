"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  Sparkles,
} from "lucide-react";
import type { PublicExamItem } from "@/lib/catalog";
import { preloadExamPages } from "@/lib/r2/page-urls";
import { useState } from "react";

interface ExamCardProps {
  exam: PublicExamItem;
  isSaved: boolean;
  onToggleSave: (exam: PublicExamItem) => Promise<void>;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  staggerIndex?: number;
}

const LEVEL_BADGE: Record<string, { label: string; cls: string }> = {
  entrance_10: { label: "Thi vào 10", cls: "bg-blue-50 text-blue-700" },
  university: { label: "Thi THPT", cls: "bg-indigo-50 text-indigo-700" },
  global_success: { label: "Global Success", cls: "bg-emerald-50 text-emerald-700" },
  ielts: { label: "IELTS", cls: "bg-purple-50 text-purple-700" },
};

const PERIOD_LABEL: Record<string, string> = {
  midterm_1: "Giữa kỳ 1",
  final_1: "Cuối kỳ 1",
  midterm_2: "Giữa kỳ 2",
  final_2: "Cuối kỳ 2",
  review: "Ôn tập",
};

function defaultDurationMinutes(level: string): number {
  if (level === "university") return 50;
  if (level === "global_success") return 45;
  return 60;
}

function formatCardHeadline(exam: PublicExamItem): string {
  const serialMatch = exam.examCode?.match(/(\d{1,4})$/);
  const serialText = serialMatch ? ` (Đề số ${Number(serialMatch[1])})` : "";
  const yearText = exam.year ? ` ${exam.year}` : "";

  if (exam.level === "entrance_10") {
    const place = exam.provinceName || exam.sourceName;
    if (exam.isOfficial) return `Đề thi chính thức vào 10 Tiếng Anh ${place}${yearText}`;
    if (exam.teacherName) {
      return `Đề luyện thi vào 10 ${exam.provinceName ? `${exam.provinceName} ` : ""}— ${exam.teacherName}${yearText}${serialText}`;
    }
    return `Đề thi thử vào 10 Tiếng Anh ${place}${yearText}${serialText}`;
  }

  if (exam.level === "university") {
    if (exam.isOfficial) return `Đề thi chính thức THPT Quốc Gia Tiếng Anh${yearText}`;
    return `Đề luyện thi THPT Quốc Gia — ${exam.sourceName}${yearText}${serialText}`;
  }

  if (exam.level === "global_success") {
    const period = exam.examPeriod ? PERIOD_LABEL[exam.examPeriod] : "Kiểm tra";
    const grade = exam.grade ? `Lớp ${exam.grade}` : "";
    return `Đề ${period} Tiếng Anh ${grade} Global Success${yearText}${serialText}`.replace(/\s+/g, " ");
  }

  return exam.title;
}

export function ExamCard({
  exam,
  isSaved,
  onToggleSave,
  selectable = false,
  selected = false,
  onToggleSelect,
  staggerIndex = 0,
}: ExamCardProps) {
  const [saving, setSaving] = useState(false);
  const badge = LEVEL_BADGE[exam.level] || LEVEL_BADGE.entrance_10;
  const headline = formatCardHeadline(exam);
  const warm = () => preloadExamPages(exam, 1);

  async function handleBookmarkClick() {
    if (saving) return;
    setSaving(true);
    try {
      await onToggleSave(exam);
    } finally {
      setSaving(false);
    }
  }

  const titleClass =
    "line-clamp-3 text-left text-[15px] font-bold leading-snug text-slate-900 after:absolute after:inset-0 after:content-[''] group-hover:text-blue-700";

  return (
    <article
      onMouseEnter={warm}
      style={{ animationDelay: `${Math.min(staggerIndex, 6) * 20}ms` }}
      className={`eh-animate-in eh-card group relative flex flex-col rounded-2xl border bg-white p-5 ${
        selected ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-300"
      }`}
    >
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${badge.cls}`}>
            {badge.label}
          </span>
          {exam.isOfficial && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
              <Sparkles className="h-3 w-3" />
              Chính thức
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleBookmarkClick}
          title={isSaved ? "Bỏ lưu đề này" : "Lưu đề này vào Thư viện"}
          aria-label={isSaved ? "Bỏ lưu đề này" : "Lưu đề này vào Thư viện"}
          className={`eh-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
            isSaved
              ? "border-amber-200 bg-amber-50 text-amber-600"
              : "border-slate-200 bg-white text-slate-400 hover:border-blue-300 hover:text-blue-600"
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? "fill-amber-500 text-amber-500" : ""}`} />
        </button>
      </div>

      <h3 className="mt-3">
        {selectable && onToggleSelect ? (
          <button
            type="button"
            onClick={() => onToggleSelect(exam.id)}
            aria-pressed={selected}
            className={titleClass}
          >
            {headline}
          </button>
        ) : (
          <Link href={`/doc/${exam.slug}`} onFocus={warm} className={titleClass}>
            {headline}
          </Link>
        )}
      </h3>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {exam.pageCount ? (
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3.5 w-3.5" />
            {exam.pageCount} trang
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {defaultDurationMinutes(exam.level)} phút
        </span>
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 pt-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          {exam.hasAnswer && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Có đáp án
            </span>
          )}
          {exam.hasAudio && (
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-violet-700">
              <Headphones className="h-3.5 w-3.5" />
              Có file nghe
            </span>
          )}
        </div>

        {selectable ? (
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md border-2 text-white ${
              selected ? "border-blue-600 bg-blue-600" : "border-slate-300 bg-white"
            }`}
            aria-hidden="true"
          >
            {selected ? "✓" : ""}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-blue-600 transition-transform group-hover:translate-x-0.5">
            Xem đề
            <ArrowRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </article>
  );
}
