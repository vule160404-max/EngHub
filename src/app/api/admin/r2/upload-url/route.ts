import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { createR2SignedPutUrl } from "@/lib/r2/client";
import { normalizeText } from "@/lib/r2/parser";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

const MAX_FILES = 50;
const MAX_PDF_BYTES = 50 * 1024 * 1024;
const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

function cleanFileName(value: unknown): string {
  return String(value || "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();
}

function cleanPrefix(value: unknown): string {
  return String(value || "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .map((part) => part.trim())
    .filter((p) => p && p !== "." && p !== "..")
    .join("/");
}

function autoFolder(fileName: string): string {
  const n = normalizeText(fileName);
  if (/\bielts\b/.test(n)) return "ielts";
  if (/\b(thpt|qg|quoc gia|dai hoc)\b/.test(n)) return "thpt";
  const gradeMatch = n.match(/\b(?:lop|tieng anh|ta)\s*(6|7|8|9|10|11|12)\b/);
  if (/\b(global success|globalsuccess|gs)\b/.test(n) || (gradeMatch && !/\bvao\s*10\b/.test(n))) {
    return gradeMatch ? `global success/lop ${gradeMatch[1]}` : "global success";
  }
  return "vao 10";
}

function detectAllowedUpload(name: string, contentType: string): {
  ok: true;
  mime: string;
  maxBytes: number;
} | { ok: false } {
  const lower = name.toLowerCase();
  const mime = contentType.toLowerCase().trim();
  if (lower.endsWith(".pdf") && (!mime || mime === "application/pdf")) {
    return { ok: true, mime: "application/pdf", maxBytes: MAX_PDF_BYTES };
  }
  if (
    (lower.endsWith(".mp3") || lower.endsWith(".m4a")) &&
    (!mime || mime === "audio/mpeg" || mime === "audio/mp3" || mime === "audio/mp4" || mime === "audio/x-m4a")
  ) {
    return {
      ok: true,
      mime: lower.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg",
      maxBytes: MAX_AUDIO_BYTES,
    };
  }
  return { ok: false };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let body: { prefix?: string; files?: Array<{ name?: string; size?: number; contentType?: string }> } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const prefix = cleanPrefix(body.prefix);
  const files = Array.isArray(body.files) ? body.files.slice(0, MAX_FILES) : [];
  if (files.length === 0) return apiJson(req, { ok: false, error: "NO_FILES" }, 400);

  const uploads = [];
  const seen = new Set<string>();

  for (const item of files) {
    const name = cleanFileName(item.name);
    const size = Number(item.size || 0);
    if (!name || name === "." || name === "..") {
      return apiJson(req, { ok: false, error: "INVALID_FILE_NAME" }, 400);
    }
    const allowed = detectAllowedUpload(name, String(item.contentType || ""));
    if (!allowed.ok) {
      return apiJson(req, { ok: false, error: `UNSUPPORTED_FILE_TYPE: ${name}` }, 400);
    }
    if (!Number.isFinite(size) || size <= 0 || size > allowed.maxBytes) {
      return apiJson(req, { ok: false, error: `FILE_TOO_LARGE: ${name}` }, 400);
    }
    const folder = prefix || autoFolder(name);
    const objectKey = `${folder}/${name}`;
    if (seen.has(objectKey)) {
      return apiJson(req, { ok: false, error: `DUPLICATE_FILE: ${name}` }, 400);
    }
    seen.add(objectKey);

    const uploadUrl = await createR2SignedPutUrl({
      objectKey,
      contentType: allowed.mime,
      expiresInSeconds: 900,
    });
    uploads.push({
      name,
      objectKey,
      contentType: allowed.mime,
      uploadUrl,
      expiresIn: 900,
    });
  }

  return apiJson(req, { ok: true, uploads });
}
