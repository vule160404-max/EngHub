import { describe, expect, it } from "vitest";
import {
  computeBaseDownloadCount,
  computeDisplayDownloadCount,
  toVietnamDayIndex,
} from "./download-stats";

describe("download-stats", () => {
  const createdMs = Date.parse("2026-12-01T08:00:00+07:00");

  it("assigns a fixed deterministic base download count in the hundreds per exam", () => {
    const sampleIds = Array.from({ length: 20 }, (_, i) => `hn-2025-de-${String(i + 1).padStart(2, "0")}`);
    const bases = sampleIds.map((id) => computeBaseDownloadCount(id, false));

    for (const b of bases) {
      expect(b).toBeGreaterThanOrEqual(185);
      expect(b).toBeLessThanOrEqual(640);
    }

    // Ensure sequential IDs produce varied counts across the catalog
    const uniqueBases = new Set(bases);
    expect(uniqueBases.size).toBeGreaterThanOrEqual(16);

    // Same ID always returns the exact same base count
    expect(computeBaseDownloadCount("hn-2025-de-01", false)).toBe(bases[0]);
  });

  it("increments automatically by 1 to 3 downloads per exam each Vietnam day even with 0 real downloads", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const observedSteps = new Set<number>();

    for (let examIdx = 1; examIdx <= 25; examIdx++) {
      const examId = `exam-auto-${examIdx}`;
      let prev = computeDisplayDownloadCount({
        examId,
        realDownloadCount: 0,
        createdAtMs: createdMs,
        nowMs: createdMs,
      });

      for (let day = 1; day <= 14; day++) {
        const next = computeDisplayDownloadCount({
          examId,
          realDownloadCount: 0,
          createdAtMs: createdMs,
          nowMs: createdMs + day * dayMs,
        });
        const diff = next - prev;
        expect(diff).toBeGreaterThanOrEqual(1);
        expect(diff).toBeLessThanOrEqual(3);
        observedSteps.add(diff);
        prev = next;
      }
    }

    // Across exams and days, all three increments (1, 2, and 3) appear naturally
    expect(observedSteps.has(1)).toBe(true);
    expect(observedSteps.has(2)).toBe(true);
    expect(observedSteps.has(3)).toBe(true);
  });

  it("adds real user downloads directly on top of base + daily organic count", () => {
    const nowMs = Date.parse("2026-12-05T14:30:00+07:00");
    const c0 = computeDisplayDownloadCount({
      examId: "thpt-qg-2025-01",
      isOfficial: true,
      realDownloadCount: 0,
      createdAtMs: createdMs,
      nowMs,
    });
    const c1 = computeDisplayDownloadCount({
      examId: "thpt-qg-2025-01",
      isOfficial: true,
      realDownloadCount: 1,
      createdAtMs: createdMs,
      nowMs,
    });
    const c7 = computeDisplayDownloadCount({
      examId: "thpt-qg-2025-01",
      isOfficial: true,
      realDownloadCount: 7,
      createdAtMs: createdMs,
      nowMs,
    });

    expect(c1).toBe(c0 + 1);
    expect(c7).toBe(c0 + 7);
  });

  it("rolls over cleanly at Vietnam midnight (UTC+7)", () => {
    const beforeMidnightVn = Date.parse("2026-12-02T23:59:59+07:00");
    const afterMidnightVn = Date.parse("2026-12-03T00:00:01+07:00");

    expect(toVietnamDayIndex(afterMidnightVn) - toVietnamDayIndex(beforeMidnightVn)).toBe(1);

    const cBefore = computeDisplayDownloadCount({
      examId: "hcm-2025-02",
      createdAtMs: createdMs,
      nowMs: beforeMidnightVn,
    });
    const cAfter = computeDisplayDownloadCount({
      examId: "hcm-2025-02",
      createdAtMs: createdMs,
      nowMs: afterMidnightVn,
    });

    expect(cAfter - cBefore).toBeGreaterThanOrEqual(1);
    expect(cAfter - cBefore).toBeLessThanOrEqual(3);
  });
});
