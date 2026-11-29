"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
} from "lucide-react";
import type { PublicExamItem } from "@/lib/catalog";
import { preloadExamPages } from "@/lib/r2/page-urls";

interface ExamCardProps {
  exam: PublicExamItem;
  isSaved: boolean;
  onToggleSave: (exam: PublicExamItem) => Promise<void>;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  staggerIndex?: number;
}

const LEVEL_BADGE: Record<string, { label: string; code: string }> = {
  entrance_10: { label: "Thi vào 10", code: "G10" },
  university: { label: "THPT Quốc Gia", code: "THPT" },
  global_success: { label: "Global Success", code: "GS" },
  ielts: { label: "IELTS", code: "IELTS" },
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
    "line-clamp-3 text-left text-[15px] font-semibold leading-snug text-[#141413] after:absolute after:inset-0 after:content-[''] group-hover:text-[#C6613F] transition-colors";

  return (
    <article
      onMouseEnter={warm}
      style={{ animationDelay: `${Math.min(staggerIndex, 6) * 18}ms` }}
      className={`eh-animate-in eh-card group relative flex flex-col rounded-xl border bg-white p-5 ${
        selected
          ? "border-[#141413] ring-1 ring-[#141413]"
          : "border-[#E6E1D8] hover:border-[#C7C0B3]"
      }`}
    >
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="eh-mono rounded border border-[#E6E1D8] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#57544E]">
            {badge.label}
          </span>
          {exam.isOfficial && (
            <span className="eh-mono inline-flex items-center gap-1 rounded border border-[#E5C1B5] bg-[#FDF2EE] px-2 py-0.5 text-[11px] font-semibold text-[#9E3F20]">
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
          className={`eh-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
            isSaved
              ? "border-[#D9C8A9] bg-[#F5EFE2] text-[#8C651E]"
              : "border-[#E6E1D8] bg-white text-[#858178] hover:border-[#141413] hover:text-[#141413]"
          }`}
        >
          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-[#8C651E] text-[#8C651E]" : ""}`} />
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

      <div className="eh-mono mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#858178]">
        {exam.pageCount ? (
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3" />
            {exam.pageCount} trang
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {defaultDurationMinutes(exam.level)}m
        </span>
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 border-t border-[#F2EFE9] pt-3.5 mt-4">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          {exam.hasAnswer && (
            <span className="inline-flex items-center gap-1 rounded bg-[#EEF5F0] px-2 py-0.5 text-[#23633D]">
              <CheckCircle2 className="h-3 w-3" />
              Đáp án
            </span>
          )}
          {exam.hasAudio && (
            <span className="inline-flex items-center gap-1 rounded bg-[#F3F0EA] px-2 py-0.5 text-[#57544E]">
              <Headphones className="h-3 w-3" />
              Audio
            </span>
          )}
        </div>

        {selectable ? (
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded border text-xs text-white ${
              selected ? "border-[#141413] bg-[#141413]" : "border-[#D4CEC3] bg-white"
            }`}
            aria-hidden="true"
          >
            {selected ? "✓" : ""}
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#141413] group-hover:text-[#C6613F]">
            Mở đề
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    </article>
  );
}
