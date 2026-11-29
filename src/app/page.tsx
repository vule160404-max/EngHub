"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookMarked,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileArchive,
  GraduationCap,
  RotateCcw,
  Search,
  Sparkles,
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

const GOALS = [
  {
    id: "entrance_10",
    title: "Thi vào lớp 10",
    desc: "Đề các tỉnh, thành phố",
    icon: GraduationCap,
  },
  {
    id: "university",
    title: "Thi tốt nghiệp THPT",
    desc: "Đề thi thử và đề tham khảo",
    icon: BookMarked,
  },
] as const;

const SEARCH_HINTS = ["Hà Nội", "Hồ Chí Minh", "Đà Nẵng"];
const PAGE_SIZE = 24;

export default function HomePage() {
  const {
    firebaseReady,
    loading: authLoading,
    profile,
    entitlements,
    savedIds,
    setSavedLocal,
    authFetch,
  } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const [level, setLevel] = useState<string>("");
  const [provinceCode, setProvinceCode] = useState<string>("");
  const [teacher, setTeacher] = useState<string>("");
  const [year, setYear] = useState<string>("");
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [hasAnswer, setHasAnswer] = useState<boolean>(false);
  const [hasAudio, setHasAudio] = useState<boolean>(false);
  const [sort, setSort] = useState<string>("code");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const [items, setItems] = useState<PublicExamItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [fetching, setFetching] = useState<boolean>(false);
  const [recentExams, setRecentExams] = useState<RecentExam[]>([]);

  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bundleBusy, setBundleBusy] = useState<boolean>(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const urlQ = sp.get("q");
    const urlLevel = sp.get("level");
    if (urlQ) {
      setSearchQuery(urlQ);
      setDebouncedSearch(urlQ.trim());
    }
    if (urlLevel === "entrance_10" || urlLevel === "university") setLevel(urlLevel);
    try {
      const raw = localStorage.getItem("enghub_recent_exams");
      if (raw) setRecentExams(JSON.parse(raw).slice(0, 3));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!authLoading && (!firebaseReady || !profile)) {
      router.replace("/login");
    }
  }, [authLoading, firebaseReady, profile, router]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;
    const t = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchQuery, debouncedSearch]);

  const loadExams = useCallback(async () => {
    if (!profile) return;
    setFetching(true);
    try {
      const qs = new URLSearchParams();
      if (level) qs.set("level", level);
      if (provinceCode) qs.set("provinceCode", provinceCode);
      if (teacher) qs.set("teacher", teacher);
      if (year) qs.set("year", year);
      if (officialOnly) qs.set("official", "true");
      if (hasAnswer) qs.set("hasAnswer", "true");
      if (hasAudio) qs.set("hasAudio", "true");
      if (sort !== "code") qs.set("sort", sort);
      if (debouncedSearch) qs.set("q", debouncedSearch);
      qs.set("page", String(page));
      qs.set("pageSize", String(PAGE_SIZE));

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
  }, [profile, level, provinceCode, teacher, year, officialOnly, hasAnswer, hasAudio, sort, debouncedSearch, page, authFetch]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const hasActiveFilters = Boolean(
    level || provinceCode || teacher || year || officialOnly || hasAnswer || hasAudio || debouncedSearch,
  );

  function resetAll() {
    setLevel("");
    setProvinceCode("");
    setTeacher("");
    setYear("");
    setOfficialOnly(false);
    setHasAnswer(false);
    setHasAudio(false);
    setSort("code");
    setSearchQuery("");
    setDebouncedSearch("");
    setPage(1);
  }

  function goToPage(next: number) {
    setPage(next);
    const top = resultsRef.current?.getBoundingClientRect().top ?? 0;
    window.scrollTo({ top: window.scrollY + top - 130, behavior: "auto" });
  }

  const zipLimit =
    profile?.role === "admin" ? 50 : (entitlements?.capabilities.zipBundleLimit ?? 0);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < zipLimit) next.add(id);
      else showToast(`Mỗi lần chỉ chọn tối đa ${zipLimit} đề.`, "warning");
      return next;
    });
  }

  async function handleQuickSave(exam: PublicExamItem) {
    if (savedIds.has(exam.id)) {
      const res = await authFetch(`/api/library?type=saved&id=${encodeURIComponent(exam.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSavedLocal(exam.id, false);
        showToast("Đã bỏ lưu đề khỏi Thư viện.", "info");
      }
      return;
    }

    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_exam", examId: exam.id, titleSnapshot: exam.title }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(
        data.error === "BOOKMARK_LIMIT_REACHED"
          ? `Bạn đã lưu đủ ${data.limit} đề.`
          : "Chưa lưu được đề lúc này.",
        "warning",
      );
      return;
    }
    setSavedLocal(exam.id, true);
    showToast("Đã lưu đề vào Thư viện của bạn.", "success");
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
        showToast(err.error || "Chưa tạo được file ZIP.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `enghub-${selectedIds.size}-de.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đang tải ${selectedIds.size} đề (ZIP).`, "success");
    } finally {
      setBundleBusy(false);
    }
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <div className="h-14 border-b border-slate-200 bg-white" />
        <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-8 sm:px-6">
          <div className="eh-skeleton h-24 rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="eh-skeleton h-28 rounded-2xl" />
            <div className="eh-skeleton h-28 rounded-2xl" />
            <div className="eh-skeleton h-28 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const givenName = profile.displayName.trim().split(/\s+/).slice(-1)[0] || "bạn";
  const selectClass =
    "h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
  const chipClass = (on: boolean) =>
    `eh-press inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold ${
      on
        ? "border-blue-600 bg-blue-600 text-white"
        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-8 sm:px-6">
        {/* 1. Welcome + search */}
        <section>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Xin chào {givenName}, hôm nay bạn muốn ôn gì?
          </h1>
          <p className="mt-1.5 text-base text-slate-600">
            Chọn mục tiêu bên dưới, hoặc gõ tên tỉnh/thành để tìm đề nhanh.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDebouncedSearch(searchQuery.trim());
              setPage(1);
            }}
            className="mt-5 flex max-w-2xl gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ví dụ: Hà Nội, Hồ Chí Minh, Vũ Mai Phương…"
                aria-label="Tìm đề thi"
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100"
              />
            </div>
            <button
              type="submit"
              className="eh-press h-12 shrink-0 rounded-xl bg-blue-600 px-6 text-base font-bold text-white hover:bg-blue-700"
            >
              Tìm đề
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">Gợi ý:</span>
            {SEARCH_HINTS.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => {
                  setSearchQuery(hint);
                  setDebouncedSearch(hint);
                  setPage(1);
                }}
                className="eh-press rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
              >
                {hint}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Goal cards */}
        <section className="mt-8" aria-labelledby="goal-heading">
          <h2 id="goal-heading" className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Bạn đang ôn thi gì?
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {GOALS.map((goal) => {
              const Icon = goal.icon;
              const active = level === goal.id;
              const count = facets?.countsByLevel?.[goal.id];
              return (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setLevel(active ? "" : goal.id);
                    setProvinceCode("");
                    setPage(1);
                  }}
                  className={`eh-press eh-card flex items-center gap-4 rounded-2xl border-2 p-5 text-left ${
                    active
                      ? "border-blue-600 bg-blue-50"
                      : "border-transparent bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:border-slate-200"
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                      active ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-600"
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-lg font-extrabold text-slate-950">{goal.title}</span>
                    <span className="block text-sm text-slate-600">
                      {goal.desc}
                      {typeof count === "number" ? ` · ${count} đề` : ""}
                    </span>
                  </span>
                </button>
              );
            })}

            <Link
              href="/ielts"
              className="eh-press eh-card flex items-center gap-4 rounded-2xl border-2 border-transparent bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:border-violet-200"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Sparkles className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold text-slate-950">Luyện IELTS</span>
                <span className="block text-sm text-slate-600">Viết, từ vựng, nghe chép</span>
              </span>
              <ArrowRight className="h-5 w-5 shrink-0 text-violet-500" />
            </Link>
          </div>
        </section>

        {/* Continue where you left off */}
        {recentExams.length > 0 && (
          <section className="mt-8">
            <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-slate-500">
              <Clock className="h-4 w-4" />
              Tiếp tục xem
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {recentExams.map((r) => (
                <Link
                  key={r.id}
                  href={`/doc/${r.slug}`}
                  title={r.title}
                  className="eh-press max-w-full truncate rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 sm:max-w-sm"
                >
                  {r.title}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 3. Filters + results */}
        <section ref={resultsRef} className="mt-10" aria-labelledby="list-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="list-heading" className="text-xl font-extrabold text-slate-950">
                {debouncedSearch ? `Kết quả cho “${debouncedSearch}”` : "Danh sách đề"}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {fetching && items.length === 0 ? "Đang tải…" : `Có ${total} đề`}
              </p>
            </div>
            {zipLimit > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds(new Set());
                }}
                className={chipClass(selectMode)}
              >
                <CheckSquare className="h-4 w-4" />
                {selectMode ? "Thoát chế độ chọn" : "Chọn nhiều đề để tải ZIP"}
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(facets?.provinces?.length ?? 0) > 0 && (
              <select
                value={provinceCode}
                onChange={(e) => {
                  setProvinceCode(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo tỉnh, thành phố"
                className={selectClass}
              >
                <option value="">Tất cả tỉnh / thành phố</option>
                {facets?.provinces.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            {(facets?.teachers?.length ?? 0) > 0 && (
              <select
                value={teacher}
                onChange={(e) => {
                  setTeacher(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo thầy cô hoặc nguồn đề"
                className={selectClass}
              >
                <option value="">Tất cả Thầy/Cô &amp; Nguồn</option>
                {facets?.teachers.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo năm"
              className={selectClass}
            >
              <option value="">Mọi năm</option>
              {facets?.years.map((y) => (
                <option key={y} value={String(y)}>
                  Năm {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={officialOnly}
              onClick={() => {
                setOfficialOnly((v) => !v);
                setPage(1);
              }}
              className={chipClass(officialOnly)}
            >
              Đề chính thức
            </button>
            <button
              type="button"
              aria-pressed={hasAnswer}
              onClick={() => {
                setHasAnswer((v) => !v);
                setPage(1);
              }}
              className={chipClass(hasAnswer)}
            >
              Có đáp án
            </button>
            <button
              type="button"
              aria-pressed={hasAudio}
              onClick={() => {
                setHasAudio((v) => !v);
                setPage(1);
              }}
              className={chipClass(hasAudio)}
            >
              Có file nghe
            </button>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sắp xếp"
              className={`${selectClass} sm:ml-auto`}
            >
              <option value="code">Sắp xếp: Mặc định</option>
              <option value="newest">Mới nhất</option>
              <option value="popular">Nhiều người xem</option>
              <option value="title">Tên A → Z</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAll}
                className="eh-press inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <RotateCcw className="h-4 w-4" />
                Xóa lọc
              </button>
            )}
          </div>

          <div className="mt-5">
            {fetching && items.length === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="eh-skeleton h-44 rounded-2xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-lg font-bold text-slate-900">Chưa tìm thấy đề phù hợp</p>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                  Thử bỏ bớt bộ lọc, gõ ngắn hơn (ví dụ chỉ tên tỉnh), hoặc gửi yêu cầu để chúng mình bổ sung đề bạn cần.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAll}
                      className="eh-press rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                    >
                      Xóa tất cả bộ lọc
                    </button>
                  )}
                  <Link
                    href="/library"
                    className="eh-press rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Gửi yêu cầu bổ sung đề
                  </Link>
                </div>
              </div>
            ) : (
              <div
                className={`grid gap-4 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 ${
                  fetching ? "opacity-60" : "opacity-100"
                }`}
              >
                {items.map((exam, idx) => (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    isSaved={savedIds.has(exam.id)}
                    onToggleSave={handleQuickSave}
                    selectable={selectMode}
                    selected={selectedIds.has(exam.id)}
                    onToggleSelect={toggleSelect}
                    staggerIndex={idx}
                  />
                ))}
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Phân trang">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(Math.max(1, page - 1))}
                className="eh-press inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Trang trước
              </button>
              <span className="text-sm font-semibold text-slate-600 tabular-nums">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                className="eh-press inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Trang sau
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </section>
      </main>

      {/* Bulk download bar */}
      {selectMode && selectedIds.size > 0 && (
        <div className="eh-pop-in fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
            <span className="pl-2 text-sm font-bold text-slate-900 tabular-nums">
              Đã chọn {selectedIds.size}/{zipLimit} đề
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Bỏ chọn
              </button>
              <button
                type="button"
                disabled={bundleBusy}
                onClick={handleDownloadBundle}
                className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <FileArchive className="h-4 w-4" />
                {bundleBusy ? "Đang nén…" : "Tải ZIP"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
