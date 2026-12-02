import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { apiJson, corsHeadersFor, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { computeDisplayDownloadCount } from "@/lib/download-stats";
import { evaluateExamAccess, getVietnamDateKey, UserEntitlementProfile } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  buildContentDisposition,
  createR2SignedGetUrl,
  readR2ObjectBytes,
  resolveR2ObjectKey,
} from "@/lib/r2/client";
import { FREE_OPEN_ACCESS_MODE, FREE_QUOTA_LIMIT } from "@/lib/plans";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const examId = String(id || "").trim();
  if (!examId) return apiJson(req, { ok: false, error: "INVALID_EXAM_ID" }, 400);

  let body: { kind?: string; disposition?: string; stream?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const kind = body.kind === "answer" || body.kind === "audio" ? body.kind : "exam";
  const disposition: "inline" | "attachment" =
    body.disposition === "inline" ? "inline" : "attachment";
  const streamBinary =
    body.stream === true || req.nextUrl.searchParams.get("stream") === "1";

  const db = getAdminDb();
  const examRef = db.collection("exams").doc(examId);
  const userRef = db.collection("users").doc(auth.ctx.uid);
  const unlockRef = userRef.collection("unlocked_exams").doc(examId);

  const txResult = await db.runTransaction(async (tx) => {
    const [examSnap, userSnap, unlockSnap] = await Promise.all([
      tx.get(examRef),
      tx.get(userRef),
      tx.get(unlockRef),
    ]);

    if (!examSnap.exists || examSnap.data()?.isPublished !== true) {
      return { ok: false as const, status: 404, code: "EXAM_NOT_FOUND" };
    }

    const exam = examSnap.data()!;
    const u = userSnap.data() || {};
    const nowMs = Date.now();
    const today = getVietnamDateKey(nowMs);

    const profile: UserEntitlementProfile = {
      uid: auth.ctx.uid,
      role: auth.ctx.profile.role,
      freeQuotaLimit: Number(u.freeQuotaLimit ?? FREE_QUOTA_LIMIT),
      freeDownloadsUsed: Number(u.freeDownloadsUsed ?? 0),
      subscription: u.subscription || null,
      dailyDownloadTracker: u.dailyDownloadTracker || null,
    };

    const isUnlockedByUser = unlockSnap.exists;
    const decision = evaluateExamAccess({
      profile,
      isUnlockedByUser,
      examAccessGroup: exam.accessGroup === "early_access" ? "early_access" : "standard",
      kind,
      disposition,
      nowMs,
    });

    if (decision.reasonIfBlocked) {
      const status = decision.reasonIfBlocked === "DAILY_LIMIT_REACHED" ? 429 : 403;
      return { ok: false as const, status, code: decision.reasonIfBlocked };
    }

    const rawKey =
      kind === "answer"
        ? String(exam.answerObjectKey || "").trim()
        : kind === "audio"
          ? String(exam.audioObjectKey || "").trim()
          : String(exam.objectKey || "").trim();

    if (!rawKey) {
      return { ok: false as const, status: 404, code: "FILE_NOT_AVAILABLE" };
    }

    // Mutate quota atomically inside transaction
    const isPaidOrAdmin =
      FREE_OPEN_ACCESS_MODE ||
      profile.role === "admin" ||
      (profile.subscription &&
        profile.subscription.planId !== "free" &&
        profile.subscription.status === "active" &&
        (profile.subscription.expiresAtMs === null || profile.subscription.expiresAtMs > nowMs));

    if (!isPaidOrAdmin && !isUnlockedByUser) {
      tx.set(unlockRef, {
        examId,
        titleSnapshot: String(exam.title || ""),
        source: "free_quota",
        unlockedAtMs: nowMs,
      });
      tx.update(userRef, {
        freeDownloadsUsed: profile.freeDownloadsUsed + 1,
      });
    } else if (isPaidOrAdmin && !FREE_OPEN_ACCESS_MODE && profile.role !== "admin" && disposition === "attachment") {
      const prevCount =
        profile.dailyDownloadTracker?.date === today ? profile.dailyDownloadTracker.count : 0;
      tx.update(userRef, {
        dailyDownloadTracker: {
          date: today,
          count: prevCount + 1,
        },
      });
      if (!isUnlockedByUser) {
        tx.set(unlockRef, {
          examId,
          titleSnapshot: String(exam.title || ""),
          source: "subscription",
          unlockedAtMs: nowMs,
        });
      }
    } else if (FREE_OPEN_ACCESS_MODE && !isUnlockedByUser) {
      tx.set(unlockRef, {
        examId,
        titleSnapshot: String(exam.title || ""),
        source: "open_access",
        unlockedAtMs: nowMs,
      });
    }

    const prevRealDownloads = Number(exam.downloadCount || 0);
    const nextRealDownloads =
      disposition === "attachment" ? prevRealDownloads + 1 : prevRealDownloads;

    if (disposition === "attachment") {
      tx.update(examRef, {
        downloadCount: nextRealDownloads,
      });
    }

    const displayDownloadCount = computeDisplayDownloadCount({
      examId,
      isOfficial: exam.isOfficial === true,
      realDownloadCount: nextRealDownloads,
      createdAtMs: typeof exam.createdAtMs === "number" ? exam.createdAtMs : null,
      nowMs,
    });

    return {
      ok: true as const,
      rawKey,
      title: String(exam.title || "tai-lieu"),
      newlyUnlocked: !isUnlockedByUser,
      displayDownloadCount,
    };
  });

  if (!txResult.ok) {
    return apiJson(req, { ok: false, error: txResult.code, code: txResult.code }, txResult.status);
  }

  if (disposition === "attachment") {
    try {
      revalidateTag("exams-catalog");
    } catch {
      // ignore outside Next.js cache runtime
    }
  }

  const resolvedKey = await resolveR2ObjectKey(txResult.rawKey);
  if (!resolvedKey) {
    return apiJson(req, { ok: false, error: "R2_OBJECT_NOT_FOUND" }, 404);
  }

  const ext = kind === "audio" ? ".mp3" : ".pdf";
  const fileName = resolvedKey.split("/").pop() || `${txResult.title}${ext}`;

  if (streamBinary) {
    try {
      const bytes = await readR2ObjectBytes(resolvedKey);
      const contentType =
        kind === "audio"
          ? "audio/mpeg"
          : "application/pdf";
      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          ...corsHeadersFor(req),
          "Content-Type": contentType,
          "Content-Disposition": buildContentDisposition(disposition, fileName),
          "X-File-Name": encodeURIComponent(fileName),
          "X-Newly-Unlocked": txResult.newlyUnlocked ? "1" : "0",
          "X-Download-Count": String(txResult.displayDownloadCount),
        },
      });
    } catch {
      return apiJson(req, { ok: false, error: "R2_READ_FAILED" }, 502);
    }
  }

  const url = await createR2SignedGetUrl({
    objectKey: resolvedKey,
    fileName,
    disposition,
    expiresInSeconds: 300,
  });

  return apiJson(req, {
    ok: true,
    url,
    fileName,
    kind,
    disposition,
    expiresIn: 300,
    newlyUnlocked: txResult.newlyUnlocked,
    downloadCount: txResult.displayDownloadCount,
  });
}
