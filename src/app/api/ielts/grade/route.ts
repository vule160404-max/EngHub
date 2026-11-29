import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  AiGraderConfigDoc,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_NVIDIA_MODEL,
} from "@/app/api/admin/ai-config/route";
import { summarizeChartSpecForPrompt } from "@/lib/ielts/charts";
import { countWords } from "@/lib/ielts/gemini";
import type { IeltsTrack, IeltsWritingPrompt, WritingGradeResult } from "@/lib/ielts/types";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

function parseJsonLoose(rawText: string): Record<string, unknown> | null {
  // Strip <think>...</think> reasoning blocks if returned by DeepSeek R1
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const cleaned = withoutThink
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function clampBand(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 5.5;
  return Math.max(0, Math.min(9, Math.round(n * 2) / 2));
}

function normalizeGradeResult(parsed: Record<string, unknown>): WritingGradeResult {
  const ta = clampBand(parsed.ta);
  const cc = clampBand(parsed.cc);
  const lr = clampBand(parsed.lr);
  const gra = clampBand(parsed.gra);
  const overall = clampBand(parsed.overall ?? (ta + cc + lr + gra) / 4);
  const rawCorr = Array.isArray(parsed.corrections) ? parsed.corrections : [];
  const corrections = rawCorr.slice(0, 8).map((c) => {
    const item = (c || {}) as Record<string, unknown>;
    return {
      wrong: String(item.wrong || ""),
      right: String(item.right || ""),
      category: String(item.category || "Accuracy"),
      reason: String(item.reason || ""),
    };
  });

  return {
    ta,
    cc,
    lr,
    gra,
    overall,
    corrections,
    rewrite: String(parsed.rewrite || parsed.band65_rewrite || ""),
    summaryVi: String(parsed.summaryVi || parsed.summary_vi || ""),
  };
}

function buildExaminerSystemPrompt(
  prompt: IeltsWritingPrompt,
  essay: string,
  track: IeltsTrack,
): string {
  const chartSummary = summarizeChartSpecForPrompt(prompt.chartSpecJson);
  const targetLabel = track === "8.0" ? "Band 8.0" : "Band 7.0";

  return [
    "You are a strict, official IELTS Writing examiner.",
    "Evaluate the student's essay and return ONLY valid JSON (no markdown fences, no commentary outside JSON) with this exact shape:",
    '{ "ta": 6.5, "cc": 6.5, "lr": 6.5, "gra": 6.0, "overall": 6.5, "corrections": [{"wrong":"...","right":"...","category":"Grammar/Vocab/Coherence/Task","reason":"Short Vietnamese explanation"}], "rewrite": "Improved natural model rewrite...", "summaryVi": "Concise Vietnamese action plan (2-3 sentences)" }',
    `Target rewrite level: ${targetLabel}. Keep corrections <= 6 highest-impact errors.`,
    "",
    `Task Type: ${prompt.mode}`,
    `Topic & Title: ${prompt.title}`,
    `Prompt: ${prompt.prompt}`,
    chartSummary ? `Task 1 Chart Data:\n${chartSummary}` : "",
    `Student Essay (${countWords(essay)} words):\n${essay.trim()}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function callNvidiaNim(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
}): Promise<{ result: WritingGradeResult; model: string }> {
  const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages: [
        {
          role: "system",
          content:
            "You are an official IELTS Writing examiner. Always respond with a single valid JSON object only.",
        },
        {
          role: "user",
          content: params.systemPrompt,
        },
      ],
      temperature: 0.2,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let msg = `NVIDIA API HTTP ${res.status}`;
    try {
      const errJson = JSON.parse(errText) as { detail?: string; error?: { message?: string } };
      msg = errJson.detail || errJson.error?.message || msg;
    } catch {
      if (errText) msg = `${msg}: ${errText.slice(0, 160)}`;
    }
    throw new Error(`Lỗi NVIDIA API: ${msg}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || "";
  const parsed = parseJsonLoose(content);
  if (!parsed) {
    throw new Error("NVIDIA AI trả về định dạng không đọc được JSON. Vui lòng thử lại.");
  }

  return {
    model: `NVIDIA · ${params.model}`,
    result: normalizeGradeResult(parsed),
  };
}

async function callGeminiApi(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
}): Promise<{ result: WritingGradeResult; model: string }> {
  const modelsToTry = Array.from(
    new Set([params.model || DEFAULT_GEMINI_MODEL, "gemini-2.5-flash", "gemini-2.0-flash"]),
  );
  let lastError = "Không thể kết nối Gemini API.";

  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      params.apiKey.trim(),
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: params.systemPrompt }] }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg =
        (errBody as { error?: { message?: string } })?.error?.message || `HTTP ${res.status}`;
      lastError = msg;
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new Error(`Lỗi Gemini API Key: ${msg}`);
      }
      continue;
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = parseJsonLoose(text);
    if (!parsed) {
      lastError = "Gemini trả về định dạng không đọc được JSON.";
      continue;
    }

    return {
      model: `Gemini · ${model}`,
      result: normalizeGradeResult(parsed),
    };
  }

  throw new Error(lastError);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  let body: {
    prompt?: IeltsWritingPrompt;
    essay?: string;
    track?: IeltsTrack;
  } = {};

  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const prompt = body.prompt;
  const essay = String(body.essay || "").trim();
  const track: IeltsTrack = body.track === "8.0" ? "8.0" : "6.5";

  if (!prompt || !prompt.prompt || countWords(essay) < 25) {
    return apiJson(
      req,
      { ok: false, error: "Bài viết cần tối thiểu 25 từ để AI chấm điểm." },
      400,
    );
  }

  const db = getAdminDb();
  const snap = await db.collection("system_settings").doc("ai_grader").get();
  const cfg = (snap.exists ? snap.data() : {}) as Partial<AiGraderConfigDoc>;

  const nvidiaKey = (cfg.nvidiaApiKey || process.env.NVIDIA_API_KEY || "").trim();
  const geminiKey = (cfg.geminiApiKey || process.env.GEMINI_API_KEY || "").trim();
  const preferred = cfg.provider === "gemini" ? "gemini" : "nvidia";

  const systemPrompt = buildExaminerSystemPrompt(prompt, essay, track);

  try {
    if (preferred === "nvidia" && nvidiaKey) {
      const graded = await callNvidiaNim({
        apiKey: nvidiaKey,
        model: cfg.nvidiaModel || DEFAULT_NVIDIA_MODEL,
        systemPrompt,
      });
      return apiJson(req, { ok: true, ...graded });
    }

    if (preferred === "gemini" && geminiKey) {
      const graded = await callGeminiApi({
        apiKey: geminiKey,
        model: cfg.geminiModel || DEFAULT_GEMINI_MODEL,
        systemPrompt,
      });
      return apiJson(req, { ok: true, ...graded });
    }

    // Fallback if preferred provider has no key but the other one does
    if (nvidiaKey) {
      const graded = await callNvidiaNim({
        apiKey: nvidiaKey,
        model: cfg.nvidiaModel || DEFAULT_NVIDIA_MODEL,
        systemPrompt,
      });
      return apiJson(req, { ok: true, ...graded });
    }

    if (geminiKey) {
      const graded = await callGeminiApi({
        apiKey: geminiKey,
        model: cfg.geminiModel || DEFAULT_GEMINI_MODEL,
        systemPrompt,
      });
      return apiJson(req, { ok: true, ...graded });
    }

    return apiJson(
      req,
      {
        ok: false,
        code: "AI_KEY_NOT_CONFIGURED",
        error:
          "Quản trị viên chưa gắn khóa API chấm bài (NVIDIA / Gemini) trong Trang Quản trị (/admin). Bạn vẫn có thể bấm 'Copy câu lệnh chấm miễn phí' bên cạnh.",
      },
      503,
    );
  } catch (err) {
    return apiJson(
      req,
      {
        ok: false,
        error: err instanceof Error ? err.message : "Chấm bài AI thất bại.",
      },
      502,
    );
  }
}
