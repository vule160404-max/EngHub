import { normalizeText } from "./parser";

export const MAX_UPLOAD_FILES = 50;
export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

export function cleanFileName(value: unknown): string {
  return String(value || "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();
}

export function cleanPrefix(value: unknown): string {
  return String(value || "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .map((part) => part.trim())
    .filter((p) => p && p !== "." && p !== "..")
    .join("/");
}

export function autoFolder(fileName: string): string {
  const n = normalizeText(fileName);
  if (/\bielts\b/.test(n)) return "ielts";
  if (/\b(vao 10|thi vao 10)\b/.test(n) || n.replace(/\s+/g, "").includes("vao10")) {
    return "vao 10";
  }
  if (/\b(thpt|qg|quoc gia|dai hoc|tot nghiep)\b/.test(n)) return "thpt";
  const gradeMatch = n.match(/\b(?:lop|tieng anh|ta|grade)\s*(6|7|8|9|10|11|12)\b/);
  const compactGrade = n.match(/\bta(6|7|8|9|10|11|12)\b/);
  const grade = gradeMatch?.[1] || compactGrade?.[1] || null;
  if (
    /\b(global success|globalsuccess|gs)\b/.test(n) ||
    grade ||
    /\b(gk1|gk2|ck1|ck2|giua ky|cuoi ky|giua ki|cuoi ki|hoc ky|hoc ki)\b/.test(n)
  ) {
    return grade ? `global success/lop ${grade}` : "global success";
  }
  return "vao 10";
}

export function detectAllowedUpload(
  name: string,
  contentType: string,
): { ok: true; mime: string; maxBytes: number } | { ok: false } {
  const lower = name.toLowerCase();
  const mime = contentType.toLowerCase().trim();
  if (lower.endsWith(".pdf") && (!mime || mime === "application/pdf" || mime === "application/octet-stream")) {
    return { ok: true, mime: "application/pdf", maxBytes: MAX_PDF_BYTES };
  }
  if (lower.endsWith(".mp3")) {
    return { ok: true, mime: "audio/mpeg", maxBytes: MAX_AUDIO_BYTES };
  }
  if (lower.endsWith(".m4a")) {
    return { ok: true, mime: "audio/mp4", maxBytes: MAX_AUDIO_BYTES };
  }
  if (lower.endsWith(".wav")) {
    return { ok: true, mime: "audio/wav", maxBytes: MAX_AUDIO_BYTES };
  }
  if (lower.endsWith(".ogg")) {
    return { ok: true, mime: "audio/ogg", maxBytes: MAX_AUDIO_BYTES };
  }
  return { ok: false };
}
