import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getPaymentGatewayConfig } from "@/lib/payments/config";
import {
  AnyObj,
  constantTimeTokenEqual,
  extractWebhookBearerOrApiKey,
  parseSePayWebhookPayload,
  verifyDestinationAccount,
  verifyPayPersonalHmacSignature,
} from "@/lib/payments/sepay";
import { settleBankTransactionInFirestore } from "@/lib/payments/settle";

function collectDiagnosticHeaders(req: NextRequest): Record<string, string> {
  const allow = new Set([
    "content-type",
    "user-agent",
    "x-provider",
    "x-sepay-timestamp",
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

const MAX_WEBHOOK_BODY_BYTES = 128 * 1024;
const AUTH_FAIL_WINDOW_MS = 60_000;
const MAX_AUTH_FAILS_PER_IP = 12;
const ipAuthFailures = new Map<string, { count: number; resetAtMs: number }>();

function checkWebhookIpRateLimit(ip: string, nowMs: number): boolean {
  const entry = ipAuthFailures.get(ip);
  if (!entry || nowMs > entry.resetAtMs) return true;
  return entry.count < MAX_AUTH_FAILS_PER_IP;
}

function recordWebhookIpAuthFailure(ip: string, nowMs: number): void {
  const entry = ipAuthFailures.get(ip);
  if (!entry || nowMs > entry.resetAtMs) {
    ipAuthFailures.set(ip, { count: 1, resetAtMs: nowMs + AUTH_FAIL_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ ok: false, error: "FIREBASE_ADMIN_NOT_CONFIGURED" }, { status: 500 });
  }

  const nowMs = Date.now();
  const clientIp =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  if (!checkWebhookIpRateLimit(clientIp, nowMs)) {
    return NextResponse.json({ ok: false, error: "TOO_MANY_FAILED_ATTEMPTS" }, { status: 429 });
  }

  const declaredLen = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLen) && declaredLen > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  const gw = await getPaymentGatewayConfig();
  if (!gw.webhookSecret) {
    return NextResponse.json({ ok: false, error: "WEBHOOK_SECRET_NOT_CONFIGURED" }, { status: 500 });
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_BODY" }, { status: 400 });
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  // Authenticate via either Bearer / X-Api-Key token OR ptn1411/pay-personal HMAC-SHA256 signature
  const token = extractWebhookBearerOrApiKey({
    authorization: req.headers.get("authorization"),
    xSecretKey: req.headers.get("x-secret-key"),
    xSepayToken: req.headers.get("x-sepay-token"),
    xWebhookToken: req.headers.get("x-webhook-token"),
    xApiKey: req.headers.get("x-api-key"),
  });

  const tokenAuthenticated = Boolean(token && constantTimeTokenEqual(token, gw.webhookSecret));

  const hmacHeader =
    req.headers.get("x-sepay-signature") || req.headers.get("x-webhook-signature");
  const timestampHeader = req.headers.get("x-sepay-timestamp");

  const hmacAuthenticated = verifyPayPersonalHmacSignature({
    secret: gw.webhookSecret,
    rawBody,
    signatureHeader: hmacHeader,
    timestampHeader,
  });

  if (!tokenAuthenticated && !hmacAuthenticated) {
    recordWebhookIpAuthFailure(clientIp, nowMs);
    return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let payload: AnyObj;
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  const trimmedBody = rawBody.trim();
  if (contentType.includes("application/x-www-form-urlencoded")) {
    payload = Object.fromEntries(new URLSearchParams(rawBody).entries());
  } else if (trimmedBody.startsWith("{") || contentType.includes("application/json")) {
    try {
      payload = JSON.parse(rawBody) as AnyObj;
    } catch {
      try {
        payload = JSON.parse(rawBody.replace(/\r?\n/g, "\\n")) as AnyObj;
      } catch {
        return NextResponse.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
      }
    }
  } else if (trimmedBody) {
    // Plain text notification body sent directly from iPhone Shortcuts or Android MacroDroid
    payload = { title: "MobileNotification", message: rawBody };
  } else {
    return NextResponse.json({ ok: false, error: "EMPTY_BODY" }, { status: 400 });
  }

  const parsed = parseSePayWebhookPayload(payload, nowMs);
  const txnKey = `${parsed.provider}_${parsed.providerTxnId}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  const db = getAdminDb();

  // Persist raw webhook event first for tamper-proof reconciliation trail
  const eventId = crypto.randomUUID();
  await db.collection("bank_webhook_events").doc(eventId).set({
    provider: parsed.provider,
    txnKey,
    authMode: hmacAuthenticated ? "hmac_sha256" : "bearer_token",
    headers: collectDiagnosticHeaders(req),
    payload,
    receivedAtMs: nowMs,
  });

  if (!parsed.isIncoming) {
    return NextResponse.json({ ok: true, ignored: true, reason: "OUTGOING_TRANSFER" });
  }

  if (!verifyDestinationAccount(parsed.destinationAccount, gw.accountNumber)) {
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
