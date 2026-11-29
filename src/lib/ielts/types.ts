/* Adapted from xd4t/XD4T-1ELTS (MIT License, Copyright (c) 2026 XD4T) */

export type IeltsTrack = "6.5" | "8.0";

export interface IeltsVocabItem {
  id: string;
  track: IeltsTrack;
  topic: string;
  word: string;
  meaning: string;
  example: string;
}

export interface IeltsDictationItem {
  id: string;
  track: IeltsTrack;
  section: string;
  trapFocus: string;
  sentence: string;
  meaningVi: string;
}

export interface IeltsWritingPrompt {
  id: string;
  track: IeltsTrack;
  mode: "paragraph_90" | "task1" | "task2" | string;
  topic: string;
  title: string;
  prompt: string;
  outlineHint: string;
  targetWords: number;
  targetVocab: string[];
  chartSpecJson: string;
}

export interface IeltsErrorDrill {
  id: string;
  track: IeltsTrack;
  errorKey: string;
  category: string;
  wrongText: string;
  rightText: string;
  drillMode: "GRAMMAR_MCQ" | "MINI_CASE" | "TYPING" | string;
  contextTag: string;
  stem: string;
  options: string[];
  answer: string;
  rationaleVi: string;
}

export interface IeltsParaphraseItem {
  id: string;
  track: IeltsTrack;
  questionTerm: string;
  passageParaphrase: string;
  sourceType: string;
  trapNote: string;
}

export interface IeltsDataset {
  meta: {
    attribution: string;
    sourceRepo: string;
  };
  vocab: IeltsVocabItem[];
  dictations: IeltsDictationItem[];
  writing: IeltsWritingPrompt[];
  errorDrills: IeltsErrorDrill[];
  paraphrases: IeltsParaphraseItem[];
}

export interface Sm2CardState {
  ease: number;
  intervalDays: number;
  reps: number;
  dueDate: string; // YYYY-MM-DD
  lapses: number;
}

export interface ErrorMasteryState {
  contextsPassed: string[];
  mastered: boolean;
  attempts: number;
}

export interface WritingSubmissionRecord {
  promptId: string;
  essay: string;
  wordCount: number;
  updatedAtMs: number;
  overallBand?: number;
  gradeResult?: WritingGradeResult;
  gradedModel?: string;
}

export interface IeltsActivityLogEntry {
  id: string;
  kind: "writing" | "vocab" | "error_drill" | "dictation";
  track: IeltsTrack;
  itemId: string;
  title: string;
  detail: string;
  scoreLabel?: string;
  timestampMs: number;
}

export interface WritingCorrection {
  wrong: string;
  right: string;
  category: string;
  reason: string;
}

export interface WritingGradeResult {
  ta: number;
  cc: number;
  lr: number;
  gra: number;
  overall: number;
  corrections: WritingCorrection[];
  rewrite: string;
  summaryVi: string;
}

export interface IeltsDailyActivity {
  date: string; // YYYY-MM-DD
  vocabReviewed: number;
  drillsDone: number;
  dictationsDone: number;
  writingDone: number;
}

export interface ErrorDrillAttemptRecord {
  drillId: string;
  answerText: string;
  correct: boolean;
  updatedAtMs: number;
}

export interface DictationAttemptRecord {
  dictationId: string;
  inputText: string;
  pct: number;
  updatedAtMs: number;
}

export interface IeltsProgressState {
  track: IeltsTrack;
  ttsAccent: "en-GB" | "en-US";
  activeTab?: "writing" | "vocab" | "errors" | "dictation" | "history";
  lastWritingPromptId?: string;
  lastErrorDrillId?: string;
  lastDictationId?: string;
  sm2: Record<string, Sm2CardState>;
  hiddenVocabIds: string[];
  errorMastery: Record<string, ErrorMasteryState>;
  drillResults?: Record<string, ErrorDrillAttemptRecord>;
  dictationBestPct: Record<string, number>;
  dictationAttempts?: Record<string, DictationAttemptRecord>;
  writingHistory: Record<string, WritingSubmissionRecord>;
  daily: IeltsDailyActivity;
  activityLog?: IeltsActivityLogEntry[];
}
