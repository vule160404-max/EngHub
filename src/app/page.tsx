"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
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
    code: "01",
    title: "Thi vào lớp 10",
    desc: "Đề các Sở GD&ĐT tỉnh, thành phố",
    icon: GraduationCap,
  },
  {
    id: "university",
    code: "02",
    title: "Tốt nghiệp THPT",
    desc: "Đề chính thức & thi thử toàn quốc",
    icon: BookMarked,
  },
] as const;

const SEARCH_HINTS = ["Hà Nội", "Hồ Chí Minh", "Đà Nẵng", "Chuyên"];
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
  }, [
    profile,
    level,
    provinceCode,
    teacher,
    year,
    officialOnly,
    hasAnswer,
    hasAudio,
    sort,
    debouncedSearch,
    page,
    authFetch,
  ]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const hasActiveFilters = Boolean(
    level ||
      provinceCode ||
      teacher ||
      year ||
      officialOnly ||
      hasAnswer ||
      hasAudio ||
      debouncedSearch,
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
      <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
        <div className="h-14 border-b border-[#E6E1D8] bg-[#FAF8F5]" />
        <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-8 sm:px-6">
          <div className="eh-skeleton h-24 rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="eh-skeleton h-28 rounded-xl" />
            <div className="eh-skeleton h-28 rounded-xl" />
            <div className="eh-skeleton h-28 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  const givenName = profile.displayName.trim().split(/\s+/).slice(-1)[0] || "bạn";
  const selectClass =
    "h-10 rounded-lg border border-[#E6E1D8] bg-white px-3 text-xs font-medium text-[#141413] focus:border-[#141413] focus:outline-none";
  const chipClass = (on: boolean) =>
    `eh-press inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold ${
      on
        ? "border-[#141413] bg-[#141413] text-[#FAF8F5]"
        : "border-[#E6E1D8] bg-white text-[#57544E] hover:border-[#C7C0B3] hover:text-[#141413]"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-9 sm:px-6">
        {/* 1. Editorial Minimalist Greeting + Command Search */}
        <section className="max-w-2xl">
          <p className="eh-mono text-[11px] font-medium uppercase tracking-widest text-[#858178]">
            Không gian ôn luyện · EngHub Archive
          </p>
          <h1 className="eh-serif mt-1.5 text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
            Xin chào {givenName}, hôm nay bạn muốn luyện đề nào?
          </h1>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDebouncedSearch(searchQuery.trim());
              setPage(1);
            }}
            className="mt-5 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#858178]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tỉnh/thành, trường chuyên, thầy cô (VD: Hà Nội, Vũ Mai Phương)…"
                aria-label="Tìm đề thi"
                className="h-11 w-full rounded-lg border border-[#D4CEC3] bg-white pl-10 pr-4 text-sm text-[#141413] placeholder:text-[#858178] focus:border-[#141413] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="eh-press h-11 shrink-0 rounded-lg bg-[#141413] px-5 text-sm font-semibold text-[#FAF8F5] hover:bg-[#2C2B28]"
            >
              Tìm đề
            </button>
          </form>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="eh-mono text-[11px] text-[#858178]">Gợi ý nhanh:</span>
            {SEARCH_HINTS.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => {
                  setSearchQuery(hint);
                  setDebouncedSearch(hint);
                  setPage(1);
                }}
                className="eh-press rounded-md border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#57544E] hover:border-[#141413] hover:text-[#141413]"
              >
                {hint}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Minimalist Track Switcher */}
        <section className="mt-8" aria-labelledby="goal-heading">
          <div className="grid gap-3 sm:grid-cols-3">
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
                  className={`eh-press eh-card flex items-start justify-between rounded-xl border p-4 text-left ${
                    active
                      ? "border-[#141413] bg-[#141413] text-[#FAF8F5]"
                      : "border-[#E6E1D8] bg-white text-[#141413] hover:border-[#C7C0B3]"
                  }`}
                >
                  <div>
                    <span
                      className={`eh-mono text-[11px] ${
                        active ? "text-[#D4CEC3]" : "text-[#858178]"
                      }`}
                    >
                      /{goal.code}
                    </span>
                    <span className="mt-1 block text-base font-semibold">
                      {goal.title}
                    </span>
                    <span
                      className={`mt-0.5 block text-xs ${
                        active ? "text-[#E6E1D8]" : "text-[#57544E]"
                      }`}
                    >
                      {goal.desc}
                      {typeof count === "number" ? ` · ${count} đề` : ""}
                    </span>
                  </div>
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      active ? "text-[#C6613F]" : "text-[#858178]"
                    }`}
                  />
                </button>
              );
            })}

            <Link
              href="/ielts"
              className="eh-press eh-card group flex items-start justify-between rounded-xl border border-[#E6E1D8] bg-white p-4 text-left hover:border-[#C6613F]"
            >
              <div>
                <span className="eh-mono text-[11px] text-[#C6613F]">/03 · AI STUDIO</span>
                <span className="mt-1 block text-base font-semibold text-[#141413] group-hover:text-[#C6613F]">
                  Phòng luyện IELTS
                </span>
                <span className="mt-0.5 block text-xs text-[#57544E]">
                  Chấm Writing AI, từ vựng SM-2, sửa lỗi, nghe chép
                </span>
              </div>
              <ArrowUpRight className="h-5 w-5 shrink-0 text-[#C6613F]" />
            </Link>
          </div>
        </section>

        {/* Continue where you left off */}
        {recentExams.length > 0 && (
          <section className="mt-7">
            <h2 className="eh-mono flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#858178]">
              <Clock className="h-3.5 w-3.5" />
              Đọc gần đây
            </h2>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {recentExams.map((r) => (
                <Link
                  key={r.id}
                  href={`/doc/${r.slug}`}
                  title={r.title}
                  className="eh-press max-w-full truncate rounded-lg border border-[#E6E1D8] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] hover:border-[#141413] sm:max-w-sm"
                >
                  {r.title}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 3. Filters + results */}
        <section ref={resultsRef} className="mt-9" aria-labelledby="list-heading">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6E1D8] pb-3">
            <div>
              <h2 id="list-heading" className="eh-serif text-2xl font-semibold text-[#141413]">
                {debouncedSearch ? `Kết quả cho “${debouncedSearch}”` : "Kho đề thi"}
              </h2>
              <p className="eh-mono mt-0.5 text-xs text-[#858178]">
                {fetching && items.length === 0 ? "Đang tải dữ liệu…" : `${total} tài liệu`}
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
                <CheckSquare className="h-3.5 w-3.5" />
                {selectMode ? "Thoát chọn ZIP" : "Tải gộp nhiều đề (ZIP)"}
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
              Chính thức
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
              <option value="popular">Phổ biến</option>
              <option value="title">Tên A → Z</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAll}
                className="eh-press inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#9E3F20] hover:bg-[#FDF2EE]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Xóa lọc
              </button>
            )}
          </div>

          <div className="mt-5">
            {fetching && items.length === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="eh-skeleton h-44 rounded-xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4CEC3] bg-white p-10 text-center">
                <p className="eh-serif text-xl font-semibold text-[#141413]">
                  Chưa tìm thấy đề phù hợp
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#57544E]">
                  Thử bỏ bớt bộ lọc, gõ ngắn hơn (ví dụ chỉ tên tỉnh), hoặc gửi yêu cầu để Admin bổ sung đề bạn cần.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAll}
                      className="eh-press rounded-lg bg-[#141413] px-4 py-2 text-xs font-semibold text-[#FAF8F5] hover:bg-[#2C2B28]"
                    >
                      Xóa tất cả bộ lọc
                    </button>
                  )}
                  <Link
                    href="/library"
                    className="eh-press rounded-lg border border-[#E6E1D8] bg-white px-4 py-2 text-xs font-semibold text-[#141413] hover:bg-[#F3F0EA]"
                  >
                    Yêu cầu bổ sung đề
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
                className="eh-press inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-3.5 text-xs font-semibold text-[#141413] hover:bg-[#F3F0EA] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Trước
              </button>
              <span className="eh-mono text-xs font-medium text-[#57544E] tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                className="eh-press inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-3.5 text-xs font-semibold text-[#141413] hover:bg-[#F3F0EA] disabled:opacity-40"
              >
                Sau
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </section>
      </main>

      {/* Bulk download bar */}
      {selectMode && selectedIds.size > 0 && (
        <div className="eh-pop-in fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border border-[#141413] bg-white p-3 shadow-xl">
            <span className="eh-mono pl-2 text-xs font-semibold text-[#141413] tabular-nums">
              Đã chọn {selectedIds.size}/{zipLimit} đề
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#57544E] hover:bg-[#F3F0EA]"
              >
                Bỏ chọn
              </button>
              <button
                type="button"
                disabled={bundleBusy}
                onClick={handleDownloadBundle}
                className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-4 py-2 text-xs font-semibold text-[#FAF8F5] hover:bg-[#2C2B28] disabled:opacity-60"
              >
                <FileArchive className="h-3.5 w-3.5" />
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
