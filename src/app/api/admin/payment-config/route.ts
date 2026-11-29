import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPaymentGatewayConfig } from "@/lib/payments/config";
import { buildVietQRImageUrl, findBank, VIETQR_BANKS } from "@/lib/payments/vietqr";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  const gw = await getPaymentGatewayConfig();
  const sampleQrUrl = gw.accountNumber
    ? buildVietQRImageUrl({
        bankCode: gw.bankCode,
        accountNumber: gw.accountNumber,
        accountHolder: gw.accountName,
        amount: 79000,
        addInfo: "ENGHUB PM1A2B3C4D5E G3M",
        template: "compact2",
      })
    : "";

  return apiJson(req, {
    ok: true,
    config: {
      ...gw,
      sampleQrUrl,
    },
    banks: VIETQR_BANKS,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let body: {
    bankCode?: unknown;
    accountNumber?: unknown;
    accountName?: unknown;
    webhookSecret?: unknown;
    payPersonalUrl?: unknown;
    regenerateSecret?: unknown;
  } = {};

  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const current = await getPaymentGatewayConfig();
  const rawBank = typeof body.bankCode === "string" ? body.bankCode.trim() : current.bankCode;
  const bank = findBank(rawBank) || findBank(current.bankCode) || findBank("MB")!;

  const accountNumber =
    typeof body.accountNumber === "string"
      ? body.accountNumber.replace(/\s+/g, "").trim()
      : current.accountNumber;

  const accountName =
    typeof body.accountName === "string"
      ? body.accountName
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "D")
          .toUpperCase()
          .trim()
      : current.accountName;

  let webhookSecret =
    typeof body.webhookSecret === "string" && body.webhookSecret.trim()
      ? body.webhookSecret.trim()
      : current.webhookSecret;

  if (body.regenerateSecret === true || !webhookSecret) {
    webhookSecret = `eh_pp_${crypto.randomBytes(18).toString("hex")}`;
  }

  const payPersonalUrl =
    typeof body.payPersonalUrl === "string"
      ? body.payPersonalUrl.trim().replace(/\/+$/, "")
      : current.payPersonalUrl;

  const nowMs = Date.now();
  const db = getAdminDb();

  await db
    .collection("system_settings")
    .doc("payment_config")
    .set(
      {
        bankCode: bank.code,
        accountNumber,
        accountName,
        webhookSecret,
        payPersonalUrl,
        updatedAtMs: nowMs,
        updatedByEmail: auth.ctx.email,
      },
      { merge: true },
    );

  const updated = await getPaymentGatewayConfig();
  const sampleQrUrl = updated.accountNumber
    ? buildVietQRImageUrl({
        bankCode: updated.bankCode,
        accountNumber: updated.accountNumber,
        accountHolder: updated.accountName,
        amount: 79000,
        addInfo: "ENGHUB PM1A2B3C4D5E G3M",
        template: "compact2",
      })
    : "";

  return apiJson(req, {
    ok: true,
    config: {
      ...updated,
      sampleQrUrl,
    },
  });
}
