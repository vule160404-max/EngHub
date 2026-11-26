"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  BookMarked,
  CheckSquare,
  Clock,
  FileArchive,
  FileCheck2,
  Filter,
  GraduationCap,
  Headphones,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ExamCard } from "@/components/ExamCard";
import { useToast } from "@/components/ToastProvider";
import type { PublicExamItem } from "@/lib/catalog";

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
  const [page, setPage] = useState<number>(1);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [recentExams, setRecentExams] = useState<RecentExam[]>([]);

  const [items, setItems] = useState<PublicExamItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [fetching, setFetching] = useState<boolean>(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bundleBusy, setBundleBusy] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlQ = new URLSearchParams(window.location.search).get("q");
      if (urlQ) setSearchQuery(urlQ);
      try {
        const raw = localStorage.getItem("enghub_recent_exams");
        if (raw) setRecentExams(JSON.parse(raw).slice(0, 4));
      } catch {
        // ignore storage errors
      }
    }
  }, []);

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
    setPage(1);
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
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      qs.set("page", String(page));
      qs.set("pageSize", "24");

      const res = await authFetch(`/api/exams?${qs.toString()}`);
      const data = await res.json();
      if (res.ok && data.ok) {
        setItems(data.items || []);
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
    searchQuery,
    page,
    authFetch,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadExams();
    }, 150);
    return () => clearTimeout(t);
  }, [loadExams]);

  const zipLimit =
    profile?.role === "admin" ? 50 : (entitlements?.capabilities.zipBundleLimit ?? 0);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < zipLimit) next.add(id);
      else showToast(`Gói hiện tại cho phép gộp tối đa ${zipLimit} đề mỗi lần.`, "warning");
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
          ? `Đã đạt giới hạn lưu (${data.limit} tài liệu). Nâng cấp gói để lưu nhiều hơn.`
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
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang tải không gian học tập...
      </div>
    );
  }

  const sidebarContent = (
    <div className="space-y-6">
      <div>
        <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Chương trình học
        </p>
        <div className="space-y-1">
          {[
            { id: "all", label: "Tất cả tài liệu", icon: Layers },
            { id: "entrance_10", label: "Thi vào 10", icon: GraduationCap },
            { id: "university", label: "THPT Quốc Gia", icon: BookMarked },
            { id: "global_success", label: "Global Success (6–12)", icon: Sparkles },
            { id: "ielts", label: "IELTS", icon: Filter },
          ].map((nav) => {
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
                  setMobileDrawerOpen(false);
                }}
                className={`eh-press flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium ${
                  active
                    ? "bg-blue-50 text-blue-700 font-semibold"
                    : isComingSoon
                      ? "text-slate-400 hover:bg-slate-100/70"
                      : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{nav.label}</span>
                </span>
                {isComingSoon ? (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    Sắp ra mắt
                  </span>
                ) : (
                  <span className={`text-xs ${active ? "text-blue-600 font-semibold" : "text-slate-400"}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {level === "global_success" && (
        <div>
          <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Khối lớp Global Success
          </p>
          <div className="grid grid-cols-3 gap-1.5 px-1">
            {[6, 7, 8, 9, 10, 11, 12].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setGrade(grade === String(g) ? "" : String(g));
                  setPage(1);
                }}
                className={`eh-press rounded-lg border px-2 py-1 text-xs font-semibold ${
                  grade === String(g)
                    ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Lớp {g}
              </button>
            ))}
          </div>
        </div>
      )}

      {recentExams.length > 0 && (
        <div className="border-t border-slate-200 pt-5">
          <p className="mb-2.5 flex items-center gap-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Đề vừa xem gần đây
          </p>
          <div className="space-y-1">
            {recentExams.map((r) => (
              <Link
                key={r.id}
                href={`/doc/${r.slug}`}
                className="block truncate rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-blue-700"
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
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(1);
        }}
        onSearchSubmit={() => loadExams()}
        onLogoReset={resetAllFilters}
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-22">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="eh-pop-in relative z-10 flex w-72 max-w-[85vw] flex-col bg-white p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-sm font-bold text-slate-900">Danh mục chương trình</span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {sidebarContent}
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1">
          {/* Mobile category drawer trigger + horizontal chips */}
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="eh-press inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Danh mục
            </button>
            {[
              { id: "all", label: "Tất cả" },
              { id: "entrance_10", label: "Thi vào 10" },
              { id: "university", label: "THPT QG" },
              { id: "global_success", label: "Global Success" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setLevel(t.id);
                  setPage(1);
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  level === t.id
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Upgraded Filter & Sort Bar */}
          <div className="mb-5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Dropdown selects (rounded-lg) */}
              <select
                value={provinceCode}
                onChange={(e) => {
                  setProvinceCode(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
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
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Tất cả Thầy/Cô & Nguồn</option>
                {(facets?.teachers || []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              {level === "global_success" && (
                <select
                  value={examPeriod}
                  onChange={(e) => {
                    setExamPeriod(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Tất cả kỳ kiểm tra</option>
                  <option value="midterm_1">Giữa kỳ 1</option>
                  <option value="final_1">Cuối kỳ 1</option>
                  <option value="midterm_2">Giữa kỳ 2</option>
                  <option value="final_2">Cuối kỳ 2</option>
                  <option value="review">Ôn tập / Đề cương</option>
                </select>
              )}

              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Mọi năm</option>
                {(facets?.years || []).map((y) => (
                  <option key={y} value={String(y)}>
                    Năm {y}
                  </option>
                ))}
              </select>

              <div className="hidden h-5 w-px bg-slate-200 sm:block" />

              {/* Toggle chips (rounded-full with icons) */}
              <button
                type="button"
                onClick={() => {
                  setHasAnswer((v) => !v);
                  setPage(1);
                }}
                className={`eh-press inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                  hasAnswer
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
                className={`eh-press inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                  hasAudio
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
                className={`eh-press inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                  officialOnly
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Đề chính thức
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="eh-press inline-flex h-8.5 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <span className="font-medium text-slate-500">
                Hiển thị <strong className="text-slate-900">{total}</strong> tài liệu phù hợp
              </span>

              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-500">Sắp xếp:</span>
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(1);
                  }}
                  className="h-7.5 rounded-md border border-slate-200 bg-[#f8fafc] px-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="code">Mã đề tăng dần</option>
                  <option value="newest">Năm mới nhất</option>
                  <option value="popular">Phổ biến nhất</option>
                  <option value="title">Tên A–Z</option>
                </select>
              </div>
            </div>
          </div>

          {/* Pro/Master Batch ZIP Bar */}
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
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="h-4 w-28 rounded bg-slate-100" />
                  <div className="mt-4 h-5 w-full rounded bg-slate-100" />
                  <div className="mt-2 h-5 w-3/4 rounded bg-slate-100" />
                  <div className="mt-8 h-7 w-full rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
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
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
              <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200">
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
      </div>

      <Footer />
    </div>
  );
}
