import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { createR2SignedPutUrl } from "@/lib/r2/client";
import {
  autoFolder,
  cleanFileName,
  cleanPrefix,
  detectAllowedUpload,
  MAX_UPLOAD_FILES,
} from "@/lib/r2/upload-helpers";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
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
  const files = Array.isArray(body.files) ? body.files.slice(0, MAX_UPLOAD_FILES) : [];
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
