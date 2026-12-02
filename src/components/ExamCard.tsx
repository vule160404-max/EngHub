"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Download,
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

const LEVEL_BADGE: Record<string, string> = {
  entrance_10: "Vào 10",
  university: "THPT",
  global_success: "Global Success",
  ielts: "IELTS",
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

/**
 * Separates the exam headline and the serial number ("Đề 01") into two distinct parts
 * so titles never wrap mid-parenthesis like "(Đề \n số 1)".
 */
function formatCleanCardMeta(exam: PublicExamItem): {
  headline: string;
  serialTag: string | null;
  subLabel: string | null;
} {
  const serialMatch = exam.examCode?.match(/(\d{1,4})$/);
  const serialNum = serialMatch ? Number(serialMatch[1]) : null;
  const serialTag =
    serialNum !== null ? `Đề ${String(serialNum).padStart(2, "0")}` : null;
  const yearText = exam.year ? ` ${exam.year}` : "";

  if (exam.level === "entrance_10") {
    const place = exam.provinceName || exam.sourceName;
    if (exam.isOfficial) {
      return {
        headline: `Đề chính thức vào 10 · ${place}${yearText}`,
        serialTag,
        subLabel: "Sở GD&ĐT",
      };
    }
    if (exam.teacherName) {
      return {
        headline: `${exam.provinceName ? `${exam.provinceName} · ` : ""}${exam.teacherName}${yearText}`,
        serialTag,
        subLabel: "Đề luyện thi vào 10",
      };
    }
    return {
      headline: `Đề thi thử vào 10 · ${place}${yearText}`,
      serialTag,
      subLabel: null,
    };
  }

  if (exam.level === "university") {
    if (exam.isOfficial) {
      return {
        headline: `Đề chính thức THPT Quốc Gia${yearText}`,
        serialTag,
        subLabel: "Bộ GD&ĐT",
      };
    }
    return {
      headline: `Đề thi thử THPT · ${exam.sourceName}${yearText}`,
      serialTag,
      subLabel: null,
    };
  }

  if (exam.level === "global_success") {
    const period = exam.examPeriod ? PERIOD_LABEL[exam.examPeriod] : "Kiểm tra";
    const grade = exam.grade ? `Lớp ${exam.grade}` : "";
    return {
      headline: `${period} ${grade} · Global Success${yearText}`.replace(/\s+/g, " ").trim(),
      serialTag,
      subLabel: null,
    };
  }

  return {
    headline: exam.title.replace(/\s*\(Đề\s*số\s*\d+\)\s*$/i, "").trim(),
    serialTag,
    subLabel: null,
  };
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
  const levelLabel = LEVEL_BADGE[exam.level] || "Vào 10";
  const { headline, serialTag, subLabel } = formatCleanCardMeta(exam);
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
    "line-clamp-2 text-left text-[15px] font-semibold leading-snug text-[#141413] after:absolute after:inset-0 after:content-[''] group-hover:text-[#C6613F] transition-colors";

  return (
    <article
      onMouseEnter={warm}
      style={{ animationDelay: `${Math.min(staggerIndex, 6) * 16}ms` }}
      className={`eh-animate-in eh-card group relative flex flex-col justify-between rounded-xl border bg-white p-4 sm:p-5 ${
        selected
          ? "border-[#141413] ring-1 ring-[#141413]"
          : "border-[#E6E1D8] hover:border-[#BDB6A8]"
      }`}
    >
      <div>
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="eh-mono whitespace-nowrap rounded border border-[#E6E1D8] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#57544E]">
              {levelLabel}
            </span>
            {serialTag && (
              <span className="eh-mono whitespace-nowrap rounded bg-[#141413] px-2 py-0.5 text-[11px] font-semibold text-[#FAF8F5]">
                {serialTag}
              </span>
            )}
            {exam.isOfficial && (
              <span className="eh-mono whitespace-nowrap rounded border border-[#E5C1B5] bg-[#FDF2EE] px-2 py-0.5 text-[11px] font-semibold text-[#9E3F20]">
                Chính thức
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleBookmarkClick}
            title={isSaved ? "Bỏ lưu" : "Lưu đề"}
            aria-label={isSaved ? "Bỏ lưu" : "Lưu đề"}
            className={`eh-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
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

        <div className="eh-mono mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#858178]">
          {subLabel && <span>{subLabel}</span>}
          {exam.pageCount ? (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <FileText className="h-3 w-3" />
              {exam.pageCount} trang
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Clock className="h-3 w-3" />
            {defaultDurationMinutes(exam.level)} phút
          </span>
          {exam.downloadCount > 0 && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
              <Download className="h-3 w-3" />
              {exam.downloadCount.toLocaleString("vi-VN")} lượt tải
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F2EFE9] pt-3">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          {exam.hasAnswer && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[#EEF5F0] px-2 py-0.5 text-[#23633D]">
              <CheckCircle2 className="h-3 w-3" />
              Đáp án
            </span>
          )}
          {exam.hasAudio && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[#F3F0EA] px-2 py-0.5 text-[#57544E]">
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
          <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-semibold text-[#141413] group-hover:text-[#C6613F]">
            Mở đề
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    </article>
  );
}
