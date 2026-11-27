import crypto from "node:crypto";
import {
  findProvinceByCodeOrAlias,
  findProvinceInNormalizedText,
  ProvinceEntry,
} from "./provinces";

export type ExamLevel = "entrance_10" | "university" | "global_success" | "ielts";
export type ExamCategory = "exam" | "topic";
export type FileKind = "exam" | "answer" | "audio" | "ignored";
export type ExamPeriod = "midterm_1" | "final_1" | "midterm_2" | "final_2" | "review";
export type SourceGroup = "province" | "teacher" | "aggregated";

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "avif",
  "bmp",
  "ico",
]);

const AUDIO_EXTENSIONS = new Set(["mp3", "m4a", "wav", "ogg"]);

export interface ParsedR2Object {
  objectKey: string;
  kind: FileKind;
  matchKey: string;
  title: string;
  level: ExamLevel;
  category: ExamCategory;
  grade: number | null;
  examPeriod: ExamPeriod | null;
  curriculum: "global_success" | null;
  provinceCode: string | null;
  provinceName: string | null;
  teacherName: string | null;
  sourceName: string;
  sourceGroup: SourceGroup;
  examCode: string | null;
  examSortOrder: number;
  year: number | null;
  isOfficial: boolean;
}

export interface GroupedExamRecord {
  id: string;
  slug: string;
  title: string;
  level: ExamLevel;
  category: ExamCategory;
  grade: number | null;
  examPeriod: ExamPeriod | null;
  curriculum: "global_success" | null;
  provinceCode: string | null;
  provinceName: string | null;
  teacherName: string | null;
  sourceName: string;
  sourceGroup: SourceGroup;
  examCode: string | null;
  examSortOrder: number;
  year: number | null;
  isOfficial: boolean;
  accessGroup: "standard" | "early_access";
  objectKey: string;
  answerObjectKey: string | null;
  audioObjectKey: string | null;
  hasAnswer: boolean;
  hasAudio: boolean;
  searchText: string;
}

export function repairMojibake(value: string): string {
  const raw = String(value || "");
  if (!/[ÃÂÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖÙÚÛÜÝÞß]/.test(raw)) return raw;
  try {
    const bytes = Uint8Array.from(Array.from(raw).map((ch) => ch.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return decoded && decoded !== raw ? decoded : raw;
  } catch {
    return raw;
  }
}

export function normalizeText(value: string): string {
  return repairMojibake(String(value || ""))
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stemFileName(objectKey: string): string {
  const file = String(objectKey || "").split("/").pop() || "";
  return file.replace(/\.[^.]+$/, "");
}

export function getExtension(objectKey: string): string {
  const file = String(objectKey || "").split("/").pop() || "";
  const idx = file.lastIndexOf(".");
  return idx >= 0 ? file.slice(idx + 1).toLowerCase() : "";
}

export function shouldIgnoreR2Key(objectKey: string): boolean {
  const clean = String(objectKey || "").replace(/^\/+/, "").trim();
  if (!clean || clean.endsWith("/")) return true;
  if (/^(previews|pages)\//i.test(clean)) return true;
  if (/(^|\/)online\/[^/]+\/images\//i.test(clean)) return true;
  const ext = getExtension(clean);
  if (IMAGE_EXTENSIONS.has(ext)) return true;
  return ext !== "pdf" && !AUDIO_EXTENSIONS.has(ext);
}

export function detectFileKind(objectKey: string): FileKind {
  if (shouldIgnoreR2Key(objectKey)) return "ignored";
  const ext = getExtension(objectKey);
  if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  // Protect the publisher brand "Loi Giai Hay" before matching "loi giai" as an answer keyword
  const normWithoutBrand = normalizeText(stemFileName(objectKey)).replace(/\bloi giai hay\b/g, " ");
  if (/\b(dap an|dapan|answer|key|loi giai|loigiai)\b/.test(normWithoutBrand)) {
    return "answer";
  }
  return "exam";
}

function detectCategory(normStem: string): ExamCategory {
  if (/\b(chuyen de|topic)\b/.test(normStem)) return "topic";
  return "exam";
}

function detectGrade(normFull: string): number | null {
  const match = normFull.match(/\b(?:lop|tieng anh|ta|grade)\s*(6|7|8|9|10|11|12)\b/);
  if (match) return Number(match[1]);
  const compact = normFull.match(/\bta(6|7|8|9|10|11|12)\b/);
  if (compact) return Number(compact[1]);
  return null;
}

function detectExamPeriod(normStem: string): ExamPeriod | null {
  if (/\b(gk1|giua ky 1|giua ki 1|giua hk1|giua hoc ky 1|giua hoc ki 1)\b/.test(normStem)) {
    return "midterm_1";
  }
  if (/\b(ck1|cuoi ky 1|cuoi ki 1|hk1|hoc ky 1|hoc ki 1)\b/.test(normStem)) {
    return "final_1";
  }
  if (/\b(gk2|giua ky 2|giua ki 2|giua hk2|giua hoc ky 2|giua hoc ki 2)\b/.test(normStem)) {
    return "midterm_2";
  }
  if (/\b(ck2|cuoi ky 2|cuoi ki 2|hk2|hoc ky 2|hoc ki 2)\b/.test(normStem)) {
    return "final_2";
  }
  if (/\b(on tap|de cuong|unit\s*\d+|chuyen de)\b/.test(normStem)) {
    return "review";
  }
  return null;
}

function detectLevel(
  normFull: string,
  grade: number | null,
  examPeriod: ExamPeriod | null,
): ExamLevel {
  if (/\b(vao 10|thi vao 10)\b/.test(normFull) || normFull.replace(/\s+/g, "").includes("vao10")) {
    return "entrance_10";
  }
  if (/\b(thpt|qg|quoc gia|dai hoc|tot nghiep|university)\b/.test(normFull)) {
    return "university";
  }
  if (/\bielts\b/.test(normFull)) {
    return "ielts";
  }
  if (
    /\b(global success|globalsuccess|gs)\b/.test(normFull) ||
    (grade !== null && (grade >= 6 && grade <= 12)) ||
    examPeriod !== null
  ) {
    return "global_success";
  }
  return "entrance_10";
}

function detectYear(objectKey: string): number | null {
  const m = String(objectKey || "").match(/\b(20\d{2})\b/);
  return m ? Number(m[1]) : null;
}

function detectCodeAndOfficial(normStem: string): {
  examCode: string | null;
  prefixLetters: string;
  serialNumber: number | null;
  isOfficial: boolean;
} {
  const isOfficial = /\b(chinh thuc|official)\b/.test(normStem);
  if (isOfficial) {
    return { examCode: "CHINH_THUC", prefixLetters: "CHINH_THUC", serialNumber: 0, isOfficial: true };
  }

  // Matches: "de th 001", "de lgh001", "de vip012", "de vmphcm 005", "de gk1 001"
  const periodCode = normStem.match(/\bde\s+(gk1|gk2|ck1|ck2)\s*0*(\d{1,4})\b/);
  if (periodCode) {
    const prefix = periodCode[1].toUpperCase();
    const num = Number(periodCode[2]);
    return {
      examCode: `${prefix} ${String(num).padStart(3, "0")}`,
      prefixLetters: prefix,
      serialNumber: num,
      isOfficial: false,
    };
  }

  const series = normStem.match(/\bde\s+([a-z]{2,10})\s*0*(\d{1,4})\b/);
  if (series) {
    const prefix = series[1].toUpperCase();
    const num = Number(series[2]);
    return {
      examCode: `${prefix} ${String(num).padStart(3, "0")}`,
      prefixLetters: prefix,
      serialNumber: num,
      isOfficial: false,
    };
  }

  const plainNum = normStem.match(/\bde\s*0*(\d{1,4})\b/);
  if (plainNum) {
    const num = Number(plainNum[1]);
    return {
      examCode: String(num).padStart(3, "0"),
      prefixLetters: "",
      serialNumber: num,
      isOfficial: false,
    };
  }

  return { examCode: null, prefixLetters: "", serialNumber: null, isOfficial: false };
}

function resolveSourceAndProvince(
  normStem: string,
  prefixLetters: string,
): {
  provinceCode: string | null;
  provinceName: string | null;
  provinceRank: number;
  teacherName: string | null;
  sourceName: string;
  sourceGroup: SourceGroup;
  sourceRank: number;
} {
  let province: ProvinceEntry | null = null;
  let teacherName: string | null = null;

  // 1. Check VMP + Province code (e.g. VMPTH, VMPHN, VMPHCM, VMPHP, VMPNA, VMPNB, VMPPT)
  const upperPrefix = prefixLetters.toUpperCase();
  if (upperPrefix.startsWith("VMP") && upperPrefix.length > 3) {
    teacherName = "Vũ Mai Phương";
    const provPart = upperPrefix.slice(3);
    province = findProvinceByCodeOrAlias(provPart);
  } else if (upperPrefix === "VMP" || /\b(vu mai phuong|vmp)\b/.test(normStem)) {
    teacherName = "Vũ Mai Phương";
  }

  // 2. Check province code from prefix (e.g. CT, HN, HP, NB, TPHCM, TH)
  if (!province && upperPrefix && !["LGH", "TVHL", "VIP", "GK1", "GK2", "CK1", "CK2", "CHINH_THUC"].includes(upperPrefix)) {
    province = findProvinceByCodeOrAlias(upperPrefix);
  }

  // 3. Fallback: scan normalized filename for full province names
  if (!province) {
    province = findProvinceInNormalizedText(normStem);
  }

  if (teacherName) {
    if (province) {
      return {
        provinceCode: province.code,
        provinceName: province.name,
        provinceRank: province.rank,
        teacherName,
        sourceName: `${teacherName} · ${province.name}`,
        sourceGroup: "teacher",
        sourceRank: 10,
      };
    }
    return {
      provinceCode: null,
      provinceName: null,
      provinceRank: 99,
      teacherName,
      sourceName: teacherName,
      sourceGroup: "teacher",
      sourceRank: 10,
    };
  }

  if (province && !["LGH", "TVHL", "VIP"].includes(upperPrefix)) {
    return {
      provinceCode: province.code,
      provinceName: province.name,
      provinceRank: province.rank,
      teacherName: null,
      sourceName: province.name,
      sourceGroup: "province",
      sourceRank: 0,
    };
  }

  // 4. Aggregated & named publisher sources
  if (upperPrefix === "LGH" || /\b(loi giai hay|lgh)\b/.test(normStem)) {
    return {
      provinceCode: province?.code ?? null,
      provinceName: province?.name ?? null,
      provinceRank: 99,
      teacherName: null,
      sourceName: "Lời Giải Hay",
      sourceGroup: "aggregated",
      sourceRank: 20,
    };
  }
  if (upperPrefix === "TVHL" || /\b(thu vien hoc lieu|tvhl)\b/.test(normStem)) {
    return {
      provinceCode: province?.code ?? null,
      provinceName: province?.name ?? null,
      provinceRank: 99,
      teacherName: null,
      sourceName: "Thư Viện Học Liệu",
      sourceGroup: "aggregated",
      sourceRank: 30,
    };
  }
  if (upperPrefix === "VIP" || /\bsuu tam\b/.test(normStem)) {
    return {
      provinceCode: province?.code ?? null,
      provinceName: province?.name ?? null,
      provinceRank: 99,
      teacherName: null,
      sourceName: "Sưu Tầm",
      sourceGroup: "aggregated",
      sourceRank: 40,
    };
  }

  return {
    provinceCode: province?.code ?? null,
    provinceName: province?.name ?? null,
    provinceRank: 99,
    teacherName: null,
    sourceName: "Nguồn Tổng Hợp",
    sourceGroup: "aggregated",
    sourceRank: 50,
  };
}

function levelLabel(level: ExamLevel, grade: number | null): string {
  if (level === "university") return "THPT";
  if (level === "ielts") return "IELTS";
  if (level === "global_success") {
    return grade ? `Tiếng Anh ${grade} Global Success` : "Global Success";
  }
  return "Vào 10";
}

function periodLabel(period: ExamPeriod | null): string {
  switch (period) {
    case "midterm_1":
      return "Giữa kỳ 1";
    case "final_1":
      return "Cuối kỳ 1";
    case "midterm_2":
      return "Giữa kỳ 2";
    case "final_2":
      return "Cuối kỳ 2";
    case "review":
      return "Ôn tập";
    default:
      return "";
  }
}

export function buildMatchKey(objectKey: string): string {
  const folder = String(objectKey || "").split("/").slice(0, -1).join("/");
  const cleanStem = normalizeText(stemFileName(objectKey))
    .replace(/\bloi giai hay\b/g, " __lgh_brand__ ")
    .replace(/\b(dap an|dapan|answer|key|loi giai|loigiai|audio|listening|nghe|file nghe|track)\b/g, " ")
    .replace(/__lgh_brand__/g, "loi giai hay")
    .replace(/\s+/g, " ")
    .trim();
  const folderNorm = normalizeText(folder);
  return folderNorm ? `${folderNorm}::${cleanStem}` : cleanStem;
}

export function parseR2Object(objectKey: string): ParsedR2Object {
  const kind = detectFileKind(objectKey);
  const rawStem = repairMojibake(stemFileName(objectKey));
  const normStem = normalizeText(rawStem);
  const normFull = normalizeText(objectKey);

  const category = detectCategory(normStem);
  const grade = detectGrade(normFull);
  const examPeriod = detectExamPeriod(normStem);
  const level = detectLevel(normFull, grade, examPeriod);
  const year = detectYear(objectKey);
  const { examCode, prefixLetters, serialNumber, isOfficial } = detectCodeAndOfficial(normStem);
  const sourceInfo = resolveSourceAndProvince(normStem, prefixLetters);

  const curriculum = level === "global_success" ? "global_success" : null;
  const serial = serialNumber !== null ? serialNumber : 9999;
  const groupOffset =
    sourceInfo.sourceGroup === "province"
      ? sourceInfo.provinceRank
      : 100 + sourceInfo.sourceRank;
  const examSortOrder = groupOffset * 10000 + serial;

  const titleParts: string[] = [];
  if (isOfficial) {
    titleParts.push("Đề chính thức");
  } else if (category === "topic") {
    titleParts.push("Chuyên đề");
    if (examCode) titleParts.push(examCode);
  } else {
    titleParts.push("Đề");
    if (examCode) titleParts.push(examCode);
  }

  titleParts.push(levelLabel(level, grade));

  if (level === "global_success" && examPeriod) {
    const pLab = periodLabel(examPeriod);
    if (pLab) titleParts.push(pLab);
  }

  if (sourceInfo.sourceGroup !== "aggregated" || sourceInfo.sourceName !== "Nguồn Tổng Hợp") {
    titleParts.push(sourceInfo.sourceName);
  } else if (normStem.includes("tong hop")) {
    titleParts.push("Nguồn Tổng Hợp");
  }

  if (year) titleParts.push(String(year));

  const title =
    titleParts.filter(Boolean).length >= 2 ? titleParts.filter(Boolean).join(" ") : rawStem;

  return {
    objectKey,
    kind,
    matchKey: buildMatchKey(objectKey),
    title,
    level,
    category,
    grade,
    examPeriod,
    curriculum,
    provinceCode: sourceInfo.provinceCode,
    provinceName: sourceInfo.provinceName,
    teacherName: sourceInfo.teacherName,
    sourceName: sourceInfo.sourceName,
    sourceGroup: sourceInfo.sourceGroup,
    examCode,
    examSortOrder,
    year,
    isOfficial,
  };
}

function makeStableExamId(objectKey: string): string {
  return crypto.createHash("sha256").update(objectKey).digest("hex").slice(0, 24);
}

function makeSlug(title: string, id: string): string {
  const base = normalizeText(title).replace(/\s+/g, "-").slice(0, 80) || "tai-lieu";
  return `${base}-${id.slice(0, 6)}`;
}

export function groupR2KeysToExams(keys: string[]): {
  exams: GroupedExamRecord[];
  ignoredCount: number;
  orphanAnswers: string[];
  orphanAudios: string[];
} {
  const buckets = new Map<
    string,
    {
      exams: ParsedR2Object[];
      answers: ParsedR2Object[];
      audios: ParsedR2Object[];
    }
  >();

  let ignoredCount = 0;

  for (const key of keys) {
    const parsed = parseR2Object(key);
    if (parsed.kind === "ignored") {
      ignoredCount += 1;
      continue;
    }
    const existing = buckets.get(parsed.matchKey) ?? { exams: [], answers: [], audios: [] };
    if (parsed.kind === "answer") existing.answers.push(parsed);
    else if (parsed.kind === "audio") existing.audios.push(parsed);
    else existing.exams.push(parsed);
    buckets.set(parsed.matchKey, existing);
  }

  const exams: GroupedExamRecord[] = [];
  const orphanAnswers: string[] = [];
  const orphanAudios: string[] = [];

  for (const group of buckets.values()) {
    if (group.exams.length === 0) {
      for (const a of group.answers) orphanAnswers.push(a.objectKey);
      for (const au of group.audios) orphanAudios.push(au.objectKey);
      continue;
    }

    // Sort deterministically so primary attachment stays stable
    group.answers.sort((a, b) => a.objectKey.localeCompare(b.objectKey));
    group.audios.sort((a, b) => a.objectKey.localeCompare(b.objectKey));

    const answerKey = group.answers[0]?.objectKey ?? null;
    const audioKey = group.audios[0]?.objectKey ?? null;

    for (const main of group.exams) {
      const id = makeStableExamId(main.objectKey);
      const slug = makeSlug(main.title, id);
      const accessGroup: "standard" | "early_access" =
        main.isOfficial || main.sourceGroup === "teacher" ? "early_access" : "standard";

      const searchText = normalizeText(
        [
          main.title,
          main.examCode,
          main.provinceName,
          main.provinceCode,
          main.teacherName,
          main.sourceName,
          main.year,
          main.grade ? `lop ${main.grade}` : "",
          periodLabel(main.examPeriod),
          main.objectKey,
        ]
          .filter(Boolean)
          .join(" "),
      );

      exams.push({
        id,
        slug,
        title: main.title,
        level: main.level,
        category: main.category,
        grade: main.grade,
        examPeriod: main.examPeriod,
        curriculum: main.curriculum,
        provinceCode: main.provinceCode,
        provinceName: main.provinceName,
        teacherName: main.teacherName,
        sourceName: main.sourceName,
        sourceGroup: main.sourceGroup,
        examCode: main.examCode,
        examSortOrder: main.examSortOrder,
        year: main.year,
        isOfficial: main.isOfficial,
        accessGroup,
        objectKey: main.objectKey,
        answerObjectKey: answerKey,
        audioObjectKey: audioKey,
        hasAnswer: Boolean(answerKey),
        hasAudio: Boolean(audioKey),
        searchText,
      });
    }
  }

  exams.sort((a, b) => a.examSortOrder - b.examSortOrder || a.title.localeCompare(b.title));

  return { exams, ignoredCount, orphanAnswers, orphanAudios };
}
