import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getPublishedCatalogSafe, PublicExamItem } from "@/lib/catalog";
import { computeDisplayDownloadCount } from "@/lib/download-stats";
import { getAdminDb } from "@/lib/firebase/admin";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const keyOrSlug = String(id || "").trim();
  if (!keyOrSlug) return apiJson(req, { ok: false, error: "INVALID_ID" }, 400);

  const hasBearer = /^bearer\s+.+/i.test(req.headers.get("authorization") || "");
  const auth = hasBearer ? await requireAuthenticatedUser(req) : null;

  const db = getAdminDb();
  let snap = await db.collection("exams").doc(keyOrSlug).get();

  if (!snap.exists) {
    const bySlug = await db
      .collection("exams")
      .where("slug", "==", keyOrSlug)
      .where("isPublished", "==", true)
      .limit(1)
      .get();
    if (!bySlug.empty) {
      snap = bySlug.docs[0];
    }
  }

  if (!snap.exists || snap.data()?.isPublished !== true) {
    return apiJson(req, { ok: false, error: "EXAM_NOT_FOUND" }, 404);
  }

  const d = snap.data()!;
  let isUnlocked = false;
  let saved: Record<string, unknown> | null = null;
  let folders: Array<Record<string, unknown>> = [];

  if (auth && auth.ok) {
    const userRef = db.collection("users").doc(auth.ctx.uid);
    const [unlockSnap, savedSnap, foldersSnap] = await Promise.all([
      userRef.collection("unlocked_exams").doc(snap.id).get(),
      userRef.collection("saved_exams").doc(snap.id).get(),
      userRef.collection("folders").orderBy("createdAtMs", "asc").limit(100).get(),
    ]);
    isUnlocked = unlockSnap.exists;
    saved = savedSnap.exists ? { id: savedSnap.id, ...savedSnap.data() } : null;
    folders = foldersSnap.docs.map((f) => ({ id: f.id, ...f.data() }));
  }

  // Compute adjacent (prev/next) and related exams from cached catalog
  const catalog = await getPublishedCatalogSafe();
  const sameTrackPool = catalog.exams.filter((e) => e.level === (d.level || "entrance_10"));
  const currentIdx = sameTrackPool.findIndex((e) => e.id === snap.id);
  const prevItem = currentIdx > 0 ? sameTrackPool[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < sameTrackPool.length - 1
      ? sameTrackPool[currentIdx + 1]
      : null;

  const relatedExams: PublicExamItem[] = [];
  const targetProvince = d.provinceCode || null;
  const targetTeacher = d.teacherName || null;

  for (const cand of sameTrackPool) {
    if (cand.id === snap.id) continue;
    if (
      (targetProvince && cand.provinceCode === targetProvince) ||
      (targetTeacher && cand.teacherName === targetTeacher)
    ) {
      relatedExams.push(cand);
      if (relatedExams.length >= 6) break;
    }
  }
  if (relatedExams.length < 6) {
    for (const cand of sameTrackPool) {
      if (cand.id === snap.id || relatedExams.some((r) => r.id === cand.id)) continue;
      relatedExams.push(cand);
      if (relatedExams.length >= 6) break;
    }
  }

  return apiJson(req, {
    ok: true,
    isGuestPreview: !(auth && auth.ok),
    exam: {
      id: snap.id,
      slug: String(d.slug || snap.id),
      title: String(d.title || "Tài liệu Tiếng Anh"),
      level: d.level || "entrance_10",
      category: d.category || "exam",
      grade: typeof d.grade === "number" ? d.grade : null,
      examPeriod: d.examPeriod || null,
      provinceCode: d.provinceCode || null,
      provinceName: d.provinceName || null,
      teacherName: d.teacherName || null,
      sourceName: String(d.sourceName || "Nguồn Tổng Hợp"),
      sourceGroup: d.sourceGroup || "aggregated",
      examCode: d.examCode || null,
      year: typeof d.year === "number" ? d.year : null,
      isOfficial: d.isOfficial === true,
      accessGroup: d.accessGroup === "early_access" ? "early_access" : "standard",
      hasAnswer: d.hasAnswer === true,
      hasAudio: d.hasAudio === true,
      pageCount:
        typeof d.pageCount === "number" && d.pageCount > 0
          ? d.pageCount
          : typeof d.examPageCount === "number" && d.examPageCount > 0
            ? d.examPageCount
            : null,
      examPageCount:
        typeof d.examPageCount === "number" && d.examPageCount > 0 ? d.examPageCount : null,
      answerPageCount:
        typeof d.answerPageCount === "number" && d.answerPageCount > 0 ? d.answerPageCount : null,
      pagesVersion: typeof d.pagesVersion === "number" ? d.pagesVersion : null,
      viewCount: Number(d.viewCount || 0),
      downloadCount: computeDisplayDownloadCount({
        examId: snap.id,
        isOfficial: d.isOfficial === true,
        realDownloadCount: Number(d.downloadCount || 0),
        createdAtMs: typeof d.createdAtMs === "number" ? d.createdAtMs : null,
      }),
    },
    prevExam: prevItem ? { id: prevItem.id, slug: prevItem.slug, title: prevItem.title } : null,
    nextExam: nextItem ? { id: nextItem.id, slug: nextItem.slug, title: nextItem.title } : null,
    relatedExams,
    isUnlocked,
    saved,
    folders,
  });
}
