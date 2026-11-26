import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getEffectivePermissions } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const userRef = db.collection("users").doc(auth.ctx.uid);

  const [unlockedSnap, savedSnap, foldersSnap] = await Promise.all([
    userRef.collection("unlocked_exams").orderBy("unlockedAtMs", "desc").limit(200).get(),
    userRef.collection("saved_exams").orderBy("updatedAtMs", "desc").limit(500).get(),
    userRef.collection("folders").orderBy("createdAtMs", "asc").limit(100).get(),
  ]);

  return apiJson(req, {
    ok: true,
    unlocked: unlockedSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    saved: savedSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    folders: foldersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const perms = getEffectivePermissions(auth.ctx.profile);
  const db = getAdminDb();
  const userRef = db.collection("users").doc(auth.ctx.uid);
  const nowMs = Date.now();

  let body: {
    action?: string;
    name?: string;
    color?: string;
    folderId?: string | null;
    examId?: string;
    titleSnapshot?: string;
    note?: string | null;
    progressStatus?: string | null;
  } = {};

  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  if (body.action === "create_folder") {
    const limit = auth.ctx.profile.role === "admin" ? null : perms.capabilities.maxFolders;
    if (limit === 0) {
      return apiJson(req, { ok: false, error: "FOLDERS_REQUIRE_FOCUS_PLAN" }, 403);
    }
    const existing = await userRef.collection("folders").get();
    if (limit !== null && existing.size >= limit) {
      return apiJson(req, { ok: false, error: "FOLDER_LIMIT_REACHED", limit }, 403);
    }
    const name = String(body.name || "").trim().slice(0, 60);
    if (!name) return apiJson(req, { ok: false, error: "FOLDER_NAME_REQUIRED" }, 400);

    const folderRef = userRef.collection("folders").doc();
    const folder = {
      name,
      color: String(body.color || "#2563EB").trim().slice(0, 20),
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    await folderRef.set(folder);
    return apiJson(req, { ok: true, folder: { id: folderRef.id, ...folder } });
  }

  if (body.action === "save_exam") {
    const examId = String(body.examId || "").trim();
    if (!examId) return apiJson(req, { ok: false, error: "EXAM_ID_REQUIRED" }, 400);

    const savedRef = userRef.collection("saved_exams").doc(examId);
    const existingSaved = await savedRef.get();
    if (!existingSaved.exists && auth.ctx.profile.role !== "admin") {
      const maxBookmarks = perms.capabilities.maxBookmarks;
      if (maxBookmarks !== null) {
        const allSaved = await userRef.collection("saved_exams").get();
        if (allSaved.size >= maxBookmarks) {
          return apiJson(
            req,
            { ok: false, error: "BOOKMARK_LIMIT_REACHED", limit: maxBookmarks },
            403,
          );
        }
      }
    }

    const note =
      body.note !== undefined && body.note !== null
        ? perms.capabilities.personalNotes || auth.ctx.profile.role === "admin"
          ? String(body.note).slice(0, 2000)
          : null
        : existingSaved.data()?.note ?? null;

    if (
      body.note !== undefined &&
      body.note !== null &&
      !perms.capabilities.personalNotes &&
      auth.ctx.profile.role !== "admin"
    ) {
      return apiJson(req, { ok: false, error: "NOTES_REQUIRE_PRO_PLAN" }, 403);
    }

    const validProgress =
      body.progressStatus === "todo" ||
      body.progressStatus === "done" ||
      body.progressStatus === "review"
        ? body.progressStatus
        : null;

    if (
      validProgress !== null &&
      !perms.capabilities.progressTracking &&
      auth.ctx.profile.role !== "admin"
    ) {
      return apiJson(req, { ok: false, error: "PROGRESS_TRACKING_REQUIRES_MASTER_PLAN" }, 403);
    }

    const folderId =
      body.folderId !== undefined
        ? body.folderId && (perms.capabilities.maxFolders === null || perms.capabilities.maxFolders > 0 || auth.ctx.profile.role === "admin")
          ? String(body.folderId).slice(0, 64)
          : null
        : existingSaved.data()?.folderId ?? null;

    const payload = {
      examId,
      titleSnapshot: String(body.titleSnapshot || existingSaved.data()?.titleSnapshot || examId).slice(0, 200),
      folderId,
      note,
      progressStatus: validProgress ?? existingSaved.data()?.progressStatus ?? null,
      createdAtMs: existingSaved.data()?.createdAtMs ?? nowMs,
      updatedAtMs: nowMs,
    };

    await savedRef.set(payload, { merge: true });
    return apiJson(req, { ok: true, saved: { id: examId, ...payload } });
  }

  return apiJson(req, { ok: false, error: "UNKNOWN_ACTION" }, 400);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const userRef = db.collection("users").doc(auth.ctx.uid);
  const type = req.nextUrl.searchParams.get("type");
  const id = String(req.nextUrl.searchParams.get("id") || "").trim();

  if (!id) return apiJson(req, { ok: false, error: "ID_REQUIRED" }, 400);

  if (type === "folder") {
    await userRef.collection("folders").doc(id).delete();
    return apiJson(req, { ok: true });
  }
  if (type === "saved") {
    await userRef.collection("saved_exams").doc(id).delete();
    return apiJson(req, { ok: true });
  }
  return apiJson(req, { ok: false, error: "INVALID_TYPE" }, 400);
}
