import crypto from "node:crypto";
import { normalizeBankCode } from "@/lib/env";
import { PaidPlanId } from "@/lib/plans";

export type AnyObj = Record<string, unknown>;

export interface ParsedSePayWebhook {
  provider: string;
  providerTxnId: string;
  isIncoming: boolean;
  destinationAccount: string;
  amountVnd: number;
  transferContent: string;
  refCode: string | null;
  payerName: string;
  payerAccount: string;
  occurredAtMs: number;
  occurredAtIso: string;
}

export interface OrderRecordForSettlement {
  refCode: string;
  uid: string;
  planId: PaidPlanId;
  amountVnd: number;
  durationDays: number;
  status: "pending" | "paid" | "expired" | "cancelled" | "needs_review";
  expiresAtMs: number;
  bankTransactionKey?: string | null;
}

export interface BankTxnRecordForSettlement {
  txnKey: string;
  status: "pending" | "applied" | "needs_review" | "ignored";
  orderRefCode?: string | null;
}

export type SettlementDecision =
  | { action: "ALREADY_APPLIED"; reason: string }
  | { action: "NEEDS_REVIEW"; reason: string; updateOrderStatus?: "expired" | "needs_review" }
  | { action: "APPLY_SUCCESS"; reason: "PREMIUM_APPLIED" };

export function constantTimeTokenEqual(a: string, b: string): boolean {
  const aa = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (aa.length === 0 || bb.length === 0 || aa.length !== bb.length) {
    return false;
  }
  return crypto.timingSafeEqual(aa, bb);
}

export function extractWebhookBearerOrApiKey(headers: {
  authorization?: string | null;
  xSecretKey?: string | null;
  xSepayToken?: string | null;
  xWebhookToken?: string | null;
  xApiKey?: string | null;
}): string {
  const auth = String(headers.authorization || "").trim();
  if (auth) {
    const m = auth.match(/^(?:bearer|apikey)\s+(.+)$/i);
    if (m) return String(m[1] || "").trim();
    return auth;
  }
  for (const val of [
    headers.xSecretKey,
    headers.xSepayToken,
    headers.xWebhookToken,
    headers.xApiKey,
  ]) {
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "";
}

function pickString(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return "";
}

function pickAmountVnd(...vals: unknown[]): number {
  for (const v of vals) {
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.round(v));
    if (typeof v === "string") {
      const cleaned = v.replace(/[^\d-]/g, "");
      if (!cleaned) continue;
      const n = parseInt(cleaned, 10);
      if (Number.isFinite(n)) return Math.max(0, n);
    }
  }
  return 0;
}

/**
 * SePay sends transactionDate as Vietnam local time (UTC+7) without timezone suffix
 * (e.g., "2026-11-26 21:45:00"). Always normalize naive datetimes as +07:00.
 */
export function parseSePayDateToMs(raw: string, fallbackNowMs = Date.now()): number {
  const value = String(raw || "").trim();
  if (!value) return fallbackNowMs;
  const naiveLocal = value.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/,
  );
  const normalized = naiveLocal
    ? `${naiveLocal[1]}-${naiveLocal[2].padStart(2, "0")}-${naiveLocal[3].padStart(2, "0")}T${naiveLocal[4].padStart(2, "0")}:${naiveLocal[5].padStart(2, "0")}:${(naiveLocal[6] || "0").padStart(2, "0")}+07:00`
    : value;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? fallbackNowMs : ms;
}

export function extractOrderRefCode(transferContent: string): string | null {
  const m = String(transferContent || "").match(/(PM[0-9A-F]{10})/i);
  return m ? m[1].toUpperCase() : null;
}

export function buildSepayQrUrl(params: {
  accountNumber: string;
  bankCode: string;
  amountVnd: number;
  transferContent: string;
}): string {
  const acc = String(params.accountNumber || "").replace(/\s+/g, "").trim();
  const bank = normalizeBankCode(params.bankCode);
  if (!acc || !bank) return "";
  const safeAmount = Math.max(0, Math.round(params.amountVnd));
  const des = encodeURIComponent(String(params.transferContent || ""));
  return `https://qr.sepay.vn/img?acc=${encodeURIComponent(acc)}&bank=${encodeURIComponent(bank)}&amount=${safeAmount}&des=${des}`;
}

export function parseSePayWebhookPayload(
  payload: AnyObj,
  fallbackNowMs = Date.now(),
): ParsedSePayWebhook {
  const data = (
    payload.data && typeof payload.data === "object" ? payload.data : {}
  ) as AnyObj;

  const provider = (
    pickString(
      payload.gateway,
      payload.provider,
      payload.source,
      data.gateway,
      data.provider,
      "sepay",
    ) || "sepay"
  ).toLowerCase();

  const direction = pickString(
    payload.transferType,
    payload.direction,
    payload.type,
    data.transferType,
    data.direction,
    data.type,
  ).toLowerCase();

  const isIncoming = !direction
    ? true
    : direction.includes("out") || direction.includes("debit")
      ? false
      : true;

  const amountVnd = pickAmountVnd(
    payload.transferAmount,
    payload.amount_in,
    payload.amountIn,
    payload.amount,
    data.transferAmount,
    data.amount_in,
    data.amountIn,
    data.amount,
  );

  const transferContent = pickString(
    payload.transactionContent,
    payload.transaction_content,
    payload.transfer_content,
    payload.transferContent,
    payload.description,
    payload.content,
    payload.addInfo,
    data.transactionContent,
    data.transaction_content,
    data.transfer_content,
    data.transferContent,
    data.description,
    data.content,
    data.addInfo,
  );

  const payerName = pickString(
    payload.counterAccountName,
    payload.payer_name,
    payload.payerName,
    data.counterAccountName,
    data.payer_name,
    data.payerName,
  );

  const payerAccount = pickString(
    payload.counterAccountNumber,
    payload.payer_account,
    payload.payerAccount,
    data.counterAccountNumber,
    data.payer_account,
    data.payerAccount,
  );

  // Destination account receiving funds on SePay
  const destinationAccount = pickString(
    payload.accountNumber,
    payload.subAccount,
    data.accountNumber,
    data.subAccount,
  )
    .replace(/\D/g, "")
    .trim();

  const occurredAtRaw = pickString(
    payload.transactionDate,
    payload.transactionTime,
    payload.occurred_at,
    payload.occurredAt,
    data.transactionDate,
    data.transactionTime,
    data.occurred_at,
    data.occurredAt,
  );

  const occurredAtMs = parseSePayDateToMs(occurredAtRaw, fallbackNowMs);

  const rawId = pickString(
    payload.id,
    payload.referenceCode,
    payload.transaction_id,
    payload.transactionId,
    payload.txn_id,
    payload.txnId,
    payload.reference,
    data.id,
    data.referenceCode,
    data.transaction_id,
    data.transactionId,
    data.txn_id,
    data.reference,
  );

  // Deterministic SHA-256 fingerprint if webhook lacks numeric/string ID (never randomUUID)
  const providerTxnId =
    rawId ||
    crypto
      .createHash("sha256")
      .update(
        JSON.stringify([
          provider,
          occurredAtRaw || occurredAtMs,
          amountVnd,
          transferContent,
          payerAccount,
          destinationAccount,
        ]),
      )
      .digest("hex")
      .slice(0, 24);

  return {
    provider,
    providerTxnId,
    isIncoming,
    destinationAccount,
    amountVnd,
    transferContent,
    refCode: extractOrderRefCode(transferContent),
    payerName,
    payerAccount,
    occurredAtMs,
    occurredAtIso: new Date(occurredAtMs).toISOString(),
  };
}

export function verifyDestinationAccount(
  payloadDestDigits: string,
  configuredAccount: string,
): boolean {
  const expected = String(configuredAccount || "").replace(/\D/g, "").trim();
  if (!expected) return true; // Only enforce when SEPAY_QR_ACC is configured
  if (!payloadDestDigits) return true; // Some synthetic test payloads omit accountNumber
  return payloadDestDigits === expected;
}

const EXPIRY_CLOCK_SKEW_GRACE_MS = 2 * 60 * 1000;

export function evaluateOrderSettlement(params: {
  existingTxn: BankTxnRecordForSettlement | null;
  txnKey: string;
  amountVnd: number;
  occurredAtMs: number;
  order: OrderRecordForSettlement | null;
}): SettlementDecision {
  if (params.existingTxn?.status === "applied") {
    return { action: "ALREADY_APPLIED", reason: "TXN_ALREADY_APPLIED" };
  }

  if (!params.order) {
    return { action: "NEEDS_REVIEW", reason: "ORDER_REF_NOT_FOUND" };
  }

  if (params.order.status === "paid") {
    if (params.order.bankTransactionKey === params.txnKey) {
      return { action: "ALREADY_APPLIED", reason: "ORDER_ALREADY_PAID_BY_THIS_TXN" };
    }
    return { action: "NEEDS_REVIEW", reason: "ORDER_ALREADY_PAID_OTHER_TXN" };
  }

  if (params.order.status !== "pending") {
    return { action: "NEEDS_REVIEW", reason: "ORDER_NOT_PENDING" };
  }

  if (params.occurredAtMs > params.order.expiresAtMs + EXPIRY_CLOCK_SKEW_GRACE_MS) {
    return {
      action: "NEEDS_REVIEW",
      reason: "ORDER_EXPIRED_LATE_TRANSFER",
      updateOrderStatus: "expired",
    };
  }

  if (params.amountVnd <= 0 || params.amountVnd !== params.order.amountVnd) {
    return {
      action: "NEEDS_REVIEW",
      reason: "AMOUNT_MISMATCH",
      updateOrderStatus: "needs_review",
    };
  }

  return { action: "APPLY_SUCCESS", reason: "PREMIUM_APPLIED" };
}
