import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAdminUser } from "@/lib/auth/server";
import { runR2Sync } from "@/lib/r2/sync";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) return auth.response;

  let body: { prefix?: string; dryRun?: boolean; pruneMissing?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    const result = await runR2Sync({
      prefix: body.prefix || "",
      dryRun: body.dryRun === true,
      pruneMissing: body.pruneMissing !== false,
      actorUid: auth.ctx.uid,
    });
    return apiJson(req, { ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "R2_SYNC_FAILED";
    return apiJson(req, { ok: false, error: message }, 500);
  }
}
