import { getServerEnv } from "@/lib/env";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { findBank } from "@/lib/payments/vietqr";

export interface PaymentGatewayConfig {
  bankCode: string;
  bankShortName: string;
  bankBin: string;
  bankLogo: string;
  accountNumber: string;
  accountName: string;
  webhookSecret: string;
  payPersonalUrl: string;
}

const DEFAULT_DEV_WEBHOOK_SECRET = "enghub_pay_personal_secret_2026";

export async function getPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const env = getServerEnv();
  let bankCode = env.sepayQrBank || "CAKE";
  let accountNumber = env.sepayQrAcc || "0916045202";
  let accountName = env.sepayAccountName || "VU LE";
  let webhookSecret = env.bankWebhookSecret || DEFAULT_DEV_WEBHOOK_SECRET;
  let payPersonalUrl = "";

  if (isFirebaseAdminConfigured()) {
    try {
      const snap = await getAdminDb()
        .collection("system_settings")
        .doc("payment_config")
        .get();
      if (snap.exists) {
        const d = snap.data() || {};
        if (typeof d.bankCode === "string" && d.bankCode.trim()) {
          bankCode = d.bankCode.trim().toUpperCase();
        }
        if (typeof d.accountNumber === "string" && d.accountNumber.trim()) {
          accountNumber = d.accountNumber.trim();
        }
        if (typeof d.accountName === "string" && d.accountName.trim()) {
          accountName = d.accountName.trim();
        }
        if (typeof d.webhookSecret === "string" && d.webhookSecret.trim()) {
          webhookSecret = d.webhookSecret.trim();
        }
        if (typeof d.payPersonalUrl === "string" && d.payPersonalUrl.trim()) {
          payPersonalUrl = d.payPersonalUrl.trim();
        }
      }
    } catch {
      // Fallback to env defaults
    }
  }

  const bank = findBank(bankCode) || findBank("MB")!;
  return {
    bankCode: bank.code,
    bankShortName: bank.shortName,
    bankBin: bank.bin,
    bankLogo: bank.logo,
    accountNumber,
    accountName,
    webhookSecret,
    payPersonalUrl,
  };
}
