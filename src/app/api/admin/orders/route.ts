import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { computeSubscriptionActivation, UserSubscriptionState } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPaymentGatewayConfig } from "@/lib/payments/config";
import { parseSePayWebhookPayload } from "@/lib/payments/sepay";
import { settleBankTransactionInFirestore } from "@/lib/payments/settle";
import { isPaidPlanId } from "@/lib/plans";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const [ordersSnap, txnsSnap, auditSnap] = await Promise.all([
    db.collection("orders").orderBy("createdAtMs", "desc").limit(60).get(),
    db.collection("bank_transactions").orderBy("updatedAtMs", "desc").limit(60).get(),
    db.collection("audit_logs").orderBy("createdAtMs", "desc").limit(40).get(),
  ]);

  return apiJson(req, {
    ok: true,
    orders: ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    transactions: txnsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    audits: auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let body: { action?: string; refCode?: string; note?: string; overridePlanId?: string } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const refCode = String(body.refCode || "").trim().toUpperCase();
  const note = String(body.note || "").trim().slice(0, 300);
  if (!refCode || !note) {
    return apiJson(req, { ok: false, error: "REF_CODE_AND_NOTE_REQUIRED" }, 400);
  }

  const db = getAdminDb();
  const orderRef = db.collection("orders").doc(refCode);
  const nowMs = Date.now();

  if (body.action === "approve_order") {
    const res = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) return { ok: false as const, status: 404, error: "ORDER_NOT_FOUND" };
      const order = orderSnap.data()!;
      if (order.status === "paid") {
        return { ok: false as const, status: 409, error: "ORDER_ALREADY_PAID" };
      }

      const planId = isPaidPlanId(body.overridePlanId) ? body.overridePlanId : order.planId;
      if (!isPaidPlanId(planId)) {
        return { ok: false as const, status: 400, error: "INVALID_PLAN_ID" };
      }

      const userRef = db.collection("users").doc(String(order.uid));
      const userSnap = await tx.get(userRef);
      const currentSub = (userSnap.data()?.subscription || null) as UserSubscriptionState | null;
      const activation = computeSubscriptionActivation({
        currentSubscription: currentSub,
        newPlanId: planId,
        nowMs,
      });

      if (!activation.ok) {
        return { ok: false as const, status: 409, error: activation.reason };
      }

      tx.set(userRef, { subscription: activation.nextSubscription, updatedAtMs: nowMs }, { merge: true });
      tx.update(orderRef, {
        status: "paid",
        paidAtMs: nowMs,
        reviewNote: note,
        activatedBy: `admin:${auth.ctx.uid}`,
        updatedAtMs: nowMs,
      });

      if (order.bankTransactionKey) {
        tx.set(
          db.collection("bank_transactions").doc(String(order.bankTransactionKey)),
          { status: "applied", errorNote: null, updatedAtMs: nowMs },
          { merge: true },
        );
      }

      tx.set(db.collection("audit_logs").doc(), {
        action: "admin_manual_approve_order",
        actorUid: auth.ctx.uid,
        targetUid: order.uid,
        orderRefCode: refCode,
        planId,
        note,
        oldSubscription: currentSub,
        newSubscription: activation.nextSubscription,
        createdAtMs: nowMs,
      });

      return { ok: true as const };
    });

    if (!res.ok) return apiJson(req, { ok: false, error: res.error }, res.status);
    return apiJson(req, { ok: true, status: "paid", refCode });
  }

  if (body.action === "simulate_webhook") {
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      return apiJson(req, { ok: false, error: "ORDER_NOT_FOUND" }, 404);
    }
    const order = orderSnap.data()!;
    const gw = await getPaymentGatewayConfig();
    const simulatedPayload = {
      id: `sim_${refCode}_${nowMs}`,
      order_id: refCode,
      reference_code: `SIM${nowMs.toString().slice(-8)}`,
      amount: Number(order.amountVnd || 0),
      bank_code: gw.bankCode || "MB",
      bank_name: gw.bankShortName || "MBBank",
      account_number: gw.accountNumber || "0916045202",
      sender_name: "KHACH HANG TEST PAY PERSONAL",
      transaction_type: "credit",
      transaction_date: new Date(nowMs).toISOString(),
      description: String(order.transferContent || `ENGHUB ${refCode}`),
    };

    const parsed = parseSePayWebhookPayload(simulatedPayload, nowMs);
    const txnKey = `${parsed.provider}_${parsed.providerTxnId}`
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 120);

    await db.collection("bank_webhook_events").doc(txnKey).set({
      provider: parsed.provider,
      txnKey,
      authMode: "admin_simulator",
      payload: simulatedPayload,
      receivedAtMs: nowMs,
    });

    const settled = await settleBankTransactionInFirestore({
      txnKey,
      parsed,
      rawPayload: simulatedPayload,
    });

    return apiJson(req, {
      ok: settled.ok,
      status: settled.ok ? "paid" : order.status,
      refCode,
      settlement: settled,
    });
  }

  if (body.action === "cancel_order") {
    await orderRef.update({
      status: "cancelled",
      reviewNote: note,
      updatedAtMs: nowMs,
    });
    await db.collection("audit_logs").add({
      action: "admin_cancel_order",
      actorUid: auth.ctx.uid,
      orderRefCode: refCode,
      note,
      createdAtMs: nowMs,
    });
    return apiJson(req, { ok: true, status: "cancelled", refCode });
  }

  return apiJson(req, { ok: false, error: "UNKNOWN_ACTION" }, 400);
}
