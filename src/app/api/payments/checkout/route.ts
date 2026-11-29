import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { computeSubscriptionActivation } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPaymentGatewayConfig, PaymentGatewayConfig } from "@/lib/payments/config";
import { buildSepayQrUrl, buildVietQrPayloadForOrder } from "@/lib/payments/sepay";
import { isPaidPlanId, SUBSCRIPTION_PLANS } from "@/lib/plans";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

function attachQr(order: Record<string, unknown>, gw: PaymentGatewayConfig) {
  const amount = Number(order.amountVnd || 0);
  const transferContent = String(order.transferContent || "");
  const qrUrl = buildSepayQrUrl({
    accountNumber: gw.accountNumber,
    bankCode: gw.bankCode,
    amountVnd: amount,
    transferContent,
    accountName: gw.accountName,
  });
  const vietQrPayload = buildVietQrPayloadForOrder({
    accountNumber: gw.accountNumber,
    bankCode: gw.bankCode,
    amountVnd: amount,
    transferContent,
  });
  return {
    ...order,
    qrUrl,
    vietQrPayload,
    qrConfigured: Boolean(qrUrl),
    bankCode: gw.bankCode,
    bankName: gw.bankShortName,
    bankLogo: gw.bankLogo,
    accountNumber: gw.accountNumber || null,
    accountName: gw.accountName || null,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const [db, gw] = await Promise.all([
    Promise.resolve(getAdminDb()),
    getPaymentGatewayConfig(),
  ]);

  const snap = await db
    .collection("orders")
    .where("uid", "==", auth.ctx.uid)
    .orderBy("createdAtMs", "desc")
    .limit(20)
    .get();

  const nowMs = Date.now();
  const orders = snap.docs.map((doc) => {
    const d = doc.data();
    const status =
      d.status === "pending" && Number(d.expiresAtMs || 0) <= nowMs ? "expired" : d.status;
    return attachQr(
      {
        refCode: doc.id,
        ...d,
        status,
      },
      gw,
    );
  });

  return apiJson(req, { ok: true, orders });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  let body: { planId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  if (!isPaidPlanId(body.planId)) {
    return apiJson(req, { ok: false, error: "INVALID_PLAN_ID" }, 400);
  }

  const plan = SUBSCRIPTION_PLANS[body.planId];
  const nowMs = Date.now();

  const activationCheck = computeSubscriptionActivation({
    currentSubscription: auth.ctx.profile.subscription,
    newPlanId: plan.id as Exclude<typeof plan.id, "free">,
    nowMs,
  });
  if (!activationCheck.ok) {
    return apiJson(req, { ok: false, error: activationCheck.reason }, 409);
  }

  const [db, gw] = await Promise.all([
    Promise.resolve(getAdminDb()),
    getPaymentGatewayConfig(),
  ]);

  // Reuse active pending order for same (uid, planId, amountVnd)
  const existingSnap = await db
    .collection("orders")
    .where("uid", "==", auth.ctx.uid)
    .orderBy("createdAtMs", "desc")
    .limit(10)
    .get();

  const activePending = existingSnap.docs.find((doc) => {
    const d = doc.data();
    return (
      d.planId === plan.id &&
      Number(d.amountVnd) === plan.priceVnd &&
      d.status === "pending" &&
      Number(d.expiresAtMs || 0) > nowMs
    );
  });

  if (activePending) {
    return apiJson(req, {
      ok: true,
      reused: true,
      order: attachQr({ refCode: activePending.id, ...activePending.data() }, gw),
    });
  }

  const expiresAtMs = nowMs + 30 * 60 * 1000;
  let createdOrder: Record<string, unknown> | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const refCode = `PM${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const transferContent = `ENGHUB ${refCode} ${plan.planTag}`;
    const orderData = {
      refCode,
      uid: auth.ctx.uid,
      userEmail: auth.ctx.email,
      planId: plan.id,
      planName: plan.name,
      amountVnd: plan.priceVnd,
      durationDays: plan.durationDays,
      transferContent,
      status: "pending" as const,
      expiresAtMs,
      paidAtMs: null,
      bankTransactionKey: null,
      reviewNote: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    try {
      await db.collection("orders").doc(refCode).create(orderData);
      createdOrder = orderData;
      break;
    } catch {
      // Retry if rare refCode collision occurred
    }
  }

  if (!createdOrder) {
    return apiJson(req, { ok: false, error: "ORDER_CREATION_FAILED" }, 500);
  }

  await db.collection("audit_logs").add({
    action: "order_created",
    actorUid: auth.ctx.uid,
    targetUid: auth.ctx.uid,
    orderRefCode: createdOrder.refCode,
    planId: plan.id,
    amountVnd: plan.priceVnd,
    createdAtMs: nowMs,
  });

  return apiJson(req, {
    ok: true,
    reused: false,
    order: attachQr(createdOrder, gw),
  });
}
