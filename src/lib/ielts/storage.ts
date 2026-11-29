import { applySm2, getTodayIsoDate, type Sm2Quality } from "./srs";
import type {
  IeltsActivityLogEntry,
  IeltsProgressState,
  IeltsTrack,
  WritingGradeResult,
} from "./types";

const GEMINI_KEY_STORAGE = "enghub_ielts_gemini_key_v1";
const MAX_ACTIVITY_LOG = 100;

function appendActivityLog(
  existing: IeltsActivityLogEntry[] | undefined,
  entry: Omit<IeltsActivityLogEntry, "id" | "timestampMs">,
): IeltsActivityLogEntry[] {
  const nowMs = Date.now();
  const nextEntry: IeltsActivityLogEntry = {
    ...entry,
    id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    timestampMs: nowMs,
  };
  return [nextEntry, ...(Array.isArray(existing) ? existing : [])].slice(0, MAX_ACTIVITY_LOG);
}

function progressStorageKey(uid: string): string {
  return `enghub_ielts_progress_v1_${uid || "guest"}`;
}

export function createDefaultProgress(track: IeltsTrack = "6.5"): IeltsProgressState {
  return {
    track,
    ttsAccent: "en-GB",
    activeTab: "writing",
    sm2: {},
    hiddenVocabIds: [],
    errorMastery: {},
    drillResults: {},
    dictationBestPct: {},
    dictationAttempts: {},
    writingHistory: {},
    daily: {
      date: getTodayIsoDate(),
      vocabReviewed: 0,
      drillsDone: 0,
      dictationsDone: 0,
      writingDone: 0,
    },
    activityLog: [],
  };
}

function normalizeDaily(state: IeltsProgressState): IeltsProgressState {
  const today = getTodayIsoDate();
  if (state.daily?.date === today) return state;
  return {
    ...state,
    daily: {
      date: today,
      vocabReviewed: 0,
      drillsDone: 0,
      dictationsDone: 0,
      writingDone: 0,
    },
  };
}

function parseProgressRaw(raw: string | null): IeltsProgressState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<IeltsProgressState>;
    const merged: IeltsProgressState = {
      ...createDefaultProgress(parsed.track === "8.0" ? "8.0" : "6.5"),
      ...parsed,
      ttsAccent: parsed.ttsAccent === "en-US" ? "en-US" : "en-GB",
      sm2: parsed.sm2 || {},
      hiddenVocabIds: Array.isArray(parsed.hiddenVocabIds) ? parsed.hiddenVocabIds : [],
      errorMastery: parsed.errorMastery || {},
      drillResults: parsed.drillResults || {},
      dictationBestPct: parsed.dictationBestPct || {},
      dictationAttempts: parsed.dictationAttempts || {},
      writingHistory: parsed.writingHistory || {},
      activityLog: Array.isArray(parsed.activityLog)
        ? parsed.activityLog.slice(0, MAX_ACTIVITY_LOG)
        : [],
    };
    return normalizeDaily(merged);
  } catch {
    return null;
  }
}

export function loadIeltsProgress(uid: string): IeltsProgressState {
  if (typeof window === "undefined") return createDefaultProgress();
  try {
    const userState = parseProgressRaw(localStorage.getItem(progressStorageKey(uid)));
    if (uid && uid !== "guest") {
      // Also merge any actions recorded while auth was still hydrating under "guest"
      const guestState = parseProgressRaw(localStorage.getItem(progressStorageKey("guest")));
      if (userState && guestState) {
        return mergeIeltsProgress(userState, guestState);
      }
      if (userState) return userState;
      if (guestState) return guestState;
      return createDefaultProgress();
    }
    return userState || createDefaultProgress();
  } catch {
    return createDefaultProgress();
  }
}

export function saveIeltsProgress(uid: string, state: IeltsProgressState): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(progressStorageKey(uid), serialized);
    if (uid && uid !== "guest") {
      // Keep guest mirror in sync so initial F5 before Firebase Auth finishes hydrating never flashes blank state
      localStorage.setItem(progressStorageKey("guest"), serialized);
    }
  } catch {
    // ignore quota errors
  }
}

export function mergeIeltsProgress(
  local: IeltsProgressState,
  remote: Partial<IeltsProgressState> | null | undefined,
): IeltsProgressState {
  if (!remote || typeof remote !== "object") return normalizeDaily(local);

  const mergedSm2 = { ...local.sm2 };
  if (remote.sm2 && typeof remote.sm2 === "object") {
    for (const [cardId, remoteCard] of Object.entries(remote.sm2)) {
      if (!remoteCard) continue;
      const localCard = mergedSm2[cardId];
      if (!localCard || (remoteCard.reps ?? 0) >= (localCard.reps ?? 0)) {
        mergedSm2[cardId] = remoteCard;
      }
    }
  }

  const mergedHidden = Array.from(
    new Set([
      ...(Array.isArray(local.hiddenVocabIds) ? local.hiddenVocabIds : []),
      ...(Array.isArray(remote.hiddenVocabIds) ? remote.hiddenVocabIds : []),
    ]),
  );

  const mergedErrors = { ...local.errorMastery };
  if (remote.errorMastery && typeof remote.errorMastery === "object") {
    for (const [errKey, rErr] of Object.entries(remote.errorMastery)) {
      if (!rErr) continue;
      const lErr = mergedErrors[errKey];
      if (!lErr) {
        mergedErrors[errKey] = rErr;
      } else {
        const unionContexts = Array.from(
          new Set([...(lErr.contextsPassed || []), ...(rErr.contextsPassed || [])]),
        );
        mergedErrors[errKey] = {
          contextsPassed: unionContexts,
          mastered: Boolean(lErr.mastered || rErr.mastered || unionContexts.length >= 3),
          attempts: Math.max(lErr.attempts || 0, rErr.attempts || 0),
        };
      }
    }
  }

  const mergedDrillResults = { ...(local.drillResults || {}) };
  if (remote.drillResults && typeof remote.drillResults === "object") {
    for (const [dId, rRec] of Object.entries(remote.drillResults)) {
      if (!rRec) continue;
      const lRec = mergedDrillResults[dId];
      if (!lRec || (rRec.updatedAtMs ?? 0) > (lRec.updatedAtMs ?? 0)) {
        mergedDrillResults[dId] = rRec;
      }
    }
  }

  const mergedDictation = { ...local.dictationBestPct };
  if (remote.dictationBestPct && typeof remote.dictationBestPct === "object") {
    for (const [dictId, rPct] of Object.entries(remote.dictationBestPct)) {
      if (typeof rPct === "number") {
        mergedDictation[dictId] = Math.max(mergedDictation[dictId] ?? 0, rPct);
      }
    }
  }

  const mergedDictationAttempts = { ...(local.dictationAttempts || {}) };
  if (remote.dictationAttempts && typeof remote.dictationAttempts === "object") {
    for (const [dictId, rAtt] of Object.entries(remote.dictationAttempts)) {
      if (!rAtt) continue;
      const lAtt = mergedDictationAttempts[dictId];
      if (!lAtt || (rAtt.updatedAtMs ?? 0) > (lAtt.updatedAtMs ?? 0)) {
        mergedDictationAttempts[dictId] = rAtt;
      }
    }
  }

  const mergedWriting = { ...local.writingHistory };
  if (remote.writingHistory && typeof remote.writingHistory === "object") {
    for (const [pId, rSub] of Object.entries(remote.writingHistory)) {
      if (!rSub) continue;
      const lSub = mergedWriting[pId];
      if (!lSub || (rSub.updatedAtMs ?? 0) > (lSub.updatedAtMs ?? 0)) {
        mergedWriting[pId] = rSub;
      }
    }
  }

  const today = getTodayIsoDate();
  const lDaily = local.daily?.date === today ? local.daily : createDefaultProgress().daily;
  const rDaily = remote.daily?.date === today ? remote.daily : createDefaultProgress().daily;

  const logById = new Map<string, IeltsActivityLogEntry>();
  for (const item of [...(local.activityLog || []), ...(remote.activityLog || [])]) {
    if (item && item.id) logById.set(item.id, item);
  }
  const mergedActivityLog = Array.from(logById.values())
    .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0))
    .slice(0, MAX_ACTIVITY_LOG);

  return normalizeDaily({
    track: remote.track === "8.0" || local.track === "8.0" ? (local.track || "6.5") : "6.5",
    ttsAccent: local.ttsAccent || (remote.ttsAccent === "en-US" ? "en-US" : "en-GB"),
    activeTab: local.activeTab || remote.activeTab || "writing",
    lastWritingPromptId: local.lastWritingPromptId || remote.lastWritingPromptId,
    lastErrorDrillId: local.lastErrorDrillId || remote.lastErrorDrillId,
    lastDictationId: local.lastDictationId || remote.lastDictationId,
    sm2: mergedSm2,
    hiddenVocabIds: mergedHidden,
    errorMastery: mergedErrors,
    drillResults: mergedDrillResults,
    dictationBestPct: mergedDictation,
    dictationAttempts: mergedDictationAttempts,
    writingHistory: mergedWriting,
    daily: {
      date: today,
      vocabReviewed: Math.max(lDaily.vocabReviewed || 0, rDaily.vocabReviewed || 0),
      drillsDone: Math.max(lDaily.drillsDone || 0, rDaily.drillsDone || 0),
      dictationsDone: Math.max(lDaily.dictationsDone || 0, rDaily.dictationsDone || 0),
      writingDone: Math.max(lDaily.writingDone || 0, rDaily.writingDone || 0),
    },
    activityLog: mergedActivityLog,
  });
}

export function recordVocabReview(
  state: IeltsProgressState,
  vocabId: string,
  quality: Sm2Quality,
  meta?: { word?: string; topic?: string },
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  const nextCard = applySm2(fresh.sm2[vocabId], quality);
  const qualityLabels: Record<Sm2Quality, string> = {
    0: "Quên",
    1: "Khó (1 ngày)",
    2: "Tốt (3 ngày+)",
    3: "Dễ (7 ngày+)",
  };
  return {
    ...fresh,
    sm2: { ...fresh.sm2, [vocabId]: nextCard },
    daily: { ...fresh.daily, vocabReviewed: fresh.daily.vocabReviewed + 1 },
    activityLog: appendActivityLog(fresh.activityLog, {
      kind: "vocab",
      track: fresh.track,
      itemId: vocabId,
      title: meta?.word ? `Từ vựng: ${meta.word}` : `Thẻ từ vựng #${vocabId}`,
      detail: meta?.topic ? `Chủ đề ${meta.topic} · Chu kỳ tiếp theo: ${nextCard.intervalDays} ngày` : `Chu kỳ ôn tiếp theo: ${nextCard.intervalDays} ngày`,
      scoreLabel: qualityLabels[quality],
    }),
  };
}

/**
 * Mastery loop: requires 3 distinct contexts answered correctly to mark an error as mastered.
 * A wrong answer resets the distinct context streak (relapse protection).
 */
export function recordErrorDrillAttempt(
  state: IeltsProgressState,
  errorKey: string,
  contextTag: string,
  correct: boolean,
  meta?: { drillId?: string; answerText?: string; category?: string; rightText?: string },
): { nextState: IeltsProgressState; newlyMastered: boolean } {
  const fresh = normalizeDaily(state);
  const prev = fresh.errorMastery[errorKey] || {
    contextsPassed: [],
    mastered: false,
    attempts: 0,
  };

  let contextsPassed = prev.contextsPassed;
  let mastered = prev.mastered;
  let newlyMastered = false;

  if (correct) {
    if (!contextsPassed.includes(contextTag)) {
      contextsPassed = [...contextsPassed, contextTag];
    }
    if (!mastered && contextsPassed.length >= 3) {
      mastered = true;
      newlyMastered = true;
    }
  } else {
    contextsPassed = [];
    mastered = false;
  }

  const nextDrillResults = { ...(fresh.drillResults || {}) };
  if (meta?.drillId) {
    nextDrillResults[meta.drillId] = {
      drillId: meta.drillId,
      answerText: meta.answerText || "",
      correct,
      updatedAtMs: Date.now(),
    };
  }

  return {
    newlyMastered,
    nextState: {
      ...fresh,
      lastErrorDrillId: meta?.drillId || fresh.lastErrorDrillId,
      errorMastery: {
        ...fresh.errorMastery,
        [errorKey]: {
          contextsPassed,
          mastered,
          attempts: prev.attempts + 1,
        },
      },
      drillResults: nextDrillResults,
      daily: { ...fresh.daily, drillsDone: fresh.daily.drillsDone + 1 },
      activityLog: appendActivityLog(fresh.activityLog, {
        kind: "error_drill",
        track: fresh.track,
        itemId: meta?.drillId || errorKey,
        title: meta?.rightText ? `Sửa lỗi: ${meta.rightText}` : `Sửa lỗi: ${errorKey}`,
        detail: `${meta?.category || "Ngữ pháp"} · Ngữ cảnh: ${contextTag} · Mastery ${contextsPassed.length}/3`,
        scoreLabel: mastered ? "Đã thuộc (3/3)" : correct ? `Đúng (${contextsPassed.length}/3)` : "Cần ôn lại",
      }),
    },
  };
}

export function recordDictationScore(
  state: IeltsProgressState,
  dictationId: string,
  pct: number,
  meta?: { inputText?: string; section?: string; sentence?: string },
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  const prevBest = fresh.dictationBestPct[dictationId] ?? 0;
  return {
    ...fresh,
    lastDictationId: dictationId,
    dictationBestPct: {
      ...fresh.dictationBestPct,
      [dictationId]: Math.max(prevBest, pct),
    },
    dictationAttempts: {
      ...(fresh.dictationAttempts || {}),
      [dictationId]: {
        dictationId,
        inputText: meta?.inputText || fresh.dictationAttempts?.[dictationId]?.inputText || "",
        pct,
        updatedAtMs: Date.now(),
      },
    },
    daily: { ...fresh.daily, dictationsDone: fresh.daily.dictationsDone + 1 },
    activityLog: appendActivityLog(fresh.activityLog, {
      kind: "dictation",
      track: fresh.track,
      itemId: dictationId,
      title: meta?.section ? `Nghe chép ${meta.section}` : `Nghe chép #${dictationId}`,
      detail: meta?.sentence ? meta.sentence.slice(0, 90) : `Kỷ lục cao nhất: ${Math.max(prevBest, pct)}%`,
      scoreLabel: `${pct}% chính xác`,
    }),
  };
}

export function recordWritingPractice(
  state: IeltsProgressState,
  promptId: string,
  essay: string,
  wordCount: number,
  overallBand?: number,
  meta?: {
    title?: string;
    gradeResult?: WritingGradeResult;
    gradedModel?: string;
    silentLog?: boolean;
  },
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  const prevEntry = fresh.writingHistory[promptId];
  const nextBand = overallBand ?? meta?.gradeResult?.overall ?? prevEntry?.overallBand;
  return {
    ...fresh,
    lastWritingPromptId: promptId,
    writingHistory: {
      ...fresh.writingHistory,
      [promptId]: {
        promptId,
        essay,
        wordCount,
        updatedAtMs: Date.now(),
        overallBand: nextBand,
        gradeResult: meta?.gradeResult ?? prevEntry?.gradeResult,
        gradedModel: meta?.gradedModel ?? prevEntry?.gradedModel,
      },
    },
    daily: meta?.silentLog
      ? fresh.daily
      : { ...fresh.daily, writingDone: fresh.daily.writingDone + 1 },
    activityLog: meta?.silentLog
      ? fresh.activityLog
      : appendActivityLog(fresh.activityLog, {
          kind: "writing",
          track: fresh.track,
          itemId: promptId,
          title: meta?.title ? `Viết bài: ${meta.title}` : `Viết bài #${promptId}`,
          detail: `${wordCount} từ${meta?.gradedModel ? ` · Chấm bởi ${meta.gradedModel}` : " · Đã lưu bản nháp"}`,
          scoreLabel: nextBand ? `Band ${nextBand.toFixed(1)}` : `${wordCount} từ`,
        }),
  };
}

export function loadLocalGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function saveLocalGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}
