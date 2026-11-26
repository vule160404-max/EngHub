import { getAdminDb } from "@/lib/firebase/admin";
import { computeSubscriptionActivation, UserSubscriptionState } from "@/lib/entitlements";
import { PaidPlanId } from "@/lib/plans";
import {
  evaluateOrderSettlement,
  OrderRecordForSettlement,
  ParsedSePayWebhook,
} from "./sepay";

export async function settleBankTransactionInFirestore(params: {
  txnKey: string;
  parsed: ParsedSePayWebhook;
  rawPayload: Record<string, unknown>;
}) {
  const db = getAdminDb();
  const txnRef = db.collection("bank_transactions").doc(params.txnKey);
  const nowMs = Date.now();

  return db.runTransaction(async (tx) => {
    const txnSnap = await tx.get(txnRef);
    const existingTxn = txnSnap.exists
      ? {
          txnKey: params.txnKey,
          status: (txnSnap.data()?.status || "pending") as
            | "pending"
            | "applied"
            | "needs_review"
            | "ignored",
          orderRefCode: txnSnap.data()?.orderRefCode || null,
        }
      : null;

    if (existingTxn?.status === "applied") {
      return { ok: true, action: "ALREADY_APPLIED", reason: "TXN_ALREADY_APPLIED", txnKey: params.txnKey };
    }

    const refCode = params.parsed.refCode;
    const orderRef = refCode ? db.collection("orders").doc(refCode) : null;
    const orderSnap = orderRef ? await tx.get(orderRef) : null;

    let orderRecord: OrderRecordForSettlement | null = null;
    let userRef: FirebaseFirestore.DocumentReference | null = null;
    let userSnap: FirebaseFirestore.DocumentSnapshot | null = null;

    if (orderSnap && orderSnap.exists) {
      const d = orderSnap.data()!;
      orderRecord = {
        refCode: orderSnap.id,
        uid: String(d.uid),
        planId: d.planId as PaidPlanId,
        amountVnd: Number(d.amountVnd),
        durationDays: Number(d.durationDays),
        status: d.status,
        expiresAtMs: Number(d.expiresAtMs),
        bankTransactionKey: d.bankTransactionKey || null,
      };
      userRef = db.collection("users").doc(orderRecord.uid);
      userSnap = await tx.get(userRef);
    }

    const decision = evaluateOrderSettlement({
      existingTxn,
      txnKey: params.txnKey,
      amountVnd: params.parsed.amountVnd,
      occurredAtMs: params.parsed.occurredAtMs,
      order: orderRecord,
    });

    if (decision.action === "ALREADY_APPLIED") {
      tx.set(
        txnRef,
        {
          txnKey: params.txnKey,
          provider: params.parsed.provider,
          providerTxnId: params.parsed.providerTxnId,
          amountVnd: params.parsed.amountVnd,
          transferContent: params.parsed.transferContent,
          refCode,
          payerName: params.parsed.payerName || null,
          payerAccount: params.parsed.payerAccount || null,
          occurredAtMs: params.parsed.occurredAtMs,
          status: "applied",
          orderRefCode: orderRecord?.refCode ?? null,
          updatedAtMs: nowMs,
        },
        { merge: true },
      );
      return { ok: true, action: decision.action, reason: decision.reason, txnKey: params.txnKey };
    }

    if (decision.action === "NEEDS_REVIEW") {
      tx.set(
        txnRef,
        {
          txnKey: params.txnKey,
          provider: params.parsed.provider,
          providerTxnId: params.parsed.providerTxnId,
          amountVnd: params.parsed.amountVnd,
          transferContent: params.parsed.transferContent,
          refCode,
          matchedUid: orderRecord?.uid ?? null,
          orderRefCode: orderRecord?.refCode ?? null,
          payerName: params.parsed.payerName || null,
          payerAccount: params.parsed.payerAccount || null,
          occurredAtMs: params.parsed.occurredAtMs,
          status: "needs_review",
          errorNote: decision.reason,
          rawPayload: params.rawPayload,
          createdAtMs: txnSnap.exists ? txnSnap.data()?.createdAtMs ?? nowMs : nowMs,
          updatedAtMs: nowMs,
        },
        { merge: true },
      );

      if (orderRef && orderRecord && decision.updateOrderStatus) {
        tx.update(orderRef, {
          status: decision.updateOrderStatus,
          bankTransactionKey: params.txnKey,
          reviewNote: decision.reason,
          updatedAtMs: nowMs,
        });
      }

      const auditRef = db.collection("audit_logs").doc();
      tx.set(auditRef, {
        action: "payment_needs_review",
        txnKey: params.txnKey,
        orderRefCode: orderRecord?.refCode ?? null,
        targetUid: orderRecord?.uid ?? null,
        reason: decision.reason,
        receivedAmountVnd: params.parsed.amountVnd,
        expectedAmountVnd: orderRecord?.amountVnd ?? null,
        createdAtMs: nowMs,
      });

      return {
        ok: false,
        action: "NEEDS_REVIEW",
        reason: decision.reason,
        txnKey: params.txnKey,
        orderRefCode: orderRecord?.refCode ?? null,
      };
    }

    // APPLY_SUCCESS
    const userData = userSnap?.data() || {};
    const currentSub = (userData.subscription || null) as UserSubscriptionState | null;
    const activation = computeSubscriptionActivation({
      currentSubscription: currentSub,
      newPlanId: orderRecord!.planId,
      nowMs,
    });

    if (!activation.ok) {
      tx.set(
        txnRef,
        {
          txnKey: params.txnKey,
          status: "needs_review",
          orderRefCode: orderRecord!.refCode,
          matchedUid: orderRecord!.uid,
          errorNote: activation.reason,
          updatedAtMs: nowMs,
        },
        { merge: true },
      );
      return { ok: false, action: "NEEDS_REVIEW", reason: activation.reason, txnKey: params.txnKey };
    }

    if (userRef) {
      tx.set(
        userRef,
        {
          subscription: activation.nextSubscription,
          updatedAtMs: nowMs,
        },
        { merge: true },
      );
    }

    tx.update(orderRef!, {
      status: "paid",
      paidAtMs: params.parsed.occurredAtMs,
      bankTransactionKey: params.txnKey,
      reviewNote: null,
      activatedBy: "webhook",
      updatedAtMs: nowMs,
    });

    tx.set(
      txnRef,
      {
        txnKey: params.txnKey,
        provider: params.parsed.provider,
        providerTxnId: params.parsed.providerTxnId,
        amountVnd: params.parsed.amountVnd,
        transferContent: params.parsed.transferContent,
        refCode: orderRecord!.refCode,
        matchedUid: orderRecord!.uid,
        orderRefCode: orderRecord!.refCode,
        payerName: params.parsed.payerName || null,
        payerAccount: params.parsed.payerAccount || null,
        occurredAtMs: params.parsed.occurredAtMs,
        status: "applied",
        errorNote: null,
        createdAtMs: txnSnap.exists ? txnSnap.data()?.createdAtMs ?? nowMs : nowMs,
        updatedAtMs: nowMs,
      },
      { merge: true },
    );

    const auditRef = db.collection("audit_logs").doc();
    tx.set(auditRef, {
      action: "subscription_activated_webhook",
      actorUid: "system:sepay_webhook",
      targetUid: orderRecord!.uid,
      orderRefCode: orderRecord!.refCode,
      txnKey: params.txnKey,
      planId: orderRecord!.planId,
      amountVnd: params.parsed.amountVnd,
      oldSubscription: currentSub,
      newSubscription: activation.nextSubscription,
      createdAtMs: nowMs,
    });

    return {
      ok: true,
      action: "APPLY_SUCCESS",
      reason: "PREMIUM_APPLIED",
      txnKey: params.txnKey,
      orderRefCode: orderRecord!.refCode,
      planId: orderRecord!.planId,
      expiresAtMs: activation.nextSubscription.expiresAtMs,
    };
  });
}
