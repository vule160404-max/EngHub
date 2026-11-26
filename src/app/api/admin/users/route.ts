import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { computeSubscriptionActivation, UserSubscriptionState } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { isPaidPlanId } from "@/lib/plans";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const snap = await db.collection("users").orderBy("createdAtMs", "desc").limit(100).get();
  return apiJson(req, {
    ok: true,
    users: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let body: { uid?: string; planId?: string; note?: string } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const targetUid = String(body.uid || "").trim();
  const planId = String(body.planId || "").trim();
  const note = String(body.note || "").trim().slice(0, 300);

  if (!targetUid || !note) {
    return apiJson(req, { ok: false, error: "UID_AND_NOTE_REQUIRED" }, 400);
  }

  const db = getAdminDb();
  const userRef = db.collection("users").doc(targetUid);
  const nowMs = Date.now();

  const res = await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists) return { ok: false as const, status: 404, error: "USER_NOT_FOUND" };
    const oldSub = (snap.data()?.subscription || null) as UserSubscriptionState | null;

    let nextSub: UserSubscriptionState;
    if (planId === "free") {
      nextSub = { planId: "free", status: "expired", startedAtMs: null, expiresAtMs: nowMs };
    } else if (isPaidPlanId(planId)) {
      const act = computeSubscriptionActivation({
        currentSubscription: oldSub,
        newPlanId: planId,
        nowMs,
      });
      if (!act.ok) return { ok: false as const, status: 409, error: act.reason };
      nextSub = act.nextSubscription;
    } else {
      return { ok: false as const, status: 400, error: "INVALID_PLAN_ID" };
    }

    tx.update(userRef, { subscription: nextSub, updatedAtMs: nowMs });
    tx.set(db.collection("audit_logs").doc(), {
      action: planId === "free" ? "admin_revoke_subscription" : "admin_grant_subscription",
      actorUid: auth.ctx.uid,
      targetUid,
      note,
      oldSubscription: oldSub,
      newSubscription: nextSub,
      createdAtMs: nowMs,
    });
    return { ok: true as const, nextSub };
  });

  if (!res.ok) return apiJson(req, { ok: false, error: res.error }, res.status);
  return apiJson(req, { ok: true, uid: targetUid, subscription: res.nextSub });
}
