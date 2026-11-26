import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { apiJson, corsHeadersFor, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getR2Client, resolveR2ObjectKey } from "@/lib/r2/client";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/**
 * Streams up to the first ~384 KB (~25-30 seconds at 128kbps) of an MP3 audio file
 * for Free users who have not unlocked the exam yet, without leaking a full R2 Presigned URL.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const examId = String(id || "").trim();
  const db = getAdminDb();
  const examSnap = await db.collection("exams").doc(examId).get();
  if (!examSnap.exists || examSnap.data()?.isPublished !== true) {
    return apiJson(req, { ok: false, error: "EXAM_NOT_FOUND" }, 404);
  }

  const audioKey = String(examSnap.data()?.audioObjectKey || "").trim();
  if (!audioKey) return apiJson(req, { ok: false, error: "AUDIO_NOT_FOUND" }, 404);

  const resolved = await resolveR2ObjectKey(audioKey);
  if (!resolved) return apiJson(req, { ok: false, error: "R2_AUDIO_NOT_FOUND" }, 404);

  const { client, bucket } = getR2Client();
  const res = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: resolved,
      Range: "bytes=0-393215",
    }),
  );
  if (!res.Body) return apiJson(req, { ok: false, error: "EMPTY_AUDIO" }, 404);
  const bytes = await res.Body.transformToByteArray();

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      ...corsHeadersFor(req),
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=300",
    },
  });
}
