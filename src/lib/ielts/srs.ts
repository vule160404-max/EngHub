/* Ported from xd4t/XD4T-1ELTS src-tauri/src/srs.rs (MIT License, Copyright (c) 2026 XD4T) */

import type { Sm2CardState } from "./types";

export type Sm2Quality = 0 | 1 | 2 | 3;

export function getTodayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Applies the SM-2 spaced-repetition update for a vocab card.
 * quality: 0 = Forgot (today), 1 = Hard (1d), 2 = Good (3d+), 3 = Easy (7d+).
 */
export function applySm2(
  prev: Pick<Sm2CardState, "ease" | "intervalDays" | "reps" | "lapses"> | undefined,
  quality: Sm2Quality,
  todayIso = getTodayIsoDate(),
): Sm2CardState {
  const ease = Math.max(1.3, prev?.ease ?? 2.5);
  const intervalDays = prev?.intervalDays ?? 0;
  const reps = prev?.reps ?? 0;
  const lapses = prev?.lapses ?? 0;

  let newEase = ease;
  let newInterval = 0;
  let newReps = 0;
  let newLapses = lapses;

  if (quality === 0) {
    newEase = Math.max(1.3, ease - 0.2);
    newInterval = 0;
    newReps = 0;
    newLapses = lapses + 1;
  } else if (quality === 1) {
    newEase = Math.max(1.3, ease - 0.15);
    newInterval = 1;
    newReps = Math.max(1, reps);
  } else if (quality === 2) {
    newEase = ease;
    newInterval = reps === 0 ? 3 : Math.max(1, Math.round(Math.max(1, intervalDays) * ease));
    newReps = reps + 1;
  } else {
    newEase = Math.min(3.0, ease + 0.1);
    newInterval =
      reps === 0 ? 7 : Math.max(1, Math.round(Math.max(1, intervalDays) * ease * 1.3));
    newReps = reps + 1;
  }

  return {
    ease: Math.round(newEase * 100) / 100,
    intervalDays: newInterval,
    reps: newReps,
    dueDate: addDaysIso(todayIso, newInterval),
    lapses: newLapses,
  };
}

export function isCardDue(state: Sm2CardState | undefined, todayIso = getTodayIsoDate()): boolean {
  if (!state) return true;
  return state.dueDate <= todayIso;
}
