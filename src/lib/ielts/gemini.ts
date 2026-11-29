import { summarizeChartSpecForPrompt } from "./charts";
import type { IeltsTrack, IeltsWritingPrompt, WritingGradeResult } from "./types";

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function buildWritingCopyPrompt(
  prompt: IeltsWritingPrompt,
  essay: string,
  track: IeltsTrack,
): string {
  const chartSummary = summarizeChartSpecForPrompt(prompt.chartSpecJson);
  const targetLabel = track === "8.0" ? "Band 8.0" : "Band 6.5–7.0";
  return [
    `Bạn là giám khảo IELTS Writing chính thức. Hãy chấm bài viết dưới đây cho mục tiêu ${targetLabel}.`,
    "",
    `[LOẠI BÀI]: ${prompt.mode.toUpperCase()} · ${prompt.title}`,
    `[ĐỀ BÀI]: ${prompt.prompt}`,
    chartSummary ? `[DỮ LIỆU BIỂU ĐỒ TASK 1]:\n${chartSummary}` : "",
    prompt.targetVocab?.length
      ? `[TỪ VỰNG GỢI Ý]: ${prompt.targetVocab.join(", ")}`
      : "",
    "",
    `[BÀI VIẾT CỦA HỌC VIÊN (${countWords(essay)} từ)]:`,
    essay.trim() || "(Chưa viết nội dung)",
    "",
    "Hãy trả lời ngắn gọn, thực chiến bằng tiếng Việt gồm:",
    "1. Chấm 4 tiêu chí (TA/TR, CC, LR, GRA) và Overall Band.",
    "2. Liệt kê tối đa 6 lỗi sai cụ thể (Sai → Sửa → Giải thích ngắn).",
    `3. Viết lại 1 đoạn nâng cấp đạt chuẩn ${targetLabel} tự nhiên.`,
  ]
    .filter(Boolean)
    .join("\n");
}

function parseJsonLoose(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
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

export async function gradeWritingWithGemini(params: {
  apiKey: string;
  prompt: IeltsWritingPrompt;
  essay: string;
  track: IeltsTrack;
}): Promise<{ result: WritingGradeResult; model: string }> {
  const { apiKey, prompt, essay, track } = params;
  const chartSummary = summarizeChartSpecForPrompt(prompt.chartSpecJson);
  const targetLabel = track === "8.0" ? "Band 8.0" : "Band 7.0";

  const systemPrompt = [
    "You are a strict IELTS Writing examiner.",
    "Return ONLY valid JSON with this exact shape:",
    '{ "ta": 6.5, "cc": 6.5, "lr": 6.5, "gra": 6.0, "overall": 6.5, "corrections": [{"wrong":"...","right":"...","category":"Grammar/Vocab/Coherence/Task","reason":"Short Vietnamese explanation"}], "rewrite": "Improved natural model rewrite...", "summaryVi": "Concise Vietnamese action plan (2-3 sentences)" }',
    `Target rewrite level: ${targetLabel}. Keep corrections <= 6 highest-impact errors.`,
    "",
    `Task Type: ${prompt.mode}`,
    `Prompt: ${prompt.prompt}`,
    chartSummary ? `Task 1 Chart Data:\n${chartSummary}` : "",
    `Student Essay (${countWords(essay)} words):\n${essay.trim()}`,
  ]
    .filter(Boolean)
    .join("\n");

  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastError = "Không thể kết nối Gemini API.";

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey.trim(),
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: systemPrompt }] }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg =
        (errBody as { error?: { message?: string } })?.error?.message ||
        `HTTP ${res.status}`;
      lastError = msg;
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new Error(`Gemini API Key không hợp lệ hoặc bị từ chối: ${msg}`);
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
      model,
      result: {
        ta,
        cc,
        lr,
        gra,
        overall,
        corrections,
        rewrite: String(parsed.rewrite || parsed.band65_rewrite || ""),
        summaryVi: String(parsed.summaryVi || parsed.summary_vi || ""),
      },
    };
  }

  throw new Error(lastError);
}
