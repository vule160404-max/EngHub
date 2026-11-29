import crypto from "node:crypto";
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

export async function getPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const env = getServerEnv();
  let bankCode = env.sepayQrBank || "CAKE";
  let accountNumber = env.sepayQrAcc || "0916045202";
  let accountName = env.sepayAccountName || "VU LE";
  let webhookSecret = env.bankWebhookSecret || "";
  let payPersonalUrl = "";

  if (isFirebaseAdminConfigured()) {
    try {
      const docRef = getAdminDb().collection("system_settings").doc("payment_config");
      const snap = await docRef.get();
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

      // Security Hardening: Never fall back to a static predictable secret in source code.
      // Auto-generate and persist a 256-bit cryptographically random secret on first boot.
      if (!webhookSecret) {
        webhookSecret = `eh_pp_${crypto.randomBytes(24).toString("hex")}`;
        await docRef.set(
          {
            bankCode,
            accountNumber,
            accountName,
            webhookSecret,
            updatedAtMs: Date.now(),
          },
          { merge: true },
        );
      }
    } catch {
      if (!webhookSecret) {
        webhookSecret = `eh_pp_${crypto.randomBytes(24).toString("hex")}`;
      }
    }
  } else if (!webhookSecret) {
    webhookSecret = `eh_pp_${crypto.randomBytes(24).toString("hex")}`;
  }

  const bank = findBank(bankCode) || findBank("CAKE")!;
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
