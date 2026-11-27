import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { parseR2Object } from "@/lib/r2/parser";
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

  let body: { items?: Array<{ name?: string; prefix?: string; size?: number; contentType?: string }> } = {};
  try {
    body = await req.json();
  } catch {
    return apiJson(req, { ok: false, error: "INVALID_JSON" }, 400);
  }

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_UPLOAD_FILES) : [];
  if (rawItems.length === 0) {
    return apiJson(req, { ok: true, results: [] });
  }

  const examIdByMatchKey = new Map<string, string>();
  const examMatchKeys = new Set<string>();
  const intermediate = rawItems.map((item) => {
    const name = cleanFileName(item.name);
    const prefix = cleanPrefix(item.prefix);
    const folder = prefix || autoFolder(name);
    const objectKey = name ? `${folder}/${name}` : "";
    const allowed = detectAllowedUpload(name, String(item.contentType || ""));
    const parsed = objectKey ? parseR2Object(objectKey) : null;
    if (parsed && parsed.kind === "exam") {
      examMatchKeys.add(parsed.matchKey);
      examIdByMatchKey.set(
        parsed.matchKey,
        crypto.createHash("sha256").update(objectKey).digest("hex").slice(0, 24),
      );
    }
    return { item, name, folder, objectKey, allowed, parsed };
  });

  const results = intermediate.map(({ item, name, folder, objectKey, allowed, parsed }) => {
    const warnings: string[] = [];
    if (!name) {
      warnings.push("Tên file trống");
    } else if (!allowed.ok) {
      warnings.push("Định dạng không hỗ trợ (chỉ nhận PDF, MP3, M4A, WAV, OGG)");
    } else if (typeof item.size === "number" && item.size > allowed.maxBytes) {
      warnings.push(`Quá dung lượng tối đa ${Math.round(allowed.maxBytes / 1024 / 1024)}MB`);
    }

    if (parsed) {
      if (parsed.kind === "answer" && !examMatchKeys.has(parsed.matchKey)) {
        warnings.push("Chưa thấy file Đề cùng tên trong danh sách upload (sẽ tự ghép nếu Đề đã có trên R2)");
      }
      if (parsed.kind === "audio" && !examMatchKeys.has(parsed.matchKey)) {
        warnings.push("Chưa thấy file Đề cùng tên trong danh sách upload (sẽ tự ghép nếu Đề đã có trên R2)");
      }
      if (parsed.level === "global_success" && !parsed.grade) {
        warnings.push("Thiếu số lớp (nên thêm 'Lop 6'..'Lop 12' vào tên file)");
      }
      if (parsed.kind === "exam" && !parsed.examCode && !parsed.isOfficial) {
        warnings.push("Nên thêm mã đề (VD: De HN 001, De GK1 001, hoặc De Chinh Thuc)");
      }
    }

    const targetExamId = parsed
      ? examIdByMatchKey.get(parsed.matchKey) ||
        (parsed.kind === "exam"
          ? crypto.createHash("sha256").update(objectKey).digest("hex").slice(0, 24)
          : null)
      : null;

    return {
      name,
      folder,
      objectKey,
      supported: allowed.ok,
      targetExamId,
      kind: parsed?.kind ?? "ignored",
      title: parsed?.title ?? name,
      level: parsed?.level ?? "entrance_10",
      category: parsed?.category ?? "exam",
      grade: parsed?.grade ?? null,
      examPeriod: parsed?.examPeriod ?? null,
      provinceName: parsed?.provinceName ?? null,
      sourceName: parsed?.sourceName ?? "Nguồn Tổng Hợp",
      examCode: parsed?.examCode ?? null,
      year: parsed?.year ?? null,
      isOfficial: parsed?.isOfficial ?? false,
      matchKey: parsed?.matchKey ?? "",
      warnings,
    };
  });

  return apiJson(req, { ok: true, results });
}
