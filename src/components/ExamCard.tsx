"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Headphones,
  MapPin,
  Sparkles,
} from "lucide-react";
import type { PublicExamItem } from "@/lib/catalog";
import { preloadExamPages } from "@/lib/r2/page-urls";

interface ExamCardProps {
  exam: PublicExamItem;
  isUnlocked: boolean;
  isSaved: boolean;
  onToggleSave: (exam: PublicExamItem) => Promise<void>;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  staggerIndex?: number;
}

const LEVEL_BADGE: Record<string, { label: string; cls: string }> = {
  entrance_10: { label: "Thi vào 10", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  university: { label: "THPT QG", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  global_success: { label: "Global Success", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ielts: { label: "IELTS", cls: "bg-purple-50 text-purple-700 border-purple-200" },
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
    if (exam.isOfficial) {
      return `Đề thi chính thức vào 10 Tiếng Anh ${place}${yearText}`;
    }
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
  isUnlocked,
  isSaved,
  onToggleSave,
  selectable = false,
  selected = false,
  onToggleSelect,
  staggerIndex = 0,
}: ExamCardProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const badge = LEVEL_BADGE[exam.level] || LEVEL_BADGE.entrance_10;
  const duration = defaultDurationMinutes(exam.level);
  const headline = formatCardHeadline(exam);

  async function handleBookmarkClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (saving) return;
    setSaving(true);
    try {
      await onToggleSave(exam);
    } finally {
      setSaving(false);
    }
  }

  function warmExamRouteAndPages() {
    router.prefetch(`/doc/${exam.slug}`);
    preloadExamPages(exam, 1);
  }

  return (
    <article
      onMouseEnter={warmExamRouteAndPages}
      onFocus={warmExamRouteAndPages}
      onClick={() => router.push(`/doc/${exam.slug}`)}
      style={{ animationDelay: `${Math.min(staggerIndex, 6) * 20}ms` }}
      className={`eh-animate-in eh-card group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-4.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
        selected
          ? "border-blue-500 ring-2 ring-blue-100"
          : "border-slate-200/90 hover:border-blue-300"
      }`}
    >
      <div>
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {selectable && onToggleSelect && (
              <input
                type="checkbox"
                checked={selected}
                onClick={(e) => e.stopPropagation()}
                onChange={() => onToggleSelect(exam.id)}
                aria-label={`Chọn ${exam.title}`}
                className="mr-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            )}
            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
              {badge.label}
            </span>
            {exam.examCode && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {exam.examCode}
              </span>
            )}
            {exam.isOfficial && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <Sparkles className="h-3 w-3" />
                Chính thức
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleBookmarkClick}
            title={isSaved ? "Bỏ lưu tài liệu" : "Lưu nhanh vào thư viện"}
            aria-label={isSaved ? "Bỏ lưu tài liệu" : "Lưu nhanh vào thư viện"}
            className={`eh-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
              isSaved
                ? "border-amber-200 bg-amber-50 text-amber-600"
                : "border-slate-200 bg-white text-slate-400 hover:border-blue-300 hover:text-blue-600"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500 text-amber-500" : ""}`} />
          </button>
        </div>

        <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-slate-900 transition-colors group-hover:text-blue-600">
          {headline}
        </h3>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            {exam.sourceName}
          </span>
          {exam.pageCount ? (
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              {exam.pageCount} trang
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {duration} phút
          </span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700">
            <FileText className="h-3 w-3 text-blue-600" />
            PDF
          </span>
          {exam.hasAnswer && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
              <FileCheck2 className="h-3 w-3" />
              Đáp án
            </span>
          )}
          {exam.hasAudio && (
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-violet-700">
              <Headphones className="h-3 w-3" />
              MP3
            </span>
          )}
          {isUnlocked && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Đã mở khóa
            </span>
          )}
        </div>

        <span className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors group-hover:bg-blue-600 group-hover:text-white">
          Xem & Tải
        </span>
      </div>
    </article>
  );
}
