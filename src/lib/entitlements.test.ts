import { describe, expect, it } from "vitest";
import {
  computeSubscriptionActivation,
  evaluateExamAccess,
  getEffectivePermissions,
  UserEntitlementProfile,
} from "./entitlements";

function baseProfile(overrides: Partial<UserEntitlementProfile> = {}): UserEntitlementProfile {
  return {
    uid: "user-1",
    role: "user",
    freeQuotaLimit: 10,
    freeDownloadsUsed: 0,
    subscription: null,
    dailyDownloadTracker: null,
    ...overrides,
  };
}

describe("Free 10-document quota & tier entitlements", () => {
  it("enforces 10 free document quota for regular users while granting full access to admins", () => {
    const regularExhausted = baseProfile({ freeDownloadsUsed: 10 });
    const regularPerms = getEffectivePermissions(regularExhausted);
    expect(regularPerms.isPaidActive).toBe(false);
    expect(regularPerms.freeDownloadsRemaining).toBe(0);

    const adminProfile = baseProfile({ role: "admin", freeDownloadsUsed: 10 });
    const adminPerms = getEffectivePermissions(adminProfile);
    expect(adminPerms.isPaidActive).toBe(true);
    expect(adminPerms.capabilities.downloadAnswerPdf).toBe(true);
    expect(adminPerms.capabilities.downloadAudioMp3).toBe(true);
    expect(adminPerms.capabilities.splitView).toBe(true);
    expect(adminPerms.capabilities.darkReader).toBe(true);

    const decision = evaluateExamAccess({
      profile: adminProfile,
      isUnlockedByUser: false,
      examAccessGroup: "early_access",
      kind: "answer",
      disposition: "attachment",
    });
    expect(decision.reasonIfBlocked).toBeNull();
    expect(decision.canDownloadAnswerPdf).toBe(true);
    expect(decision.canDownloadAudioMp3).toBe(true);
  });

  it("allows re-downloading an already unlocked exam even when 10 free credits are exhausted", () => {
    const profile = baseProfile({ freeDownloadsUsed: 10 });

    const newExam = evaluateExamAccess({
      profile,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "exam",
      disposition: "attachment",
      ignoreOpenAccess: true,
    });
    expect(newExam.canDownloadExam).toBe(false);
    expect(newExam.reasonIfBlocked).toBe("FREE_QUOTA_EXHAUSTED");

    const unlockedExam = evaluateExamAccess({
      profile,
      isUnlockedByUser: true,
      examAccessGroup: "standard",
      kind: "exam",
      disposition: "attachment",
      ignoreOpenAccess: true,
    });
    expect(unlockedExam.canDownloadExam).toBe(true);
    expect(unlockedExam.canViewFullExam).toBe(true);
    expect(unlockedExam.canViewAnswerInline).toBe(true);
  });

  it("enforces strictly distinct answer & audio download rules between Starter (49k) and Focus (79k)", () => {
    const now = 1_700_000_000_000;
    const starter = baseProfile({
      subscription: {
        planId: "starter_1m",
        status: "active",
        startedAtMs: now - 1000,
        expiresAtMs: now + 86_400_000,
      },
    });
    const focus = baseProfile({
      subscription: {
        planId: "focus_3m",
        status: "active",
        startedAtMs: now - 1000,
        expiresAtMs: now + 86_400_000,
      },
    });

    const starterInlineAnswer = evaluateExamAccess({
      profile: starter,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "answer",
      disposition: "inline",
      nowMs: now,
      ignoreOpenAccess: true,
    });
    expect(starterInlineAnswer.reasonIfBlocked).toBeNull();

    const starterDownloadAnswer = evaluateExamAccess({
      profile: starter,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "answer",
      disposition: "attachment",
      nowMs: now,
      ignoreOpenAccess: true,
    });
    expect(starterDownloadAnswer.reasonIfBlocked).toBe("ANSWER_DOWNLOAD_REQUIRES_FOCUS");

    const starterDownloadAudio = evaluateExamAccess({
      profile: starter,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "audio",
      disposition: "attachment",
      nowMs: now,
      ignoreOpenAccess: true,
    });
    expect(starterDownloadAudio.reasonIfBlocked).toBe("AUDIO_DOWNLOAD_REQUIRES_FOCUS");

    const focusDownloadAnswer = evaluateExamAccess({
      profile: focus,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "answer",
      disposition: "attachment",
      nowMs: now,
      ignoreOpenAccess: true,
    });
    expect(focusDownloadAnswer.reasonIfBlocked).toBeNull();

    const focusDownloadAudio = evaluateExamAccess({
      profile: focus,
      isUnlockedByUser: false,
      examAccessGroup: "standard",
      kind: "audio",
      disposition: "attachment",
      nowMs: now,
      ignoreOpenAccess: true,
    });
    expect(focusDownloadAudio.reasonIfBlocked).toBeNull();
  });

  it("falls back to free tier automatically when subscription is expired", () => {
    const now = 1_700_000_000_000;
    const expired = baseProfile({
      freeDownloadsUsed: 3,
      subscription: {
        planId: "pro_6m",
        status: "active",
        startedAtMs: now - 100_000,
        expiresAtMs: now - 1,
      },
    });
    const perms = getEffectivePermissions(expired, now, { ignoreOpenAccess: true });
    expect(perms.effectivePlanId).toBe("free");
    expect(perms.isPaidActive).toBe(false);
    expect(perms.freeDownloadsRemaining).toBe(7);
  });

  it("stacks remaining days when renewing or upgrading and blocks active downgrades", () => {
    const now = 1_700_000_000_000;
    const remainingMs = 15 * 86_400_000;
    const current = {
      planId: "focus_3m" as const,
      status: "active" as const,
      startedAtMs: now - 75 * 86_400_000,
      expiresAtMs: now + remainingMs,
    };

    const downgrade = computeSubscriptionActivation({
      currentSubscription: current,
      newPlanId: "starter_1m",
      nowMs: now,
    });
    expect(downgrade.ok).toBe(false);

    const upgrade = computeSubscriptionActivation({
      currentSubscription: current,
      newPlanId: "pro_6m",
      nowMs: now,
    });
    expect(upgrade.ok).toBe(true);
    if (upgrade.ok) {
      expect(upgrade.nextSubscription.planId).toBe("pro_6m");
      expect(upgrade.nextSubscription.expiresAtMs).toBe(now + remainingMs + 180 * 86_400_000);
    }
  });

  it("activates exact plan-specific capabilities for starter_1m, focus_3m, pro_6m, and master_1y", () => {
    const now = 1_700_000_000_000;
    const makePaid = (planId: "starter_1m" | "focus_3m" | "pro_6m" | "master_1y") =>
      getEffectivePermissions(
        baseProfile({
          subscription: {
            planId,
            status: "active",
            startedAtMs: now - 1000,
            expiresAtMs: now + 30 * 86_400_000,
          },
        }),
        now,
      );

    const starter = makePaid("starter_1m");
    expect(starter.capabilities.fullPreview).toBe(true);
    expect(starter.capabilities.viewAnswerInline).toBe(true);
    expect(starter.capabilities.streamAudioFull).toBe(true);
    expect(starter.capabilities.downloadAnswerPdf).toBe(false);
    expect(starter.capabilities.downloadAudioMp3).toBe(false);
    expect(starter.capabilities.darkReader).toBe(false);
    expect(starter.capabilities.splitView).toBe(false);
    expect(starter.capabilities.zipBundleLimit).toBe(0);

    const focus = makePaid("focus_3m");
    expect(focus.capabilities.downloadAnswerPdf).toBe(true);
    expect(focus.capabilities.downloadAudioMp3).toBe(true);
    expect(focus.capabilities.darkReader).toBe(true);
    expect(focus.capabilities.maxFolders).toBe(10);
    expect(focus.capabilities.splitView).toBe(false);
    expect(focus.capabilities.zipBundleLimit).toBe(0);

    const pro = makePaid("pro_6m");
    expect(pro.capabilities.splitView).toBe(true);
    expect(pro.capabilities.personalNotes).toBe(true);
    expect(pro.capabilities.zipBundleLimit).toBe(10);
    expect(pro.capabilities.progressTracking).toBe(false);
    expect(pro.capabilities.priorityExamRequest).toBe(false);

    const master = makePaid("master_1y");
    expect(master.capabilities.zipBundleLimit).toBe(30);
    expect(master.capabilities.progressTracking).toBe(true);
    expect(master.capabilities.priorityExamRequest).toBe(true);
  });
});
