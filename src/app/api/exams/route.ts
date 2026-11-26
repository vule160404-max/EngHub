import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getPublishedCatalogSafe } from "@/lib/catalog";
import { normalizeText } from "@/lib/r2/parser";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const catalog = await getPublishedCatalogSafe();
  const sp = req.nextUrl.searchParams;

  const level = (sp.get("level") || "").trim();
  const category = (sp.get("category") || "").trim();
  const gradeParam = sp.get("grade");
  const grade = gradeParam ? Number(gradeParam) : null;
  const examPeriod = (sp.get("examPeriod") || "").trim();
  const provinceCode = (sp.get("provinceCode") || "").trim().toUpperCase();
  const teacher = (sp.get("teacher") || "").trim();
  const source = (sp.get("source") || "").trim();
  const yearParam = sp.get("year");
  const year = yearParam ? Number(yearParam) : null;
  const hasAnswer = sp.get("hasAnswer") === "true";
  const hasAudio = sp.get("hasAudio") === "true";
  const officialOnly = sp.get("official") === "true";
  const sort = (sp.get("sort") || "code").trim();
  const q = normalizeText(sp.get("q") || "");

  const page = Math.max(1, Number(sp.get("page") || 1) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(sp.get("pageSize") || 24) || 24));

  const countsByLevel: Record<string, number> = {
    all: catalog.exams.length,
    entrance_10: 0,
    university: 0,
    global_success: 0,
    ielts: 0,
    topic: 0,
  };

  const provincesMap = new Map<string, string>();
  const teachersSet = new Set<string>();
  const yearsSet = new Set<number>();

  for (const item of catalog.exams) {
    countsByLevel[item.level] = (countsByLevel[item.level] || 0) + 1;
    if (item.category === "topic") countsByLevel.topic += 1;
    if (!level || level === "all" || item.level === level) {
      if (item.provinceCode && item.provinceName) {
        provincesMap.set(item.provinceCode, item.provinceName);
      }
      if (item.teacherName) teachersSet.add(item.teacherName);
      if (item.year) yearsSet.add(item.year);
    }
  }

  const qTokens = q ? q.split(" ").filter(Boolean) : [];

  const filtered = catalog.exams.filter((item) => {
    if (level && level !== "all" && item.level !== level) return false;
    if (category && item.category !== category) return false;
    if (grade !== null && !Number.isNaN(grade) && item.grade !== grade) return false;
    if (examPeriod && item.examPeriod !== examPeriod) return false;
    if (provinceCode && item.provinceCode !== provinceCode) return false;
    if (teacher && item.teacherName !== teacher) return false;
    if (source && item.sourceName !== source) return false;
    if (year !== null && !Number.isNaN(year) && item.year !== year) return false;
    if (hasAnswer && !item.hasAnswer) return false;
    if (hasAudio && !item.hasAudio) return false;
    if (officialOnly && !item.isOfficial) return false;
    if (qTokens.length > 0 && !qTokens.every((tok) => item.searchText.includes(tok))) return false;
    return true;
  });

  if (sort === "newest") {
    filtered.sort(
      (a, b) => (b.year ?? 0) - (a.year ?? 0) || a.examSortOrder - b.examSortOrder,
    );
  } else if (sort === "popular") {
    filtered.sort(
      (a, b) =>
        b.downloadCount + b.viewCount - (a.downloadCount + a.viewCount) ||
        a.examSortOrder - b.examSortOrder,
    );
  } else if (sort === "title") {
    filtered.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  } else {
    filtered.sort((a, b) => a.examSortOrder - b.examSortOrder || a.title.localeCompare(b.title, "vi"));
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  const provinces = Array.from(provincesMap.entries())
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  return apiJson(req, {
    ok: true,
    total,
    page: safePage,
    pageSize,
    totalPages,
    items,
    facets: {
      countsByLevel,
      provinces,
      teachers: Array.from(teachersSet).sort((a, b) => a.localeCompare(b, "vi")),
      years: Array.from(yearsSet).sort((a, b) => b - a),
    },
  });
}
