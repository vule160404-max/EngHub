import { unstable_cache } from "next/cache";
import { computeDisplayDownloadCount } from "@/lib/download-stats";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { ExamCategory, ExamLevel, ExamPeriod, SourceGroup } from "./r2/parser";

export interface PublicExamItem {
  id: string;
  slug: string;
  title: string;
  level: ExamLevel;
  category: ExamCategory;
  grade: number | null;
  examPeriod: ExamPeriod | null;
  provinceCode: string | null;
  provinceName: string | null;
  teacherName: string | null;
  sourceName: string;
  sourceGroup: SourceGroup;
  examCode: string | null;
  examSortOrder: number;
  year: number | null;
  isOfficial: boolean;
  accessGroup: "standard" | "early_access";
  hasAnswer: boolean;
  hasAudio: boolean;
  pageCount: number | null;
  examPageCount: number | null;
  answerPageCount: number | null;
  pagesVersion: number | null;
  viewCount: number;
  downloadCount: number;
  searchText: string;
}

interface CachedExamItem extends PublicExamItem {
  rawDownloadCount: number;
  createdAtMs: number | null;
}

const fetchCatalogFromFirestore = unstable_cache(
  async (): Promise<CachedExamItem[]> => {
    const db = getAdminDb();
    const snap = await db.collection("exams").where("isPublished", "==", true).get();
    const list: CachedExamItem[] = snap.docs.map((doc) => {
      const d = doc.data();
      const examPageCount =
        typeof d.examPageCount === "number" && d.examPageCount > 0 ? d.examPageCount : null;
      const answerPageCount =
        typeof d.answerPageCount === "number" && d.answerPageCount > 0 ? d.answerPageCount : null;
      const pageCount =
        typeof d.pageCount === "number" && d.pageCount > 0 ? d.pageCount : examPageCount;
      const rawDownloadCount = Number(d.downloadCount || 0);
      const createdAtMs = typeof d.createdAtMs === "number" ? d.createdAtMs : null;
      return {
        id: doc.id,
        slug: String(d.slug || doc.id),
        title: String(d.title || "Tài liệu Tiếng Anh"),
        level: (d.level || "entrance_10") as ExamLevel,
        category: (d.category || "exam") as ExamCategory,
        grade: typeof d.grade === "number" ? d.grade : null,
        examPeriod: (d.examPeriod || null) as ExamPeriod | null,
        provinceCode: d.provinceCode ? String(d.provinceCode) : null,
        provinceName: d.provinceName ? String(d.provinceName) : null,
        teacherName: d.teacherName ? String(d.teacherName) : null,
        sourceName: String(d.sourceName || "Nguồn Tổng Hợp"),
        sourceGroup: (d.sourceGroup || "aggregated") as SourceGroup,
        examCode: d.examCode ? String(d.examCode) : null,
        examSortOrder: Number(d.examSortOrder || 9999999),
        year: typeof d.year === "number" ? d.year : null,
        isOfficial: d.isOfficial === true,
        accessGroup: d.accessGroup === "early_access" ? "early_access" : "standard",
        // Never include R2 objectKey / answerObjectKey / audioObjectKey in cached public catalog
        hasAnswer: d.hasAnswer === true,
        hasAudio: d.hasAudio === true,
        pageCount,
        examPageCount,
        answerPageCount,
        pagesVersion: typeof d.pagesVersion === "number" ? d.pagesVersion : null,
        viewCount: Number(d.viewCount || 0),
        downloadCount: rawDownloadCount,
        rawDownloadCount,
        createdAtMs,
        searchText: String(d.searchText || ""),
      };
    });

    list.sort((a, b) => a.examSortOrder - b.examSortOrder || a.title.localeCompare(b.title));
    return list;
  },
  ["exams-catalog-v2"],
  { tags: ["exams-catalog"], revalidate: 300 },
);

export async function getPublishedCatalogSafe(): Promise<{
  configured: boolean;
  exams: PublicExamItem[];
}> {
  if (!isFirebaseAdminConfigured()) {
    return { configured: false, exams: [] };
  }
  const cached = await fetchCatalogFromFirestore();
  const nowMs = Date.now();
  const exams: PublicExamItem[] = cached.map(({ rawDownloadCount, createdAtMs, ...item }) => ({
    ...item,
    downloadCount: computeDisplayDownloadCount({
      examId: item.id,
      isOfficial: item.isOfficial,
      realDownloadCount: rawDownloadCount,
      createdAtMs,
      nowMs,
    }),
  }));
  return { configured: true, exams };
}
