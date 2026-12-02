import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { apiJson, corsHeadersFor, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getEffectivePermissions, getVietnamDateKey } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { readR2ObjectBytes, resolveR2ObjectKey } from "@/lib/r2/client";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const perms = getEffectivePermissions(auth.ctx.profile);
  const maxAllowed = auth.ctx.profile.role === "admin" ? 50 : perms.capabilities.zipBundleLimit;

  if (maxAllowed <= 0) {
    return apiJson(req, { ok: false, error: "BUNDLE_REQUIRES_PRO_OR_MASTER" }, 403);
  }

  let body: { examIds?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const rawIds = Array.isArray(body.examIds) ? body.examIds : [];
  const examIds = Array.from(
    new Set(rawIds.map((id) => String(id || "").trim()).filter(Boolean)),
  );

  if (examIds.length === 0) {
    return apiJson(req, { ok: false, error: "NO_EXAMS_SELECTED" }, 400);
  }
  if (examIds.length > maxAllowed) {
    return apiJson(
      req,
      { ok: false, error: "BUNDLE_LIMIT_EXCEEDED", maxAllowed },
      400,
    );
  }

  const db = getAdminDb();
  const userRef = db.collection("users").doc(auth.ctx.uid);
  const examRefs = examIds.map((id) => db.collection("exams").doc(id));

  const txCheck = await db.runTransaction(async (tx) => {
    const [userSnap, ...examSnaps] = await Promise.all([
      tx.get(userRef),
      ...examRefs.map((r) => tx.get(r)),
    ]);

    const u = userSnap.data() || {};
    const nowMs = Date.now();
    const today = getVietnamDateKey(nowMs);
    const usedToday =
      u.dailyDownloadTracker?.date === today ? Number(u.dailyDownloadTracker.count || 0) : 0;

    if (
      auth.ctx.profile.role !== "admin" &&
      perms.dailyDownloadLimit !== null &&
      usedToday + examIds.length > perms.dailyDownloadLimit
    ) {
      return { ok: false as const, status: 429, error: "DAILY_LIMIT_REACHED" };
    }

    const docs: Array<{
      id: string;
      slug: string;
      title: string;
      objectKey: string;
      answerObjectKey: string | null;
      audioObjectKey: string | null;
    }> = [];

    for (const snap of examSnaps) {
      if (!snap.exists || snap.data()?.isPublished !== true) continue;
      const d = snap.data()!;
      if (d.objectKey) {
        docs.push({
          id: snap.id,
          slug: String(d.slug || snap.id),
          title: String(d.title || snap.id),
          objectKey: String(d.objectKey),
          answerObjectKey: d.answerObjectKey ? String(d.answerObjectKey) : null,
          audioObjectKey: d.audioObjectKey ? String(d.audioObjectKey) : null,
        });
        tx.update(snap.ref, {
          downloadCount: Number(d.downloadCount || 0) + 1,
        });
      }
    }

    if (docs.length === 0) {
      return { ok: false as const, status: 404, error: "NO_VALID_EXAMS" };
    }

    if (auth.ctx.profile.role !== "admin") {
      tx.update(userRef, {
        dailyDownloadTracker: { date: today, count: usedToday + docs.length },
      });
    }

    return { ok: true as const, docs };
  });

  if (!txCheck.ok) {
    return apiJson(req, { ok: false, error: txCheck.error }, txCheck.status);
  }

  try {
    revalidateTag("exams-catalog");
  } catch {
    // ignore outside Next.js cache runtime
  }

  const zip = new JSZip();

  for (const doc of txCheck.docs) {
    const folderName = (doc.slug || doc.id).slice(0, 80);
    const folder = zip.folder(folderName) || zip;

    const mainKey = await resolveR2ObjectKey(doc.objectKey);
    if (mainKey) {
      const bytes = await readR2ObjectBytes(mainKey);
      const name = mainKey.split("/").pop() || "de-thi.pdf";
      folder.file(name, bytes);
    }

    if (doc.answerObjectKey) {
      const ansKey = await resolveR2ObjectKey(doc.answerObjectKey);
      if (ansKey) {
        const bytes = await readR2ObjectBytes(ansKey);
        const name = ansKey.split("/").pop() || "dap-an.pdf";
        folder.file(name, bytes);
      }
    }

    if (doc.audioObjectKey) {
      const audKey = await resolveR2ObjectKey(doc.audioObjectKey);
      if (audKey) {
        const bytes = await readR2ObjectBytes(audKey);
        const name = audKey.split("/").pop() || "audio.mp3";
        folder.file(name, bytes);
      }
    }
  }

  const zipBytes = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

  return new NextResponse(new Uint8Array(zipBytes), {
    status: 200,
    headers: {
      ...corsHeadersFor(req),
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="enghub-bundle-${txCheck.docs.length}.zip"`,
    },
  });
}
