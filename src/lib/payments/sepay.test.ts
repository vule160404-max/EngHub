import { describe, expect, it } from "vitest";
import {
  constantTimeTokenEqual,
  evaluateOrderSettlement,
  extractOrderRefCode,
  extractWebhookBearerOrApiKey,
  parseSePayDateToMs,
  parseSePayWebhookPayload,
  verifyDestinationAccount,
} from "./sepay";

describe("SePay Security & Reconciliation Engine", () => {
  it("validates webhook secret in constant time and handles Apikey prefix", () => {
    const tok = extractWebhookBearerOrApiKey({
      authorization: "Apikey super_secret_token_32_chars_long_1234",
    });
    expect(tok).toBe("super_secret_token_32_chars_long_1234");
    expect(constantTimeTokenEqual(tok, "super_secret_token_32_chars_long_1234")).toBe(true);
    expect(constantTimeTokenEqual(tok, "super_secret_token_32_chars_long_1235")).toBe(false);
    expect(constantTimeTokenEqual(tok, "short")).toBe(false);
    expect(constantTimeTokenEqual("", "")).toBe(false);
  });

  it("extracts PM<10hex> refCode even when banks strip all spaces", () => {
    expect(extractOrderRefCode("ENGHUB PM1A2B3C4D5E G3M")).toBe("PM1A2B3C4D5E");
    expect(extractOrderRefCode("MBVCB.9981.ENGHUBPM1A2B3C4D5EG3M.CT")).toBe("PM1A2B3C4D5E");
    expect(extractOrderRefCode("chuyen khoan khong co ma")).toBeNull();
  });

  it("treats naive SePay transactionDate strings strictly as UTC+7 (Asia/Ho_Chi_Minh)", () => {
    const ms = parseSePayDateToMs("2026-11-26 21:45:00");
    expect(ms).toBe(Date.parse("2026-11-26T21:45:00+07:00"));
  });

  it("builds deterministic transaction ID when provider omits ID and checks incoming/account", () => {
    const base = {
      gateway: "MBBank",
      transferType: "in",
      accountNumber: "688616046886",
      transferAmount: 79000,
      content: "ENGHUB PM1A2B3C4D5E G3M",
      transactionDate: "2026-11-26 21:45:00",
    };
    const p1 = parseSePayWebhookPayload(base);
    const p2 = parseSePayWebhookPayload(base);
    expect(p1.providerTxnId).toBe(p2.providerTxnId);
    expect(p1.isIncoming).toBe(true);
    expect(verifyDestinationAccount(p1.destinationAccount, "688616046886")).toBe(true);
    expect(verifyDestinationAccount(p1.destinationAccount, "999999999")).toBe(false);

    const outgoing = parseSePayWebhookPayload({ ...base, transferType: "out" });
    expect(outgoing.isIncoming).toBe(false);
  });

  it("blocks duplicate txn settlement, amount mismatch, and late arrivals cleanly", () => {
    const now = Date.parse("2026-11-26T21:50:00+07:00");
    const order = {
      refCode: "PM1A2B3C4D5E",
      uid: "u1",
      planId: "focus_3m" as const,
      amountVnd: 79000,
      durationDays: 90,
      status: "pending" as const,
      expiresAtMs: now + 30 * 60 * 1000,
    };

    expect(
      evaluateOrderSettlement({
        existingTxn: { txnKey: "sepay_1", status: "applied" },
        txnKey: "sepay_1",
        amountVnd: 79000,
        occurredAtMs: now,
        order,
      }),
    ).toEqual({ action: "ALREADY_APPLIED", reason: "TXN_ALREADY_APPLIED" });

    expect(
      evaluateOrderSettlement({
        existingTxn: null,
        txnKey: "sepay_2",
        amountVnd: 49000,
        occurredAtMs: now,
        order,
      }),
    ).toEqual({
      action: "NEEDS_REVIEW",
      reason: "AMOUNT_MISMATCH",
      updateOrderStatus: "needs_review",
    });

    expect(
      evaluateOrderSettlement({
        existingTxn: null,
        txnKey: "sepay_3",
        amountVnd: 79000,
        occurredAtMs: order.expiresAtMs + 10 * 60 * 1000,
        order,
      }),
    ).toEqual({
      action: "NEEDS_REVIEW",
      reason: "ORDER_EXPIRED_LATE_TRANSFER",
      updateOrderStatus: "expired",
    });

    expect(
      evaluateOrderSettlement({
        existingTxn: null,
        txnKey: "sepay_4",
        amountVnd: 79000,
        occurredAtMs: now,
        order,
      }),
    ).toEqual({ action: "APPLY_SUCCESS", reason: "PREMIUM_APPLIED" });
  });
});
