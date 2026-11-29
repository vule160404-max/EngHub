import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const docRef = db
    .collection("users")
    .doc(auth.ctx.uid)
    .collection("meta")
    .doc("ielts_progress");

  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ ok: true, progress: null });
  }

  const data = snap.data() || {};
  return NextResponse.json({
    ok: true,
    progress: data.progress || null,
    updatedAtMs: data.updatedAtMs || null,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const progress = body?.progress;
    if (!progress || typeof progress !== "object") {
      return NextResponse.json({ error: "INVALID_PROGRESS_PAYLOAD" }, { status: 400 });
    }

    const db = getAdminDb();
    const docRef = db
      .collection("users")
      .doc(auth.ctx.uid)
      .collection("meta")
      .doc("ielts_progress");

    const nowMs = Date.now();
    await docRef.set(
      {
        progress,
        updatedAtMs: nowMs,
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, updatedAtMs: nowMs });
  } catch {
    return NextResponse.json({ error: "FAILED_TO_SAVE_IELTS_PROGRESS" }, { status: 500 });
  }
}
