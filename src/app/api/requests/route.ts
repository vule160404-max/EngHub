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
  const snap =
    auth.ctx.profile.role === "admin"
      ? await db.collection("exam_requests").orderBy("createdAtMs", "desc").limit(100).get()
      : await db
          .collection("exam_requests")
          .where("uid", "==", auth.ctx.uid)
          .orderBy("createdAtMs", "desc")
          .limit(30)
          .get();

  return apiJson(req, {
    ok: true,
    requests: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const perms = getEffectivePermissions(auth.ctx.profile);
  if (auth.ctx.profile.role !== "admin" && !perms.capabilities.priorityExamRequest) {
    return apiJson(req, { ok: false, error: "MASTER_PLAN_REQUIRED" }, 403);
  }

  let body: { level?: string; provinceOrSource?: string; note?: string } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const level = String(body.level || "").trim().slice(0, 40);
  const provinceOrSource = String(body.provinceOrSource || "").trim().slice(0, 120);
  const note = String(body.note || "").trim().slice(0, 500);

  if (!level || !note) {
    return apiJson(req, { ok: false, error: "LEVEL_AND_NOTE_REQUIRED" }, 400);
  }

  const db = getAdminDb();
  const nowMs = Date.now();
  const docRef = db.collection("exam_requests").doc();
  const payload = {
    uid: auth.ctx.uid,
    userEmail: auth.ctx.email,
    level,
    provinceOrSource,
    note,
    status: "open",
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
  await docRef.set(payload);
  return apiJson(req, { ok: true, request: { id: docRef.id, ...payload } });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;
  if (auth.ctx.profile.role !== "admin") {
    return apiJson(req, { ok: false, error: "ADMIN_REQUIRED" }, 403);
  }

  let body: { id?: string; status?: string } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const reqId = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!reqId || !["open", "done", "closed"].includes(status)) {
    return apiJson(req, { ok: false, error: "INVALID_REQUEST_UPDATE" }, 400);
  }

  const db = getAdminDb();
  await db
    .collection("exam_requests")
    .doc(reqId)
    .set({ status, updatedAtMs: Date.now() }, { merge: true });

  return apiJson(req, { ok: true, id: reqId, status });
}
