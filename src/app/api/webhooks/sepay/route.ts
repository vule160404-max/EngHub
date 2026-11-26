import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  AnyObj,
  constantTimeTokenEqual,
  extractWebhookBearerOrApiKey,
  parseSePayWebhookPayload,
  verifyDestinationAccount,
} from "@/lib/payments/sepay";
import { settleBankTransactionInFirestore } from "@/lib/payments/settle";

function collectDiagnosticHeaders(req: NextRequest): Record<string, string> {
  const allow = new Set([
    "content-type",
    "user-agent",
    "x-provider",
    "x-forwarded-for",
    "x-real-ip",
    "cf-connecting-ip",
  ]);
  const out: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (allow.has(lower)) {
      out[lower] = value.slice(0, 300);
    }
  });
  return out;
}

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ ok: false, error: "FIREBASE_ADMIN_NOT_CONFIGURED" }, { status: 500 });
  }

  const env = getServerEnv();
  if (!env.bankWebhookSecret) {
    return NextResponse.json({ ok: false, error: "WEBHOOK_SECRET_NOT_CONFIGURED" }, { status: 500 });
  }

  const token = extractWebhookBearerOrApiKey({
    authorization: req.headers.get("authorization"),
    xSecretKey: req.headers.get("x-secret-key"),
    xSepayToken: req.headers.get("x-sepay-token"),
    xWebhookToken: req.headers.get("x-webhook-token"),
    xApiKey: req.headers.get("x-api-key"),
  });

  if (!constantTimeTokenEqual(token, env.bankWebhookSecret)) {
    return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let payload: AnyObj;
  try {
    payload = (await req.json()) as AnyObj;
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const nowMs = Date.now();
  const parsed = parseSePayWebhookPayload(payload, nowMs);
  const txnKey = `${parsed.provider}_${parsed.providerTxnId}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  const db = getAdminDb();

  // Persist raw webhook event first for tamper-proof reconciliation trail
  const eventId = crypto.randomUUID();
  await db.collection("bank_webhook_events").doc(eventId).set({
    provider: parsed.provider,
    txnKey,
    headers: collectDiagnosticHeaders(req),
    payload,
    receivedAtMs: nowMs,
  });

  if (!parsed.isIncoming) {
    return NextResponse.json({ ok: true, ignored: true, reason: "OUTGOING_TRANSFER" });
  }

  if (!verifyDestinationAccount(parsed.destinationAccount, env.sepayQrAcc)) {
    await db.collection("bank_transactions").doc(txnKey).set(
      {
        txnKey,
        provider: parsed.provider,
        providerTxnId: parsed.providerTxnId,
        amountVnd: parsed.amountVnd,
        transferContent: parsed.transferContent,
        destinationAccount: parsed.destinationAccount,
        status: "needs_review",
        errorNote: "DESTINATION_ACCOUNT_MISMATCH",
        rawPayload: payload,
        occurredAtMs: parsed.occurredAtMs,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      },
      { merge: true },
    );
    return NextResponse.json({ ok: false, reason: "DESTINATION_ACCOUNT_MISMATCH" }, { status: 200 });
  }

  const result = await settleBankTransactionInFirestore({
    txnKey,
    parsed,
    rawPayload: payload,
  });

  return NextResponse.json({
    ok: result.ok,
    txnKey,
    provider: parsed.provider,
    providerTxnId: parsed.providerTxnId,
    settlement: result,
  });
}
