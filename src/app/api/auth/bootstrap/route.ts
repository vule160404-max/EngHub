import { NextRequest } from "next/server";
import { apiJson, handleOptions, requireAuthenticatedUser } from "@/lib/auth/server";
import { getEffectivePermissions } from "@/lib/entitlements";
import { getAdminDb } from "@/lib/firebase/admin";

export async function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

async function handleBootstrap(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const db = getAdminDb();
  const userRef = db.collection("users").doc(ctx.uid);
  const [unlockedSnap, savedSnap] = await Promise.all([
    userRef.collection("unlocked_exams").limit(500).get(),
    userRef.collection("saved_exams").limit(500).get(),
  ]);

  const unlockedExamIds = unlockedSnap.docs.map((d) => d.id);
  const savedExamIds = savedSnap.docs.map((d) => d.id);
  const entitlements = getEffectivePermissions(ctx.profile);

  return apiJson(req, {
    ok: true,
    user: {
      uid: ctx.uid,
      email: ctx.email,
      displayName: ctx.displayName,
      photoURL: ctx.photoURL,
      role: ctx.profile.role,
    },
    entitlements,
    unlockedExamIds,
    savedExamIds,
  });
}

export async function GET(req: NextRequest) {
  return handleBootstrap(req);
}

export async function POST(req: NextRequest) {
  return handleBootstrap(req);
}
