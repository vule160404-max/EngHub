import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getEffectivePermissions } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPaymentGatewayConfig } from "@/lib/payments/config";
import {
  extractOrderRefCode,
  parseSePayWebhookPayload,
  verifyDestinationAccount,
} from "@/lib/payments/sepay";
import { settleBankTransactionInFirestore } from "@/lib/payments/settle";
import { SUBSCRIPTION_PLANS } from "@/lib/plans";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

const RECHECK_COOLDOWN_MS = 2000;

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

  if (order.status === "paid") {
    const userSnap = await db.collection("users").doc(String(order.uid)).get();
    const u = userSnap.data() || {};
    const entitlements = getEffectivePermissions({
      uid: String(order.uid),
      role: u.role === "admin" ? "admin" : "user",
      freeQuotaLimit: Number(u.freeQuotaLimit ?? 10),
      freeDownloadsUsed: Number(u.freeDownloadsUsed ?? 0),
      subscription: u.subscription || null,
      dailyDownloadTracker: u.dailyDownloadTracker || null,
    });
    const plan = SUBSCRIPTION_PLANS[entitlements.effectivePlanId];

    return apiJson(req, {
      ok: true,
      status: "paid",
      refCode,
      paidAtMs: order.paidAtMs ?? null,
      activatedPlanId: entitlements.effectivePlanId,
      activatedPlanName: plan?.name || order.planName,
      expiresAtMs: entitlements.expiresAtMs,
      unlockedHighlights: plan?.highlights || [],
      entitlements,
    });
  }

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

  if (order.status !== "pending" && order.status !== "needs_review") {
    return apiJson(req, {
      ok: true,
      status: order.status,
      refCode,
      paidAtMs: order.paidAtMs ?? null,
    });
  }

  // 1) Look for any bank transaction matched by refCode
  const byRefSnap = await db
    .collection("bank_transactions")
    .where("refCode", "==", refCode)
    .limit(5)
    .get();

  let candidate = byRefSnap.docs.find((d) => {
    const data = d.data();
    return (
      data.status !== "applied" &&
      Number(data.amountVnd) >= Number(order.amountVnd)
    );
  });

  // 2) Fallback: scan recent webhook events in case refCode was embedded in raw description
  if (!candidate) {
    const [recentEventsSnap, gw] = await Promise.all([
      db.collection("bank_webhook_events").orderBy("receivedAtMs", "desc").limit(20).get(),
      getPaymentGatewayConfig(),
    ]);

    for (const evDoc of recentEventsSnap.docs) {
      const evData = evDoc.data();
      const rawPayload = (evData.payload || {}) as Record<string, unknown>;
      const parsed = parseSePayWebhookPayload(rawPayload, Number(evData.receivedAtMs || nowMs));
      const matchedCode =
        parsed.refCode ||
        extractOrderRefCode(JSON.stringify(rawPayload));

      if (
        parsed.isIncoming &&
        matchedCode === refCode &&
        parsed.amountVnd >= Number(order.amountVnd) &&
        verifyDestinationAccount(parsed.destinationAccount, gw.accountNumber)
      ) {
        parsed.refCode = refCode;
        const txnKey =
          String(evData.txnKey || `${parsed.provider}_${parsed.providerTxnId}`)
            .replace(/[^a-zA-Z0-9_-]/g, "_")
            .slice(0, 120);

        const settled = await settleBankTransactionInFirestore({
          txnKey,
          parsed,
          rawPayload,
        });

        if (settled.ok) {
          const userSnap = await db.collection("users").doc(String(order.uid)).get();
          const u = userSnap.data() || {};
          const entitlements = getEffectivePermissions({
            uid: String(order.uid),
            role: u.role === "admin" ? "admin" : "user",
            freeQuotaLimit: Number(u.freeQuotaLimit ?? 10),
            freeDownloadsUsed: Number(u.freeDownloadsUsed ?? 0),
            subscription: u.subscription || null,
            dailyDownloadTracker: u.dailyDownloadTracker || null,
          });
          const plan = SUBSCRIPTION_PLANS[entitlements.effectivePlanId];

          return apiJson(req, {
            ok: true,
            matched: true,
            rechecked: true,
            settlement: settled,
            status: "paid",
            refCode,
            activatedPlanId: entitlements.effectivePlanId,
            activatedPlanName: plan?.name || order.planName,
            expiresAtMs: entitlements.expiresAtMs,
            unlockedHighlights: plan?.highlights || [],
            entitlements,
          });
        }
      }
    }
  }

  if (!candidate) {
    const expired = Number(order.expiresAtMs || 0) <= nowMs;
    return apiJson(req, {
      ok: true,
      matched: false,
      status: expired ? "expired" : order.status,
      refCode,
    });
  }

  const txnData = candidate.data();
  const parsed = parseSePayWebhookPayload(
    (txnData.rawPayload || {}) as Record<string, unknown>,
    nowMs,
  );
  parsed.refCode = refCode;
  parsed.amountVnd = Number(txnData.amountVnd);
  parsed.occurredAtMs = Number(txnData.occurredAtMs || nowMs);

  const settled = await settleBankTransactionInFirestore({
    txnKey: candidate.id,
    parsed,
    rawPayload: (txnData.rawPayload || {}) as Record<string, unknown>,
  });

  const refreshed = await orderRef.get();
  const newStatus = refreshed.data()?.status || order.status;

  let entitlements = null;
  let unlockedHighlights: string[] = [];
  let activatedPlanName = String(order.planName || "");

  if (newStatus === "paid") {
    const userSnap = await db.collection("users").doc(String(order.uid)).get();
    const u = userSnap.data() || {};
    entitlements = getEffectivePermissions({
      uid: String(order.uid),
      role: u.role === "admin" ? "admin" : "user",
      freeQuotaLimit: Number(u.freeQuotaLimit ?? 10),
      freeDownloadsUsed: Number(u.freeDownloadsUsed ?? 0),
      subscription: u.subscription || null,
      dailyDownloadTracker: u.dailyDownloadTracker || null,
    });
    const plan = SUBSCRIPTION_PLANS[entitlements.effectivePlanId];
    if (plan) {
      unlockedHighlights = plan.highlights;
      activatedPlanName = plan.name;
    }
  }

  return apiJson(req, {
    ok: true,
    matched: true,
    rechecked: true,
    settlement: settled,
    status: newStatus,
    refCode,
    activatedPlanName,
    unlockedHighlights,
    entitlements,
  });
}
