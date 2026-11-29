"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  BookMarked,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileArchive,
  FileCheck2,
  Filter,
  GraduationCap,
  Headphones,
  LayoutGrid,
  Layers,
  ListTree,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ExamCard } from "@/components/ExamCard";
import { StitchedDocReader } from "@/components/StitchedDocReader";
import { useToast } from "@/components/ToastProvider";
import type { PublicExamItem } from "@/lib/catalog";
import { preloadExamPages } from "@/lib/r2/page-urls";

interface Facets {
  countsByLevel: Record<string, number>;
  provinces: Array<{ code: string; name: string }>;
  teachers: string[];
  years: number[];
}

interface RecentExam {
  id: string;
  slug: string;
  title: string;
}

const LEVEL_TABS = [
  { id: "all", label: "Tất cả", icon: Layers },
  { id: "entrance_10", label: "Thi vào 10", icon: GraduationCap },
  { id: "university", label: "THPT QG", icon: BookMarked },
  { id: "global_success", label: "Global Success (6–12)", icon: Sparkles },
  { id: "ielts", label: "IELTS", icon: Filter },
] as const;

export default function HomePage() {
  const {
    firebaseReady,
    loading: authLoading,
    profile,
    entitlements,
    unlockedIds,
    savedIds,
    setSavedLocal,
    authFetch,
  } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [viewMode, setViewMode] = useState<"vietjack" | "grid">("vietjack");
  const [level, setLevel] = useState<string>("all");
  const [grade, setGrade] = useState<string>("");
  const [examPeriod, setExamPeriod] = useState<string>("");
  const [provinceCode, setProvinceCode] = useState<string>("");
  const [teacher, setTeacher] = useState<string>("");
  const [year, setYear] = useState<string>("");
  const [hasAnswer, setHasAnswer] = useState<boolean>(false);
  const [hasAudio, setHasAudio] = useState<boolean>(false);
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [sort, setSort] = useState<string>("code");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [recentExams, setRecentExams] = useState<RecentExam[]>([]);

  const [items, setItems] = useState<PublicExamItem[]>([]);
  const [activeDocSlug, setActiveDocSlug] = useState<string>("");
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [fetching, setFetching] = useState<boolean>(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bundleBusy, setBundleBusy] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const urlQ = sp.get("q");
      const urlDoc = sp.get("doc");
      if (urlQ) {
        setSearchQuery(urlQ);
        setDebouncedSearch(urlQ.trim());
      }
      if (urlDoc) setActiveDocSlug(urlDoc);
      try {
        const raw = localStorage.getItem("enghub_recent_exams");
        if (raw) setRecentExams(JSON.parse(raw).slice(0, 4));
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;
    const t = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 140);
    return () => window.clearTimeout(t);
  }, [searchQuery, debouncedSearch]);

  useEffect(() => {
    if (!authLoading && (!firebaseReady || !profile)) {
      router.replace("/login");
    }
  }, [authLoading, firebaseReady, profile, router]);

  const resetAllFilters = useCallback(() => {
    setLevel("all");
    setGrade("");
    setExamPeriod("");
    setProvinceCode("");
    setTeacher("");
    setYear("");
    setHasAnswer(false);
    setHasAudio(false);
    setOfficialOnly(false);
    setSort("code");
    setSearchQuery("");
    setDebouncedSearch("");
    setPage(1);
    setActiveDocSlug("");
  }, []);

  const hasActiveFilters = Boolean(
    level !== "all" ||
      grade ||
      examPeriod ||
      provinceCode ||
      teacher ||
      year ||
      hasAnswer ||
      hasAudio ||
      officialOnly ||
      searchQuery.trim(),
  );

  const loadExams = useCallback(async () => {
    if (!profile) return;
    setFetching(true);
    try {
      const qs = new URLSearchParams();
      if (level !== "all") qs.set("level", level);
      if (grade) qs.set("grade", grade);
      if (examPeriod) qs.set("examPeriod", examPeriod);
      if (provinceCode) qs.set("provinceCode", provinceCode);
      if (teacher) qs.set("teacher", teacher);
      if (year) qs.set("year", year);
      if (hasAnswer) qs.set("hasAnswer", "true");
      if (hasAudio) qs.set("hasAudio", "true");
      if (officialOnly) qs.set("official", "true");
      if (sort !== "code") qs.set("sort", sort);
      if (debouncedSearch) qs.set("q", debouncedSearch);
      qs.set("page", String(page));
      qs.set("pageSize", viewMode === "vietjack" ? "36" : "24");

      const res = await authFetch(`/api/exams?${qs.toString()}`);
      const data = await res.json();
      if (res.ok && data.ok) {
        const list: PublicExamItem[] = data.items || [];
        setItems(list);
        setTotal(Number(data.total || 0));
        setTotalPages(Number(data.totalPages || 1));
        setFacets(data.facets || null);
      }
    } finally {
      setFetching(false);
    }
  }, [
    profile,
    level,
    grade,
    examPeriod,
    provinceCode,
    teacher,
    year,
    hasAnswer,
    hasAudio,
    officialOnly,
    sort,
    debouncedSearch,
    page,
    viewMode,
    authFetch,
  ]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const activeIndex = useMemo(() => {
    if (!items.length) return -1;
    if (activeDocSlug) {
      const idx = items.findIndex((x) => x.slug === activeDocSlug || x.id === activeDocSlug);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [items, activeDocSlug]);

  const activeExam = activeIndex >= 0 ? items[activeIndex] : null;
  const prevExam = activeIndex > 0 ? items[activeIndex - 1] : null;
  const nextExam =
    activeIndex >= 0 && activeIndex < items.length - 1 ? items[activeIndex + 1] : null;

  useEffect(() => {
    if (nextExam) preloadExamPages(nextExam, 2);
    if (prevExam) preloadExamPages(prevExam, 1);
  }, [nextExam, prevExam]);

  function selectExamInline(exam: PublicExamItem, switchToVietjack = false) {
    preloadExamPages(exam, 2);
    setActiveDocSlug(exam.slug);
    if (switchToVietjack) setViewMode("vietjack");
    setMobileDrawerOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("doc", exam.slug);
      window.history.replaceState({}, "", url.toString());
      window.scrollTo({ top: 0, behavior: "auto" });
      try {
        const raw = localStorage.getItem("enghub_recent_exams");
        const list: RecentExam[] = raw ? JSON.parse(raw) : [];
        const next = [
          { id: exam.id, slug: exam.slug, title: exam.title },
          ...list.filter((x) => x.id !== exam.id),
        ].slice(0, 5);
        localStorage.setItem("enghub_recent_exams", JSON.stringify(next));
        setRecentExams(next);
      } catch {
        // ignore storage errors
      }
    }
  }

  const zipLimit =
    profile?.role === "admin" ? 50 : (entitlements?.capabilities.zipBundleLimit ?? 0);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < zipLimit) next.add(id);
      else showToast(`Cho phép chọn gộp tối đa ${zipLimit} đề mỗi lần.`, "warning");
      return next;
    });
  }

  async function handleQuickSave(exam: PublicExamItem) {
    const currentlySaved = savedIds.has(exam.id);
    if (currentlySaved) {
      const res = await authFetch(`/api/library?type=saved&id=${encodeURIComponent(exam.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSavedLocal(exam.id, false);
        showToast("Đã bỏ lưu tài liệu khỏi thư viện.", "info");
      }
      return;
    }

    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_exam",
        examId: exam.id,
        titleSnapshot: exam.title,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(
        data.error === "BOOKMARK_LIMIT_REACHED"
          ? `Đã đạt giới hạn lưu (${data.limit} tài liệu).`
          : "Không thể lưu tài liệu lúc này.",
        "warning",
      );
      return;
    }
    setSavedLocal(exam.id, true);
    showToast("Đã lưu tài liệu vào Thư viện của bạn.", "success");
  }

  async function handleDownloadBundle() {
    if (selectedIds.size === 0) return;
    setBundleBusy(true);
    try {
      const res = await authFetch("/api/exams/bundle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examIds: Array.from(selectedIds) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Không tạo được file ZIP.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `enghub-combo-${selectedIds.size}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đang tải gói ${selectedIds.size} đề (ZIP).`, "success");
    } finally {
      setBundleBusy(false);
    }
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f4f6fa]">
        <div className="h-[60px] border-b border-slate-200/80 bg-white/95" />
        <div className="h-12 border-b border-slate-200/70 bg-white" />
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-5 px-4 py-5 sm:px-6">
          <div className="hidden w-72 shrink-0 space-y-4 lg:block xl:w-[324px]">
            <div className="eh-skeleton h-40 rounded-2xl border border-slate-200/80" />
            <div className="eh-skeleton h-96 rounded-2xl border border-slate-200/80" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="eh-skeleton h-28 rounded-2xl border border-slate-200/80" />
            <div className="eh-skeleton h-[560px] rounded-2xl border border-slate-200/80" />
          </div>
        </div>
      </div>
    );
  }

  const compactFiltersBlock = (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 gap-2">
        <select
          value={provinceCode}
          onChange={(e) => {
            setProvinceCode(e.target.value);
            setPage(1);
          }}
          className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 text-xs font-medium text-slate-800 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none"
        >
          <option value="">Tất cả Tỉnh / Thành phố</option>
          {(facets?.provinces || []).map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={teacher}
          onChange={(e) => {
            setTeacher(e.target.value);
            setPage(1);
          }}
          className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 text-xs font-medium text-slate-800 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none"
        >
          <option value="">Tất cả Thầy/Cô &amp; Nguồn</option>
          {(facets?.teachers || []).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        {level === "global_success" && (
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1">
              {[6, 7, 8, 9, 10, 11, 12].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGrade(grade === String(g) ? "" : String(g));
                    setPage(1);
                  }}
                  className={`rounded-md border px-1.5 py-1 text-[11px] font-semibold ${
                    grade === String(g)
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Lớp {g}
                </button>
              ))}
            </div>
            <select
              value={examPeriod}
              onChange={(e) => {
                setExamPeriod(e.target.value);
                setPage(1);
              }}
              className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800"
            >
              <option value="">Tất cả kỳ kiểm tra</option>
              <option value="midterm_1">Giữa kỳ 1</option>
              <option value="final_1">Cuối kỳ 1</option>
              <option value="midterm_2">Giữa kỳ 2</option>
              <option value="final_2">Cuối kỳ 2</option>
              <option value="review">Ôn tập / Đề cương</option>
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs font-medium text-slate-800"
          >
            <option value="">Mọi năm</option>
            {(facets?.years || []).map((y) => (
              <option key={y} value={String(y)}>
                Năm {y}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs font-medium text-slate-800"
          >
            <option value="code">Mã đề A–Z</option>
            <option value="newest">Năm mới nhất</option>
            <option value="popular">Phổ biến nhất</option>
            <option value="title">Tên A–Z</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setHasAnswer((v) => !v);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            hasAnswer
              ? "border-blue-500 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <FileCheck2 className="h-3 w-3" />
          Có Đáp án
        </button>
        <button
          type="button"
          onClick={() => {
            setHasAudio((v) => !v);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            hasAudio
              ? "border-blue-500 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Headphones className="h-3 w-3" />
          Audio
        </button>
        <button
          type="button"
          onClick={() => {
            setOfficialOnly((v) => !v);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            officialOnly
              ? "border-blue-500 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Chính thức
        </button>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
          >
            <RotateCcw className="h-3 w-3" />
            Đặt lại
          </button>
        )}
      </div>
    </div>
  );

  const vietjackSidebarTree = (
    <div className="space-y-3.5">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Lọc nhanh kho đề
          </span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums">
            {total} đề
          </span>
        </div>
        {compactFiltersBlock}
      </div>

      {/* VietJack-style Exam Directory List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <BookOpen className="h-3.5 w-3.5 text-blue-600" />
            Danh sách đề
            {fetching && items.length > 0 && (
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
            )}
          </span>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            Tr.{page}/{totalPages}
          </span>
        </div>

        {fetching && items.length === 0 ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="eh-skeleton h-12 rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Không có đề phù hợp bộ lọc.
          </div>
        ) : (
          <div
            className={`max-h-[380px] lg:max-h-[calc(100vh-405px)] min-h-[240px] divide-y divide-slate-100/90 overflow-y-auto transition-opacity duration-150 ${
              fetching ? "opacity-65" : "opacity-100"
            }`}
          >
            {items.map((item) => {
              const isActive = activeExam?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => preloadExamPages(item, 2)}
                  onFocus={() => preloadExamPages(item, 2)}
                  onClick={() => selectExamInline(item)}
                  className={`eh-press flex w-full items-start gap-2.5 border-l-[3px] px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? "border-l-blue-600 bg-blue-50/80 text-blue-900"
                      : "border-l-transparent hover:bg-slate-50/90 text-slate-700"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`line-clamp-2 text-xs leading-snug ${
                        isActive ? "font-bold text-blue-950" : "font-medium text-slate-800"
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {item.examCode && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                            isActive
                              ? "bg-blue-100/80 text-blue-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.examCode}
                        </span>
                      )}
                      {item.hasAnswer && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Đáp án
                        </span>
                      )}
                      {item.hasAudio && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">
                          <Headphones className="h-2.5 w-2.5" />
                          MP3
                        </span>
                      )}
                      {item.examPageCount && (
                        <span className="text-slate-400 tabular-nums">{item.examPageCount} tr</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-3 py-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="eh-press inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" />
              Trước
            </button>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="eh-press inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Sau
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {recentExams.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Vừa xem gần đây
          </p>
          <div className="space-y-1">
            {recentExams.map((r) => (
              <Link
                key={r.id}
                href={`/doc/${r.slug}`}
                className="block truncate rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
                title={r.title}
              >
                {r.title}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f6fa]">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(1);
        }}
        onSearchSubmit={() => setDebouncedSearch(searchQuery.trim())}
        onLogoReset={resetAllFilters}
      />

      {/* Horizontal Track Bar + View Switcher */}
      <div className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {LEVEL_TABS.map((nav) => {
              const Icon = nav.icon;
              const active = level === nav.id;
              const count = facets?.countsByLevel?.[nav.id] ?? 0;
              const isComingSoon = nav.id !== "all" && facets !== null && count === 0;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setLevel(nav.id);
                    setGrade("");
                    setExamPeriod("");
                    setPage(1);
                    setActiveDocSlug("");
                  }}
                  className={`eh-press inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : isComingSoon
                        ? "bg-slate-50 text-slate-400 hover:bg-slate-100"
                        : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{nav.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-white text-slate-500"
                    }`}
                  >
                    {isComingSoon ? "Sắp ra mắt" : count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1">
            <button
              type="button"
              onClick={() => setViewMode("vietjack")}
              className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                viewMode === "vietjack"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              Đọc trực tiếp
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`eh-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                viewMode === "grid"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Dạng thẻ
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === "vietjack" ? (
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-5 px-4 py-5 sm:px-6">
          {/* Desktop Left Tree Sidebar */}
          <aside className="hidden w-72 shrink-0 lg:block xl:w-[324px]">
            <div className="sticky top-[76px]">{vietjackSidebarTree}</div>
          </aside>

          {/* Mobile Drawer for Selecting Exams & Filters */}
          {mobileDrawerOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-slate-900/40"
                onClick={() => setMobileDrawerOpen(false)}
              />
              <div className="eh-pop-in relative z-10 flex w-80 max-w-[90vw] flex-col overflow-y-auto bg-[#f4f6fa] p-4 shadow-2xl">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    Danh sách đề &amp; Bộ lọc
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {vietjackSidebarTree}
              </div>
            </div>
          )}

          {/* Center VietJack Direct Reading Column */}
          <main className="min-w-0 flex-1">
            {/* Mobile Quick Selector Bar */}
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2 shadow-2xs lg:hidden">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Chọn đề / Lọc ({total})
              </button>
              <div className="flex items-center gap-1.5">
                {prevExam && (
                  <button
                    type="button"
                    onClick={() => selectExamInline(prevExam)}
                    className="eh-press rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    ‹ Trước
                  </button>
                )}
                {nextExam && (
                  <button
                    type="button"
                    onClick={() => selectExamInline(nextExam)}
                    className="eh-press rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Sau ›
                  </button>
                )}
              </div>
            </div>

            {fetching && !activeExam ? (
              <div className="space-y-4">
                <div className="eh-skeleton h-28 rounded-2xl border border-slate-200/80" />
                <div className="eh-skeleton h-[640px] rounded-2xl border border-slate-200/80" />
              </div>
            ) : activeExam ? (
              <StitchedDocReader
                exam={activeExam}
                isSaved={savedIds.has(activeExam.id)}
                onToggleSave={() => handleQuickSave(activeExam)}
                onPrevExam={prevExam ? () => selectExamInline(prevExam) : null}
                onNextExam={nextExam ? () => selectExamInline(nextExam) : null}
                prevExamTitle={prevExam?.title ?? null}
                nextExamTitle={nextExam?.title ?? null}
                standaloneHref={`/doc/${activeExam.slug}`}
              />
            ) : (
              <div className="eh-animate-in rounded-2xl border border-slate-200 bg-white p-12 text-center">
                <p className="text-base font-bold text-slate-900">
                  Không tìm thấy đề thi nào khớp bộ lọc hiện tại
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                  Thử bỏ bớt điều kiện lọc hoặc gửi yêu cầu để Admin bổ sung bộ đề bạn đang cần.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="eh-press rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Xóa toàn bộ bộ lọc
                    </button>
                  )}
                  <Link
                    href="/library"
                    className="eh-press rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Gửi yêu cầu bổ sung đề
                  </Link>
                </div>
              </div>
            )}
          </main>
        </div>
      ) : (
        /* Grid Catalog Mode */
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
          <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="grid gap-3 md:grid-cols-4">
              <select
                value={provinceCode}
                onChange={(e) => {
                  setProvinceCode(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800"
              >
                <option value="">Tất cả Tỉnh / Thành phố</option>
                {(facets?.provinces || []).map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={teacher}
                onChange={(e) => {
                  setTeacher(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800"
              >
                <option value="">Tất cả Thầy/Cô &amp; Nguồn</option>
                {(facets?.teachers || []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800"
              >
                <option value="">Mọi năm</option>
                {(facets?.years || []).map((y) => (
                  <option key={y} value={String(y)}>
                    Năm {y}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-xs font-semibold text-slate-800"
                >
                  <option value="code">Mã đề tăng dần</option>
                  <option value="newest">Năm mới nhất</option>
                  <option value="popular">Phổ biến nhất</option>
                  <option value="title">Tên A–Z</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHasAnswer((v) => !v);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    hasAnswer
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Có Đáp án
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasAudio((v) => !v);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    hasAudio
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5" />
                  Có Audio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOfficialOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    officialOnly
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Đề chính thức
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Đặt lại
                  </button>
                )}
              </div>
              <span className="font-medium text-slate-500">
                Hiển thị <strong className="text-slate-900">{total}</strong> tài liệu
              </span>
            </div>
          </div>

          {zipLimit > 0 && selectedIds.size > 0 && (
            <div className="eh-pop-in mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-900">
                <CheckSquare className="h-4 w-4 text-blue-600" />
                Đã chọn {selectedIds.size}/{zipLimit} đề để tải gộp
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-blue-100"
                >
                  Bỏ chọn
                </button>
                <button
                  type="button"
                  disabled={bundleBusy}
                  onClick={handleDownloadBundle}
                  className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <FileArchive className="h-3.5 w-3.5" />
                  {bundleBusy ? "Đang nén ZIP..." : "Tải Combo ZIP"}
                </button>
              </div>
            </div>
          )}

          {fetching ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((exam, idx) => (
                <ExamCard
                  key={exam.id}
                  exam={exam}
                  isUnlocked={unlockedIds.has(exam.id)}
                  isSaved={savedIds.has(exam.id)}
                  onToggleSave={handleQuickSave}
                  selectable={zipLimit > 0}
                  selected={selectedIds.has(exam.id)}
                  onToggleSelect={toggleSelect}
                  staggerIndex={idx}
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-7 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="eh-press rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Trang trước
              </button>
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="eh-press rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Trang sau
              </button>
            </div>
          )}
        </main>
      )}

      <Footer />
    </div>
  );
}
