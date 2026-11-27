import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const keyOrSlug = String(id || "").trim();
  if (!keyOrSlug) return apiJson(req, { ok: false, error: "INVALID_ID" }, 400);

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
  const userRef = db.collection("users").doc(auth.ctx.uid);
  const [unlockSnap, savedSnap, foldersSnap] = await Promise.all([
    userRef.collection("unlocked_exams").doc(snap.id).get(),
    userRef.collection("saved_exams").doc(snap.id).get(),
    userRef.collection("folders").orderBy("createdAtMs", "asc").limit(100).get(),
  ]);

  return apiJson(req, {
    ok: true,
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
      downloadCount: Number(d.downloadCount || 0),
    },
    isUnlocked: unlockSnap.exists,
    saved: savedSnap.exists ? { id: savedSnap.id, ...savedSnap.data() } : null,
    folders: foldersSnap.docs.map((f) => ({ id: f.id, ...f.data() })),
  });
}
