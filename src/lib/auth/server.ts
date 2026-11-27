import { NextRequest, NextResponse } from "next/server";
import { getCorsOrigin, getServerEnv } from "@/lib/env";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { UserEntitlementProfile } from "@/lib/entitlements";
import { FREE_QUOTA_LIMIT, PlanId } from "@/lib/plans";

export interface AuthenticatedContext {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  profile: UserEntitlementProfile;
}

export function corsHeadersFor(req: NextRequest): Record<string, string> {
  const origin = getCorsOrigin(req.headers.get("origin"));
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "authorization, content-type";
  }
  return headers;
}

export function apiJson(
  req: NextRequest,
  data: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: corsHeadersFor(req),
  });
}

export function handleOptions(req: NextRequest): NextResponse {
  return new NextResponse(null, { status: 204, headers: corsHeadersFor(req) });
}

export async function requireAuthenticatedUser(
  req: NextRequest,
): Promise<{ ok: true; ctx: AuthenticatedContext } | { ok: false; response: NextResponse }> {
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      response: apiJson(req, { ok: false, error: "FIREBASE_ADMIN_NOT_CONFIGURED" }, 503),
    };
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^bearer\s+(.+)$/i);
  const idToken = match ? match[1].trim() : "";
  if (!idToken) {
    return {
      ok: false,
      response: apiJson(req, { ok: false, error: "UNAUTHORIZED" }, 401),
    };
  }

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(idToken);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const isCertConfigError = /private key|PEM|credential|FIREBASE_ADMIN/i.test(msg);
    return {
      ok: false,
      response: apiJson(
        req,
        {
          ok: false,
          error: isCertConfigError ? "FIREBASE_ADMIN_CERT_ERROR" : "INVALID_OR_EXPIRED_TOKEN",
        },
        isCertConfigError ? 500 : 401,
      ),
    };
  }

  try {
    if (!decoded.uid || decoded.email_verified !== true || !decoded.email) {
      return {
        ok: false,
        response: apiJson(req, { ok: false, error: "GOOGLE_VERIFIED_EMAIL_REQUIRED" }, 403),
      };
    }

    const email = decoded.email.trim().toLowerCase();
    const env = getServerEnv();
    const isEnvAdmin = env.adminEmails.includes(email);
    const isTokenAdmin = decoded.admin === true;

    const db = getAdminDb();
    const userRef = db.collection("users").doc(decoded.uid);
    const snap = await userRef.get();
    const nowMs = Date.now();

    let profile: UserEntitlementProfile;
    if (!snap.exists) {
      const initialRole: "user" | "admin" = isEnvAdmin || isTokenAdmin ? "admin" : "user";
      const docPayload = {
        uid: decoded.uid,
        email,
        displayName: String(decoded.name || email.split("@")[0] || "Học viên"),
        photoURL: String(decoded.picture || ""),
        role: initialRole,
        freeQuotaLimit: FREE_QUOTA_LIMIT,
        freeDownloadsUsed: 0,
        subscription: {
          planId: "free" as PlanId,
          status: "active" as const,
          startedAtMs: null,
          expiresAtMs: null,
        },
        dailyDownloadTracker: null,
        createdAtMs: nowMs,
        lastLoginAtMs: nowMs,
      };
      await userRef.set(docPayload);
      profile = {
        uid: decoded.uid,
        role: initialRole,
        freeQuotaLimit: FREE_QUOTA_LIMIT,
        freeDownloadsUsed: 0,
        subscription: docPayload.subscription,
        dailyDownloadTracker: null,
      };
    } else {
      const data = snap.data() || {};
      const dbRole = data.role === "admin" ? "admin" : "user";
      const effectiveRole: "user" | "admin" =
        isEnvAdmin || isTokenAdmin || dbRole === "admin" ? "admin" : "user";

      if (effectiveRole !== dbRole) {
        await userRef.update({ role: effectiveRole, lastLoginAtMs: nowMs });
      }

      const sub = data.subscription || null;
      profile = {
        uid: decoded.uid,
        role: effectiveRole,
        freeQuotaLimit: Number(data.freeQuotaLimit ?? FREE_QUOTA_LIMIT),
        freeDownloadsUsed: Number(data.freeDownloadsUsed ?? 0),
        subscription: sub
          ? {
              planId: sub.planId || "free",
              status: sub.status === "expired" ? "expired" : "active",
              startedAtMs: sub.startedAtMs ?? null,
              expiresAtMs: sub.expiresAtMs ?? null,
            }
          : null,
        dailyDownloadTracker: data.dailyDownloadTracker || null,
      };
    }

    return {
      ok: true,
      ctx: {
        uid: decoded.uid,
        email,
        displayName: String(decoded.name || email.split("@")[0] || "Học viên"),
        photoURL: String(decoded.picture || ""),
        profile,
      },
    };
  } catch (err) {
    console.error("[auth] Firestore user bootstrap error:", err);
    return {
      ok: false,
      response: apiJson(req, { ok: false, error: "AUTH_PROFILE_SYNC_ERROR" }, 500),
    };
  }
}

export async function requireAdminUser(
  req: NextRequest,
): Promise<{ ok: true; ctx: AuthenticatedContext } | { ok: false; response: NextResponse }> {
  const authResult = await requireAuthenticatedUser(req);
  if (!authResult.ok) return authResult;
  if (authResult.ctx.profile.role !== "admin") {
    return {
      ok: false,
      response: apiJson(req, { ok: false, error: "ADMIN_REQUIRED" }, 403),
    };
  }
  return authResult;
}
