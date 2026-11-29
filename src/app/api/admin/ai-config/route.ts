import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getServerEnv } from "@/lib/env";
import { getAdminDb } from "@/lib/firebase/admin";

export type AiGradingProvider = "nvidia" | "gemini";

export interface AiGraderConfigDoc {
  provider: AiGradingProvider;
  nvidiaApiKey: string;
  nvidiaModel: string;
  geminiApiKey: string;
  geminiModel: string;
  updatedAtMs: number;
  updatedByEmail: string;
}

export const DEFAULT_NVIDIA_MODEL = "meta/llama-3.3-70b-instruct";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const NVIDIA_MODEL_PRESETS = [
  { id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B Instruct (Mặc định · Nhanh & Chuẩn JSON)" },
  { id: "qwen/qwen2.5-72b-instruct", label: "Qwen 2.5 72B Instruct" },
  { id: "deepseek-ai/deepseek-r1", label: "DeepSeek R1 (Lập luận sâu)" },
  { id: "google/gemma-2-27b-it", label: "Gemma 2 27B IT" },
];

function maskKey(key: string): string {
  const clean = (key || "").trim();
  if (!clean) return "";
  if (clean.length <= 10) return "••••••••";
  return `${clean.slice(0, 8)}••••••••${clean.slice(-4)}`;
}

export async function resolveAiGraderRuntimeConfig(): Promise<{
  provider: AiGradingProvider;
  nvidiaApiKey: string;
  nvidiaKeySource: "firestore_admin" | "env_default" | "built_in";
  nvidiaModel: string;
  geminiApiKey: string;
  geminiModel: string;
  updatedAtMs: number | null;
  updatedByEmail: string | null;
}> {
  const env = getServerEnv();
  const db = getAdminDb();
  const snap = await db.collection("system_settings").doc("ai_grader").get();
  const data = (snap.exists ? snap.data() : {}) as Partial<AiGraderConfigDoc>;

  const dbNvidia = (data.nvidiaApiKey || "").trim();
  const envNvidia = env.nvidiaApiKey;
  const nvidiaApiKey = dbNvidia || envNvidia;
  const nvidiaKeySource: "firestore_admin" | "env_default" | "built_in" = dbNvidia
    ? "firestore_admin"
    : envNvidia
      ? "env_default"
      : "built_in";

  const geminiApiKey = ((data.geminiApiKey || "").trim() || env.geminiApiKey).trim();
  const provider: AiGradingProvider =
    data.provider === "gemini" && geminiApiKey ? "gemini" : "nvidia";

  return {
    provider,
    nvidiaApiKey,
    nvidiaKeySource,
    nvidiaModel: (data.nvidiaModel || env.nvidiaModel || DEFAULT_NVIDIA_MODEL).trim(),
    geminiApiKey,
    geminiModel: (data.geminiModel || DEFAULT_GEMINI_MODEL).trim(),
    updatedAtMs: data.updatedAtMs || null,
    updatedByEmail: data.updatedByEmail || null,
  };
}

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;
  if (auth.ctx.profile.role !== "admin") {
    return apiJson(req, { ok: false, error: "ADMIN_REQUIRED" }, 403);
  }

  const resolved = await resolveAiGraderRuntimeConfig();

  return apiJson(req, {
    ok: true,
    config: {
      provider: resolved.provider,
      nvidiaModel: resolved.nvidiaModel,
      geminiModel: resolved.geminiModel,
      hasNvidiaKey: Boolean(resolved.nvidiaApiKey),
      nvidiaKeySource: resolved.nvidiaKeySource,
      nvidiaKeyMasked: resolved.nvidiaApiKey
        ? maskKey(resolved.nvidiaApiKey)
        : "Chế độ NVIDIA Mặc định (Tự động chấm điểm)",
      hasGeminiKey: Boolean(resolved.geminiApiKey),
      geminiKeyMasked: maskKey(resolved.geminiApiKey),
      updatedAtMs: resolved.updatedAtMs,
      updatedByEmail: resolved.updatedByEmail,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;
  if (auth.ctx.profile.role !== "admin") {
    return apiJson(req, { ok: false, error: "ADMIN_REQUIRED" }, 403);
  }

  let body: {
    provider?: string;
    nvidiaApiKey?: string;
    nvidiaModel?: string;
    geminiApiKey?: string;
    geminiModel?: string;
    clearNvidiaKey?: boolean;
    clearGeminiKey?: boolean;
  } = {};

  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const db = getAdminDb();
  const docRef = db.collection("system_settings").doc("ai_grader");
  const snap = await docRef.get();
  const prev = (snap.exists ? snap.data() : {}) as Partial<AiGraderConfigDoc>;

  const provider: AiGradingProvider =
    body.provider === "gemini" ? "gemini" : "nvidia";

  let nvidiaApiKey = prev.nvidiaApiKey || "";
  if (body.clearNvidiaKey) {
    nvidiaApiKey = "";
  } else if (typeof body.nvidiaApiKey === "string" && body.nvidiaApiKey.trim()) {
    nvidiaApiKey = body.nvidiaApiKey.trim();
  }

  let geminiApiKey = prev.geminiApiKey || "";
  if (body.clearGeminiKey) {
    geminiApiKey = "";
  } else if (typeof body.geminiApiKey === "string" && body.geminiApiKey.trim()) {
    geminiApiKey = body.geminiApiKey.trim();
  }

  const nvidiaModel =
    (typeof body.nvidiaModel === "string" && body.nvidiaModel.trim()) ||
    prev.nvidiaModel ||
    DEFAULT_NVIDIA_MODEL;

  const geminiModel =
    (typeof body.geminiModel === "string" && body.geminiModel.trim()) ||
    prev.geminiModel ||
    DEFAULT_GEMINI_MODEL;

  const nowMs = Date.now();
  const updated: AiGraderConfigDoc = {
    provider,
    nvidiaApiKey,
    nvidiaModel,
    geminiApiKey,
    geminiModel,
    updatedAtMs: nowMs,
    updatedByEmail: auth.ctx.email,
  };

  await docRef.set(updated, { merge: true });
  const resolved = await resolveAiGraderRuntimeConfig();

  return apiJson(req, {
    ok: true,
    config: {
      provider: resolved.provider,
      nvidiaModel: resolved.nvidiaModel,
      geminiModel: resolved.geminiModel,
      hasNvidiaKey: Boolean(resolved.nvidiaApiKey),
      nvidiaKeySource: resolved.nvidiaKeySource,
      nvidiaKeyMasked: resolved.nvidiaApiKey
        ? maskKey(resolved.nvidiaApiKey)
        : "Chế độ NVIDIA Mặc định (Tự động chấm điểm)",
      hasGeminiKey: Boolean(resolved.geminiApiKey),
      geminiKeyMasked: maskKey(resolved.geminiApiKey),
      updatedAtMs: nowMs,
      updatedByEmail: auth.ctx.email,
    },
  });
}
