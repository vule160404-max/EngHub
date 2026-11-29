import { applySm2, getTodayIsoDate, type Sm2Quality } from "./srs";
import type { IeltsProgressState, IeltsTrack } from "./types";

const GEMINI_KEY_STORAGE = "enghub_ielts_gemini_key_v1";

function progressStorageKey(uid: string): string {
  return `enghub_ielts_progress_v1_${uid || "guest"}`;
}

export function createDefaultProgress(track: IeltsTrack = "6.5"): IeltsProgressState {
  return {
    track,
    ttsAccent: "en-GB",
    sm2: {},
    hiddenVocabIds: [],
    errorMastery: {},
    dictationBestPct: {},
    writingHistory: {},
    daily: {
      date: getTodayIsoDate(),
      vocabReviewed: 0,
      drillsDone: 0,
      dictationsDone: 0,
      writingDone: 0,
    },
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

export function loadIeltsProgress(uid: string): IeltsProgressState {
  if (typeof window === "undefined") return createDefaultProgress();
  try {
    const raw = localStorage.getItem(progressStorageKey(uid));
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<IeltsProgressState>;
    const merged: IeltsProgressState = {
      ...createDefaultProgress(parsed.track === "8.0" ? "8.0" : "6.5"),
      ...parsed,
      ttsAccent: parsed.ttsAccent === "en-US" ? "en-US" : "en-GB",
      sm2: parsed.sm2 || {},
      hiddenVocabIds: Array.isArray(parsed.hiddenVocabIds) ? parsed.hiddenVocabIds : [],
      errorMastery: parsed.errorMastery || {},
      dictationBestPct: parsed.dictationBestPct || {},
      writingHistory: parsed.writingHistory || {},
    };
    return normalizeDaily(merged);
  } catch {
    return createDefaultProgress();
  }
}

export function saveIeltsProgress(uid: string, state: IeltsProgressState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(progressStorageKey(uid), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function recordVocabReview(
  state: IeltsProgressState,
  vocabId: string,
  quality: Sm2Quality,
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  const nextCard = applySm2(fresh.sm2[vocabId], quality);
  return {
    ...fresh,
    sm2: { ...fresh.sm2, [vocabId]: nextCard },
    daily: { ...fresh.daily, vocabReviewed: fresh.daily.vocabReviewed + 1 },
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

  return {
    newlyMastered,
    nextState: {
      ...fresh,
      errorMastery: {
        ...fresh.errorMastery,
        [errorKey]: {
          contextsPassed,
          mastered,
          attempts: prev.attempts + 1,
        },
      },
      daily: { ...fresh.daily, drillsDone: fresh.daily.drillsDone + 1 },
    },
  };
}

export function recordDictationScore(
  state: IeltsProgressState,
  dictationId: string,
  pct: number,
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  const prevBest = fresh.dictationBestPct[dictationId] ?? 0;
  return {
    ...fresh,
    dictationBestPct: {
      ...fresh.dictationBestPct,
      [dictationId]: Math.max(prevBest, pct),
    },
    daily: { ...fresh.daily, dictationsDone: fresh.daily.dictationsDone + 1 },
  };
}

export function recordWritingPractice(
  state: IeltsProgressState,
  promptId: string,
  essay: string,
  wordCount: number,
  overallBand?: number,
): IeltsProgressState {
  const fresh = normalizeDaily(state);
  return {
    ...fresh,
    writingHistory: {
      ...fresh.writingHistory,
      [promptId]: {
        promptId,
        essay,
        wordCount,
        updatedAtMs: Date.now(),
        overallBand: overallBand ?? fresh.writingHistory[promptId]?.overallBand,
      },
    },
    daily: { ...fresh.daily, writingDone: fresh.daily.writingDone + 1 },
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
