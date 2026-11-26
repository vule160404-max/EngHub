import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { parseSePayWebhookPayload } from "@/lib/payments/sepay";
import { settleBankTransactionInFirestore } from "@/lib/payments/settle";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

const RECHECK_COOLDOWN_MS = 3000;

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  let body: { refCode?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const refCode = String(body.refCode || "").trim().toUpperCase();
  if (!/^PM[0-9A-F]{10}$/.test(refCode)) {
    return apiJson(req, { ok: false, error: "INVALID_REF_CODE" }, 400);
  }

  const db = getAdminDb();
  const orderRef = db.collection("orders").doc(refCode);
  const orderSnap = await orderRef.get();

  if (!orderSnap.exists) {
    return apiJson(req, { ok: false, error: "ORDER_NOT_FOUND" }, 404);
  }

  const order = orderSnap.data()!;
  if (order.uid !== auth.ctx.uid && auth.ctx.profile.role !== "admin") {
    return apiJson(req, { ok: false, error: "FORBIDDEN" }, 403);
  }

  const nowMs = Date.now();
  const lastRecheck = Number(order.lastRecheckAtMs || 0);
  if (nowMs - lastRecheck < RECHECK_COOLDOWN_MS) {
    return apiJson(req, {
      ok: true,
      throttled: true,
      status: order.status,
      refCode,
    });
  }

  await orderRef.update({ lastRecheckAtMs: nowMs }).catch(() => undefined);

  if (order.status !== "pending") {
    return apiJson(req, {
      ok: true,
      status: order.status,
      refCode,
      paidAtMs: order.paidAtMs ?? null,
    });
  }

  // Look for any unapplied matching bank transaction (delayed webhook / retry recovery)
  const txnSnap = await db
    .collection("bank_transactions")
    .where("refCode", "==", refCode)
    .limit(5)
    .get();

  const candidate = txnSnap.docs.find((d) => {
    const data = d.data();
    return (
      (data.status === "pending" || data.status === "needs_review") &&
      Number(data.amountVnd) === Number(order.amountVnd)
    );
  });

  if (!candidate) {
    const expired = Number(order.expiresAtMs || 0) <= nowMs;
    return apiJson(req, {
      ok: true,
      matched: false,
      status: expired ? "expired" : "pending",
      refCode,
    });
  }

  const txnData = candidate.data();
  const parsed = parseSePayWebhookPayload((txnData.rawPayload || {}) as Record<string, unknown>, nowMs);
  parsed.refCode = refCode;
  parsed.amountVnd = Number(txnData.amountVnd);
  parsed.occurredAtMs = Number(txnData.occurredAtMs || nowMs);

  const settled = await settleBankTransactionInFirestore({
    txnKey: candidate.id,
    parsed,
    rawPayload: (txnData.rawPayload || {}) as Record<string, unknown>,
  });

  const refreshed = await orderRef.get();
  return apiJson(req, {
    ok: true,
    matched: true,
    rechecked: true,
    settlement: settled,
    status: refreshed.data()?.status || order.status,
    refCode,
  });
}
