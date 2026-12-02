const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_VALID_CREATED_MS = Date.UTC(2025, 0, 1);
const DEFAULT_ANCHOR_MS = Date.UTC(2026, 2, 25);
const MAX_SIMULATED_DAYS = 36_500;

/**
 * 32-bit FNV-1a followed by MurmurHash3 avalanche finalizer (`fmix32`)
 * so sequential IDs ("de-01", "de-02", "de-03") scatter uniformly without linear patterns.
 */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function mixDaySeed(examSeed: number, dayIndex: number): number {
  let h = (examSeed ^ Math.imul(dayIndex, 0x9e3779b1)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function toVietnamDayIndex(ms: number): number {
  return Math.floor((ms + VN_OFFSET_MS) / DAY_MS);
}

/**
 * Fixed deterministic initial download count in the hundreds, unique per exam.
 * Standard exams: 185..640 | Official provincial/national exams: 340..790.
 */
export function computeBaseDownloadCount(examId: string, isOfficial = false): number {
  const cleanId = String(examId || "default-exam").trim();
  const h = hash32(`enghub:base:v1:${cleanId}`);
  if (isOfficial) {
    return 340 + (h % 451);
  }
  return 185 + (h % 456);
}

let cachedDayIndex = -1;
const dailyBaseCache = new Map<string, number>();

/**
 * Accumulates a deterministic random 1..3 downloads per exam for each elapsed Vietnam day.
 */
export function computeDailyOrganicDownloads(params: {
  examId: string;
  anchorDayIndex: number;
  currentDayIndex: number;
}): number {
  const { examId, anchorDayIndex, currentDayIndex } = params;
  const elapsedDays = Math.min(
    MAX_SIMULATED_DAYS,
    Math.max(0, currentDayIndex - anchorDayIndex),
  );
  if (elapsedDays === 0) return 0;

  const examSeed = hash32(`enghub:daily:v1:${String(examId || "").trim()}`);
  let added = 0;
  const endDay = anchorDayIndex + elapsedDays;
  for (let d = anchorDayIndex + 1; d <= endDay; d++) {
    added += (mixDaySeed(examSeed, d) % 3) + 1;
  }
  return added;
}

export function resolveAnchorDayIndex(
  createdAtMs: number | null | undefined,
  nowMs: number,
): number {
  const todayIndex = toVietnamDayIndex(nowMs);
  if (
    typeof createdAtMs === "number" &&
    Number.isFinite(createdAtMs) &&
    createdAtMs >= MIN_VALID_CREATED_MS &&
    createdAtMs <= nowMs
  ) {
    return toVietnamDayIndex(createdAtMs);
  }
  return Math.min(todayIndex, toVietnamDayIndex(DEFAULT_ANCHOR_MS));
}

/**
 * Total displayed downloads = fixed random base (hundreds) + 1..3/day automatic drift + real user downloads.
 */
export function computeDisplayDownloadCount(params: {
  examId: string;
  isOfficial?: boolean;
  realDownloadCount?: number | null;
  createdAtMs?: number | null;
  nowMs?: number;
}): number {
  const nowMs = params.nowMs ?? Date.now();
  const todayIndex = toVietnamDayIndex(nowMs);
  const anchorDayIndex = resolveAnchorDayIndex(params.createdAtMs, nowMs);
  const isOfficial = params.isOfficial === true;
  const cleanId = String(params.examId || "default-exam").trim();

  if (cachedDayIndex !== todayIndex) {
    dailyBaseCache.clear();
    cachedDayIndex = todayIndex;
  }

  const cacheKey = `${cleanId}|${isOfficial ? 1 : 0}|${anchorDayIndex}`;
  let basePlusDaily = dailyBaseCache.get(cacheKey);
  if (basePlusDaily === undefined) {
    const base = computeBaseDownloadCount(cleanId, isOfficial);
    const daily = computeDailyOrganicDownloads({
      examId: cleanId,
      anchorDayIndex,
      currentDayIndex: todayIndex,
    });
    basePlusDaily = base + daily;
    if (dailyBaseCache.size < 5000) {
      dailyBaseCache.set(cacheKey, basePlusDaily);
    }
  }

  const realCount = Math.max(0, Math.floor(Number(params.realDownloadCount || 0) || 0));
  return basePlusDaily + realCount;
}
