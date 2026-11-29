function cleanPrivateKey(raw: string): string {
  let v = (raw || "").trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  return v.replace(/\\n/g, "\n").trim();
}

export function getServerEnv() {
  return {
    appOrigin: (process.env.APP_ORIGIN || "").trim(),
    r2AccountId: (process.env.R2_ACCOUNT_ID || "").trim(),
    r2AccessKeyId: (process.env.R2_ACCESS_KEY_ID || "").trim(),
    r2SecretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || "").trim(),
    r2Bucket: (process.env.R2_BUCKET || "mvklass-exam-files").trim(),
    r2PublicCdnUrl: (
      process.env.NEXT_PUBLIC_R2_CDN_URL ||
      process.env.R2_PUBLIC_CDN_URL ||
      ""
    )
      .trim()
      .replace(/\/+$/, ""),
    firebaseProjectId: (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      ""
    ).trim(),
    firebaseClientEmail: (process.env.FIREBASE_CLIENT_EMAIL || "").trim(),
    firebasePrivateKey: cleanPrivateKey(process.env.FIREBASE_PRIVATE_KEY || ""),
    adminEmails: (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    sepayQrBank: normalizeBankCode(process.env.SEPAY_QR_BANK || "CAKE"),
    sepayQrAcc: (process.env.SEPAY_QR_ACC || "").replace(/\s+/g, "").trim(),
    sepayAccountName: (process.env.SEPAY_ACCOUNT_NAME || "").trim(),
    bankWebhookSecret: (process.env.BANK_WEBHOOK_SECRET || "").trim(),
    nvidiaApiKey: (
      process.env.NVIDIA_API_KEY ||
      process.env.DEFAULT_NVIDIA_API_KEY ||
      process.env.NVIDIA_NIM_API_KEY ||
      ""
    ).trim(),
    nvidiaModel: (
      process.env.NVIDIA_MODEL ||
      "meta/llama-3.3-70b-instruct"
    ).trim(),
    geminiApiKey: (
      process.env.GEMINI_API_KEY ||
      process.env.DEFAULT_GEMINI_API_KEY ||
      ""
    ).trim(),
  };
}

export function normalizeBankCode(raw: string): string {
  const code = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (code === "MBB" || code === "MBBANK") return "MB";
  return code || "MB";
}

export function getCorsOrigin(requestOrigin: string | null): string | null {
  const configured = (process.env.APP_ORIGIN || "").trim().replace(/\/+$/, "");
  if (!requestOrigin) return configured || null;
  const cleanOrigin = requestOrigin.trim().replace(/\/+$/, "");
  if (configured && cleanOrigin === configured) return cleanOrigin;
  if (
    process.env.NODE_ENV !== "production" &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin)
  ) {
    return cleanOrigin;
  }
  return null;
}
