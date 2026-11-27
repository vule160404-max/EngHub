import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { putR2ObjectBytes } from "@/lib/r2/client";
import { parseR2Object } from "@/lib/r2/parser";
import {
  autoFolder,
  cleanFileName,
  cleanPrefix,
  detectAllowedUpload,
} from "@/lib/r2/upload-helpers";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_MULTIPART_FORM" }, 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiJson(req, { ok: false, error: "MISSING_FILE" }, 400);
  }

  const customName = formData.get("fileName");
  const rawName = typeof customName === "string" && customName.trim() ? customName : file.name;
  const name = cleanFileName(rawName);
  if (!name || name === "." || name === "..") {
    return apiJson(req, { ok: false, error: "INVALID_FILE_NAME" }, 400);
  }

  const allowed = detectAllowedUpload(name, file.type || "");
  if (!allowed.ok) {
    return apiJson(
      req,
      { ok: false, error: `Định dạng file không hỗ trợ: ${name} (chỉ nhận PDF, MP3, M4A, WAV, OGG)` },
      400,
    );
  }

  if (file.size <= 0 || file.size > allowed.maxBytes) {
    return apiJson(
      req,
      {
        ok: false,
        error: `Dung lượng file không hợp lệ: ${name} (tối đa ${Math.round(allowed.maxBytes / 1024 / 1024)}MB)`,
      },
      400,
    );
  }

  const prefix = cleanPrefix(formData.get("prefix"));
  const folder = prefix || autoFolder(name);
  const objectKey = `${folder}/${name}`;

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await putR2ObjectBytes(objectKey, bytes, allowed.mime);
    const parsed = parseR2Object(objectKey);
    const examId =
      parsed.kind === "exam"
        ? crypto.createHash("sha256").update(objectKey).digest("hex").slice(0, 24)
        : null;

    return apiJson(req, {
      ok: true,
      objectKey,
      folder,
      fileName: name,
      size: file.size,
      contentType: allowed.mime,
      examId,
      parsed: {
        kind: parsed.kind,
        title: parsed.title,
        level: parsed.level,
        grade: parsed.grade,
        examPeriod: parsed.examPeriod,
        provinceName: parsed.provinceName,
        sourceName: parsed.sourceName,
        examCode: parsed.examCode,
        year: parsed.year,
      },
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "R2_UPLOAD_FAILED";
    const friendly =
      /AccessDenied|Access Denied/i.test(rawMsg)
        ? "Token R2 hiện tại chỉ có quyền Đọc (Read-Only). Hãy cấp Token R2 quyền 'Object Read & Write' trong Cloudflare R2 rồi cập nhật lại R2_ACCESS_KEY_ID và R2_SECRET_ACCESS_KEY."
        : rawMsg;
    return apiJson(req, { ok: false, error: friendly }, 500);
  }
}
