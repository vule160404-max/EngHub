import { NextRequest, NextResponse } from "next/server";
import { apiJson, corsHeadersFor, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { evaluateExamAccess } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { createR2SignedGetUrl, resolveR2ObjectKey } from "@/lib/r2/client";
import { getOrCreatePreviewPdf } from "@/lib/r2/preview";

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
  const examId = String(id || "").trim();
  if (!examId) return apiJson(req, { ok: false, error: "INVALID_EXAM_ID" }, 400);

  const db = getAdminDb();
  const examRef = db.collection("exams").doc(examId);
  const examSnap = await examRef.get();
  if (!examSnap.exists || examSnap.data()?.isPublished !== true) {
    return apiJson(req, { ok: false, error: "EXAM_NOT_FOUND" }, 404);
  }

  const exam = examSnap.data()!;
  const unlockedSnap = await db
    .collection("users")
    .doc(auth.ctx.uid)
    .collection("unlocked_exams")
    .doc(examId)
    .get();

  const isUnlockedByUser = unlockedSnap.exists;
  const decision = evaluateExamAccess({
    profile: auth.ctx.profile,
    isUnlockedByUser,
    examAccessGroup: exam.accessGroup === "early_access" ? "early_access" : "standard",
    kind: "exam",
    disposition: "inline",
  });

  if (decision.reasonIfBlocked === "EARLY_ACCESS_PRO_REQUIRED") {
    return apiJson(req, { ok: false, error: "EARLY_ACCESS_PRO_REQUIRED" }, 403);
  }

  const rawKey = String(exam.objectKey || "").trim();
  if (!rawKey) return apiJson(req, { ok: false, error: "MISSING_OBJECT_KEY" }, 404);

  const resolvedKey = await resolveR2ObjectKey(rawKey);
  if (!resolvedKey) return apiJson(req, { ok: false, error: "R2_OBJECT_NOT_FOUND" }, 404);

  // Best-effort view count increment (non-blocking)
  examRef.update({ viewCount: Number(exam.viewCount || 0) + 1 }).catch(() => undefined);

  if (decision.canViewFullExam && req.nextUrl.searchParams.get("mode") !== "stream-preview") {
    const fileName = resolvedKey.split("/").pop() || `${exam.slug || examId}.pdf`;
    const url = await createR2SignedGetUrl({
      objectKey: resolvedKey,
      fileName,
      disposition: "inline",
      expiresInSeconds: 300,
    });
    return apiJson(req, {
      ok: true,
      mode: "full",
      url,
      totalPages: typeof exam.pageCount === "number" ? exam.pageCount : null,
      isUnlocked: true,
    });
  }

  // Strictly serve truncated 2-3 page PDF binary for un-unlocked free users
  const preview = await getOrCreatePreviewPdf(examId, resolvedKey);
  if (typeof exam.pageCount !== "number" && preview.totalPages > 0) {
    examRef.update({ pageCount: preview.totalPages }).catch(() => undefined);
  }

  const knownTotal = typeof exam.pageCount === "number" ? exam.pageCount : preview.totalPages;
  const headers = {
    ...corsHeadersFor(req),
    "Content-Type": "application/pdf",
    "Content-Disposition": "inline; filename=\"preview.pdf\"",
    "X-Preview-Mode": "truncated",
    "X-Preview-Pages": String(preview.previewPages),
    "X-Total-Pages": String(knownTotal),
    "Cache-Control": "private, max-age=300",
  };

  return new NextResponse(Buffer.from(preview.bytes), { status: 200, headers });
}
