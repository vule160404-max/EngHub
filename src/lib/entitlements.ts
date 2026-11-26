import {
  FREE_OPEN_ACCESS_MODE,
  FREE_QUOTA_LIMIT,
  PlanCapabilities,
  PlanId,
  SUBSCRIPTION_PLANS,
} from "./plans";

export interface UserSubscriptionState {
  planId: PlanId;
  status: "active" | "expired";
  startedAtMs: number | null;
  expiresAtMs: number | null;
}

export interface UserEntitlementProfile {
  uid: string;
  role: "user" | "admin";
  freeQuotaLimit: number;
  freeDownloadsUsed: number;
  subscription: UserSubscriptionState | null;
  dailyDownloadTracker?: {
    date: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
    count: number;
  } | null;
}

export interface EffectivePermissions {
  effectivePlanId: PlanId;
  isPaidActive: boolean;
  expiresAtMs: number | null;
  freeDownloadsRemaining: number;
  dailyDownloadLimit: number | null;
  dailyDownloadsRemaining: number | null;
  capabilities: PlanCapabilities;
}

export function getVietnamDateKey(nowMs = Date.now()): string {
  const vnTime = new Date(nowMs + 7 * 3600 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

export function resolveEffectivePlan(
  profile: UserEntitlementProfile,
  nowMs = Date.now(),
): { planId: PlanId; isPaidActive: boolean; expiresAtMs: number | null } {
  const sub = profile.subscription;
  if (
    sub &&
    sub.planId !== "free" &&
    sub.planId in SUBSCRIPTION_PLANS &&
    sub.status === "active" &&
    (sub.expiresAtMs === null || sub.expiresAtMs > nowMs)
  ) {
    return { planId: sub.planId, isPaidActive: true, expiresAtMs: sub.expiresAtMs };
  }
  return { planId: "free", isPaidActive: false, expiresAtMs: null };
}

export function getEffectivePermissions(
  profile: UserEntitlementProfile,
  nowMs = Date.now(),
  options?: { ignoreOpenAccess?: boolean },
): EffectivePermissions {
  const isOpenAccess = FREE_OPEN_ACCESS_MODE && !options?.ignoreOpenAccess;
  const isAdmin = profile.role === "admin";
  const resolved = resolveEffectivePlan(profile, nowMs);
  const effectivePlanId: PlanId = isAdmin || isOpenAccess ? "master_1y" : resolved.planId;
  const plan = SUBSCRIPTION_PLANS[effectivePlanId];

  const freeLimit = Math.max(0, profile.freeQuotaLimit ?? FREE_QUOTA_LIMIT);
  const freeUsed = Math.max(0, profile.freeDownloadsUsed ?? 0);
  const freeDownloadsRemaining = Math.max(0, freeLimit - freeUsed);

  const today = getVietnamDateKey(nowMs);
  const usedToday =
    profile.dailyDownloadTracker?.date === today
      ? Math.max(0, profile.dailyDownloadTracker.count)
      : 0;
  const dailyDownloadLimit = isAdmin || isOpenAccess ? null : plan.dailyDownloadLimit;
  const dailyDownloadsRemaining =
    dailyDownloadLimit === null ? null : Math.max(0, dailyDownloadLimit - usedToday);

  return {
    effectivePlanId,
    isPaidActive: isAdmin || isOpenAccess || resolved.isPaidActive,
    expiresAtMs: isAdmin || isOpenAccess ? null : resolved.expiresAtMs,
    freeDownloadsRemaining,
    dailyDownloadLimit,
    dailyDownloadsRemaining,
    capabilities: plan.capabilities,
  };
}

export interface ExamAccessDecision {
  canViewFullExam: boolean;
  canDownloadExam: boolean;
  canViewAnswerInline: boolean;
  canDownloadAnswerPdf: boolean;
  canStreamAudioFull: boolean;
  canDownloadAudioMp3: boolean;
  reasonIfBlocked:
    | null
    | "FREE_QUOTA_EXHAUSTED"
    | "DAILY_LIMIT_REACHED"
    | "EARLY_ACCESS_PRO_REQUIRED"
    | "ANSWER_REQUIRES_STARTER"
    | "ANSWER_DOWNLOAD_REQUIRES_FOCUS"
    | "AUDIO_DOWNLOAD_REQUIRES_FOCUS";
}

export function evaluateExamAccess(params: {
  profile: UserEntitlementProfile;
  isUnlockedByUser: boolean;
  examAccessGroup: "standard" | "early_access";
  kind: "exam" | "answer" | "audio";
  disposition: "inline" | "attachment";
  nowMs?: number;
  ignoreOpenAccess?: boolean;
}): ExamAccessDecision {
  if (FREE_OPEN_ACCESS_MODE && !params.ignoreOpenAccess) {
    return {
      canViewFullExam: true,
      canDownloadExam: true,
      canViewAnswerInline: true,
      canDownloadAnswerPdf: true,
      canStreamAudioFull: true,
      canDownloadAudioMp3: true,
      reasonIfBlocked: null,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const perms = getEffectivePermissions(params.profile, nowMs, {
    ignoreOpenAccess: params.ignoreOpenAccess,
  });
  const isAdmin = params.profile.role === "admin";

  const earlyBlocked =
    !isAdmin &&
    params.examAccessGroup === "early_access" &&
    !perms.capabilities.earlyAccess &&
    !params.isUnlockedByUser;

  const canViewFullExam =
    isAdmin || perms.isPaidActive || params.isUnlockedByUser;

  const hasFreeCredit = perms.freeDownloadsRemaining > 0;
  const hasDailyCredit =
    perms.dailyDownloadsRemaining === null || perms.dailyDownloadsRemaining > 0;

  const canDownloadExam =
    !earlyBlocked &&
    (isAdmin ||
      (perms.isPaidActive ? hasDailyCredit : params.isUnlockedByUser || hasFreeCredit));

  const canViewAnswerInline =
    isAdmin || perms.capabilities.viewAnswerInline || params.isUnlockedByUser;
  const canDownloadAnswerPdf = isAdmin || perms.capabilities.downloadAnswerPdf;
  const canStreamAudioFull =
    isAdmin || perms.capabilities.streamAudioFull || params.isUnlockedByUser;
  const canDownloadAudioMp3 = isAdmin || perms.capabilities.downloadAudioMp3;

  let reasonIfBlocked: ExamAccessDecision["reasonIfBlocked"] = null;

  if (earlyBlocked) {
    reasonIfBlocked = "EARLY_ACCESS_PRO_REQUIRED";
  } else if (params.kind === "exam") {
    if (!canDownloadExam) {
      reasonIfBlocked = perms.isPaidActive ? "DAILY_LIMIT_REACHED" : "FREE_QUOTA_EXHAUSTED";
    }
  } else if (params.kind === "answer") {
    if (params.disposition === "attachment" && !canDownloadAnswerPdf) {
      reasonIfBlocked = "ANSWER_DOWNLOAD_REQUIRES_FOCUS";
    } else if (params.disposition === "inline" && !canViewAnswerInline) {
      reasonIfBlocked = "ANSWER_REQUIRES_STARTER";
    } else if (!canDownloadExam) {
      reasonIfBlocked = perms.isPaidActive ? "DAILY_LIMIT_REACHED" : "FREE_QUOTA_EXHAUSTED";
    }
  } else if (params.kind === "audio") {
    if (params.disposition === "attachment" && !canDownloadAudioMp3) {
      reasonIfBlocked = "AUDIO_DOWNLOAD_REQUIRES_FOCUS";
    } else if (!canDownloadExam && !canStreamAudioFull) {
      reasonIfBlocked = perms.isPaidActive ? "DAILY_LIMIT_REACHED" : "FREE_QUOTA_EXHAUSTED";
    }
  }

  return {
    canViewFullExam,
    canDownloadExam,
    canViewAnswerInline,
    canDownloadAnswerPdf,
    canStreamAudioFull,
    canDownloadAudioMp3,
    reasonIfBlocked,
  };
}

export function computeSubscriptionActivation(params: {
  currentSubscription: UserSubscriptionState | null;
  newPlanId: Exclude<PlanId, "free">;
  nowMs?: number;
}): {
  ok: true;
  nextSubscription: UserSubscriptionState;
} | {
  ok: false;
  reason: "CANNOT_DOWNGRADE_ACTIVE_PLAN";
} {
  const nowMs = params.nowMs ?? Date.now();
  const nextPlan = SUBSCRIPTION_PLANS[params.newPlanId];
  const cur = params.currentSubscription;

  const curIsActivePaid =
    cur &&
    cur.planId !== "free" &&
    cur.status === "active" &&
    cur.expiresAtMs !== null &&
    cur.expiresAtMs > nowMs;

  if (curIsActivePaid) {
    const curRank = SUBSCRIPTION_PLANS[cur.planId]?.rank ?? 0;
    if (nextPlan.rank < curRank) {
      return { ok: false, reason: "CANNOT_DOWNGRADE_ACTIVE_PLAN" };
    }
    const baseMs = Math.max(cur.expiresAtMs!, nowMs);
    return {
      ok: true,
      nextSubscription: {
        planId: params.newPlanId,
        status: "active",
        startedAtMs: cur.startedAtMs ?? nowMs,
        expiresAtMs: baseMs + nextPlan.durationDays * 86_400_000,
      },
    };
  }

  return {
    ok: true,
    nextSubscription: {
      planId: params.newPlanId,
      status: "active",
      startedAtMs: nowMs,
      expiresAtMs: nowMs + nextPlan.durationDays * 86_400_000,
    },
  };
}
