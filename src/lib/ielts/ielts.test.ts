import { describe, expect, it } from "vitest";
import { IELTS_DATASET } from "./data";
import { applySm2 } from "./srs";
import { computeWordDiff, isErrorFixMatch } from "./diff";
import { parseChartSpec, renderChartInnerHtml } from "./charts";
import { createDefaultProgress, mergeIeltsProgress, recordDictationScore, recordErrorDrillAttempt, recordWritingPractice } from "./storage";

describe("IELTS Studio core engines (ported from XD4T-1ELTS)", () => {
  it("loads complete seed dataset across both 6.5 and 8.0 tracks", () => {
    expect(IELTS_DATASET.vocab.length).toBe(120);
    expect(IELTS_DATASET.dictations.length).toBe(48);
    expect(IELTS_DATASET.writing.length).toBe(24);
    expect(IELTS_DATASET.errorDrills.length).toBe(60);
    expect(IELTS_DATASET.paraphrases.length).toBe(24);
  });

  it("computes SM-2 spaced repetition intervals faithfully", () => {
    const today = "2026-11-29";
    const firstGood = applySm2(undefined, 2, today);
    expect(firstGood.intervalDays).toBe(3);
    expect(firstGood.reps).toBe(1);
    expect(firstGood.dueDate).toBe("2026-12-02");

    const forgot = applySm2(firstGood, 0, today);
    expect(forgot.reps).toBe(0);
    expect(forgot.intervalDays).toBe(0);
    expect(forgot.dueDate).toBe(today);
    expect(forgot.ease).toBe(2.3);
  });

  it("computes word-by-word dictation diff and error fix match", () => {
    const diff = computeWordDiff(
      "The library opens at nine",
      "The library opens at quarter to nine",
    );
    expect(diff.pct).toBeGreaterThan(60);
    expect(diff.wrongWords).toContain("quarter");
    expect(isErrorFixMatch("doesn't work", "does not work")).toBe(true);
  });

  it("enforces 3 distinct contexts mastery loop and relapse reset", () => {
    let state = createDefaultProgress("6.5");
    const r1 = recordErrorDrillAttempt(state, "6.5:Everybody know", "education", true);
    expect(r1.newlyMastered).toBe(false);
    state = r1.nextState;

    // Duplicate context should not advance mastery to 2
    const r1Dup = recordErrorDrillAttempt(state, "6.5:Everybody know", "education", true);
    expect(r1Dup.nextState.errorMastery["6.5:Everybody know"].contextsPassed.length).toBe(1);
    state = r1Dup.nextState;

    state = recordErrorDrillAttempt(state, "6.5:Everybody know", "health", true).nextState;
    const r3 = recordErrorDrillAttempt(state, "6.5:Everybody know", "work", true);
    expect(r3.newlyMastered).toBe(true);
    expect(r3.nextState.errorMastery["6.5:Everybody know"].mastered).toBe(true);

    // Wrong attempt triggers relapse reset
    const relapse = recordErrorDrillAttempt(r3.nextState, "6.5:Everybody know", "work", false);
    expect(relapse.nextState.errorMastery["6.5:Everybody know"].mastered).toBe(false);
    expect(relapse.nextState.errorMastery["6.5:Everybody know"].contextsPassed).toEqual([]);
  });

  it("renders valid SVG HTML for every Task 1 chart spec in seed data", () => {
    const withCharts = IELTS_DATASET.writing.filter((w) => Boolean(w.chartSpecJson));
    expect(withCharts.length).toBe(8);
    for (const item of withCharts) {
      const spec = parseChartSpec(item.chartSpecJson);
      expect(spec).not.toBeNull();
      const html = renderChartInnerHtml(spec!);
      expect(html.length).toBeGreaterThan(50);
    }
  });

  it("merges local and cloud IELTS progress without losing higher scores or latest essays", () => {
    let local = createDefaultProgress("6.5");
    local = recordDictationScore(local, "dict-1", 75);
    local = recordWritingPractice(local, "w-1", "Local draft", 120, 6.5);

    let remote = createDefaultProgress("8.0");
    remote = recordDictationScore(remote, "dict-1", 92);
    remote = recordDictationScore(remote, "dict-2", 88);
    remote.writingHistory["w-1"] = {
      promptId: "w-1",
      essay: "Newer remote essay",
      wordCount: 265,
      updatedAtMs: local.writingHistory["w-1"].updatedAtMs + 5000,
      overallBand: 7.5,
    };

    const merged = mergeIeltsProgress(local, remote);
    expect(merged.dictationBestPct["dict-1"]).toBe(92);
    expect(merged.dictationBestPct["dict-2"]).toBe(88);
    expect(merged.writingHistory["w-1"].overallBand).toBe(7.5);
    expect(merged.writingHistory["w-1"].essay).toBe("Newer remote essay");
  });
});
