import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  constantTimeTokenEqual,
  evaluateOrderSettlement,
  extractOrderRefCode,
  extractWebhookBearerOrApiKey,
  parseSePayDateToMs,
  parseSePayWebhookPayload,
  verifyDestinationAccount,
  verifyPayPersonalHmacSignature,
} from "./sepay";
import { buildVietQRImageUrl, crc16, findBank, generateVietQRPayload } from "./vietqr";

describe("SePay & Pay-Personal Security & Reconciliation Engine", () => {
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

  it("verifies ptn1411/pay-personal HMAC-SHA256 signatures (timestamped and raw)", () => {
    const secret = "eh_pp_test_secret_123";
    const rawBody = JSON.stringify({ order_id: "PM1A2B3C4D5E", amount: 79000 });
    const nowMs = 1_760_000_000_000;
    const ts = String(Math.floor(nowMs / 1000));

    const tsSig = crypto
      .createHmac("sha256", secret)
      .update(`${ts}.${rawBody}`, "utf8")
      .digest("hex");

    expect(
      verifyPayPersonalHmacSignature({
        secret,
        rawBody,
        signatureHeader: tsSig,
        timestampHeader: ts,
        nowMs,
      }),
    ).toBe(true);

    // Expired timestamp (>600s skew) must fail
    expect(
      verifyPayPersonalHmacSignature({
        secret,
        rawBody,
        signatureHeader: tsSig,
        timestampHeader: String(Number(ts) - 1000),
        nowMs,
      }),
    ).toBe(false);

    // Raw body sha256=<hex> header without timestamp
    const rawSig = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
    expect(
      verifyPayPersonalHmacSignature({
        secret,
        rawBody,
        signatureHeader: `sha256=${rawSig}`,
      }),
    ).toBe(true);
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
    // Masked account number from pay-personal email parser (e.g. Cake/ACB xxxx16046886)
    expect(verifyDestinationAccount("xxxx16046886", "688616046886")).toBe(true);
    expect(verifyDestinationAccount(p1.destinationAccount, "999999999")).toBe(false);

    const outgoing = parseSePayWebhookPayload({ ...base, transferType: "out" });
    expect(outgoing.isIncoming).toBe(false);
  });

  it("parses ptn1411/pay-personal Standard JSON webhook payload cleanly", () => {
    const payPersonalJson = {
      id: "txn_cake_9912",
      order_id: "PM1A2B3C4D5E",
      reference_code: "CAKE9912",
      amount: 79000,
      bank_code: "CAKE",
      bank_name: "CAKE by VPBank",
      account_number: "xxxx5202",
      sender_name: "NGUYEN VAN A",
      transaction_type: "credit",
      transaction_date: "2026-11-26T14:45:00.000Z",
      description: "Chuyen tien ENGHUB PM1A2B3C4D5E G3M",
    };
    const parsed = parseSePayWebhookPayload(payPersonalJson);
    expect(parsed.provider).toBe("cake");
    expect(parsed.providerTxnId).toBe("txn_cake_9912");
    expect(parsed.isIncoming).toBe(true);
    expect(parsed.amountVnd).toBe(79000);
    expect(parsed.refCode).toBe("PM1A2B3C4D5E");
    expect(parsed.payerName).toBe("NGUYEN VAN A");
    expect(verifyDestinationAccount(parsed.destinationAccount, "0916045202")).toBe(true);
  });

  it("generates valid EMVCo NAPAS 247 VietQR payload and VietQR image URL", () => {
    const cake = findBank("CAKE by VPBank");
    expect(cake?.bin).toBe("546034");

    const emv = generateVietQRPayload({
      bin: "970422",
      accountNumber: "0916045202",
      amount: 79000,
      addInfo: "ENGHUB PM1A2B3C4D5E G3M",
    });
    expect(emv.startsWith("00020101021238")).toBe(true);
    expect(emv.includes("A000000727")).toBe(true);
    expect(emv.slice(-4)).toBe(crc16(emv.slice(0, -4)));

    const imgUrl = buildVietQRImageUrl({
      bankCode: "MB",
      accountNumber: "0916045202",
      accountHolder: "VU LE",
      amount: 79000,
      addInfo: "ENGHUB PM1A2B3C4D5E G3M",
    });
    expect(imgUrl).toContain("https://img.vietqr.io/image/MB-0916045202-compact2.png");
    expect(imgUrl).toContain("amount=79000");
  });

  it("parses raw mobile push notifications directly from iPhone Shortcuts or Android MacroDroid", () => {
    const macroDroidPayload = {
      title: "MBBank",
      body: "TK 0916xxx202|GD: +79,000VND 29/11/26 23:10|SD: 5,250,000VND|ND: ENGHUB PM1A2B3C4D5E G3M",
    };
    const parsed = parseSePayWebhookPayload(macroDroidPayload);
    expect(parsed.isIncoming).toBe(true);
    expect(parsed.amountVnd).toBe(79000);
    expect(parsed.refCode).toBe("PM1A2B3C4D5E");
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

    // Overpayment (e.g. customer transfers 80,000 VND for a 79,000 VND plan) auto-activates cleanly
    expect(
      evaluateOrderSettlement({
        existingTxn: null,
        txnKey: "sepay_5",
        amountVnd: 80000,
        occurredAtMs: now,
        order,
      }),
    ).toEqual({ action: "APPLY_SUCCESS", reason: "PREMIUM_APPLIED" });
  });
});
