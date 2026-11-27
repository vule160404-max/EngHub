import { revalidateTag } from "next/cache";
import { getAdminDb } from "@/lib/firebase/admin";
import { listAllR2Keys } from "./client";
import { RENDERED_PAGE_KEY_RE } from "./page-urls";
import { GroupedExamRecord, groupR2KeysToExams } from "./parser";

export interface SyncR2Summary {
  dryRun: boolean;
  totalR2Keys: number;
  ignoredCount: number;
  syncedCount: number;
  unpublishedCount: number;
  renderedExamsCount: number;
  orphanAnswers: string[];
  orphanAudios: string[];
  byLevel: Record<string, number>;
  previewSample: Array<{
    id: string;
    title: string;
    level: string;
    sourceName: string;
    hasAnswer: boolean;
    hasAudio: boolean;
    objectKey: string;
  }>;
}

export async function runR2Sync(params: {
  prefix?: string;
  dryRun: boolean;
  pruneMissing: boolean;
  actorUid: string;
}): Promise<SyncR2Summary> {
  const cleanPrefix = String(params.prefix || "").replace(/^\/+/, "").trim();
  const keys = await listAllR2Keys(cleanPrefix);
  const grouped = groupR2KeysToExams(keys);

  // Discover pre-rendered WebP page counts from `pages/{examId}/{exam|answer}/p{N}.webp`
  const pageKeys = cleanPrefix ? await listAllR2Keys("pages/") : keys;
  const renderedPagesMap = new Map<string, { examMax: number; answerMax: number }>();
  for (const k of pageKeys) {
    const m = k.match(RENDERED_PAGE_KEY_RE);
    if (!m) continue;
    const [, examId, kind, pageStr] = m;
    const pNum = Number(pageStr);
    if (!Number.isFinite(pNum) || pNum <= 0) continue;
    const entry = renderedPagesMap.get(examId) ?? { examMax: 0, answerMax: 0 };
    if (kind.toLowerCase() === "exam" && pNum > entry.examMax) entry.examMax = pNum;
    if (kind.toLowerCase() === "answer" && pNum > entry.answerMax) entry.answerMax = pNum;
    renderedPagesMap.set(examId, entry);
  }

  const byLevel: Record<string, number> = {};
  for (const exam of grouped.exams) {
    byLevel[exam.level] = (byLevel[exam.level] || 0) + 1;
  }

  let unpublishedCount = 0;

  if (!params.dryRun) {
    const db = getAdminDb();
    const nowMs = Date.now();
    const examsCol = db.collection("exams");

    // Fetch existing exam IDs + preserve custom fields (accessGroup override, viewCount, downloadCount, createdAtMs)
    const existingSnap = await examsCol.get();
    const existingMap = new Map<string, FirebaseFirestore.DocumentData>();
    for (const doc of existingSnap.docs) {
      existingMap.set(doc.id, doc.data());
    }

    const syncedIds = new Set<string>();
    const CHUNK = 400;

    for (let i = 0; i < grouped.exams.length; i += CHUNK) {
      const batch = db.batch();
      const slice = grouped.exams.slice(i, i + CHUNK);
      for (const exam of slice) {
        syncedIds.add(exam.id);
        const prev = existingMap.get(exam.id);
        const discovered = renderedPagesMap.get(exam.id);
        const examPageCount =
          discovered && discovered.examMax > 0
            ? discovered.examMax
            : typeof prev?.examPageCount === "number" && prev.examPageCount > 0
              ? prev.examPageCount
              : null;
        const answerPageCount =
          discovered && discovered.answerMax > 0
            ? discovered.answerMax
            : typeof prev?.answerPageCount === "number" && prev.answerPageCount > 0
              ? prev.answerPageCount
              : null;
        const docRef = examsCol.doc(exam.id);
        batch.set(
          docRef,
          {
            ...exam,
            accessGroup: prev?.accessGroupOverride || "standard",
            viewCount: Number(prev?.viewCount || 0),
            downloadCount: Number(prev?.downloadCount || 0),
            pageCount: prev?.pageCount ?? examPageCount ?? null,
            examPageCount,
            answerPageCount,
            pagesVersion: prev?.pagesVersion ?? (examPageCount ? 1 : null),
            isPublished: true,
            createdAtMs: prev?.createdAtMs ?? nowMs,
            updatedAtMs: nowMs,
          } satisfies GroupedExamRecord & Record<string, unknown>,
          { merge: true },
        );
      }
      await batch.commit();
    }

    if (params.pruneMissing) {
      const toUnpublish: FirebaseFirestore.DocumentReference[] = [];
      for (const doc of existingSnap.docs) {
        const data = doc.data();
        const matchesPrefix = !cleanPrefix || String(data.objectKey || "").startsWith(cleanPrefix);
        if (data.isPublished === true && matchesPrefix && !syncedIds.has(doc.id)) {
          toUnpublish.push(doc.ref);
        }
      }
      for (let i = 0; i < toUnpublish.length; i += CHUNK) {
        const batch = db.batch();
        for (const ref of toUnpublish.slice(i, i + CHUNK)) {
          batch.update(ref, { isPublished: false, updatedAtMs: nowMs });
        }
        await batch.commit();
      }
      unpublishedCount = toUnpublish.length;
    }

    await db.collection("audit_logs").add({
      action: "admin_r2_sync",
      actorUid: params.actorUid,
      prefix: cleanPrefix || null,
      totalR2Keys: keys.length,
      syncedCount: grouped.exams.length,
      unpublishedCount,
      createdAtMs: nowMs,
    });

    revalidateTag("exams-catalog");
  }

  return {
    dryRun: params.dryRun,
    totalR2Keys: keys.length,
    ignoredCount: grouped.ignoredCount,
    syncedCount: grouped.exams.length,
    unpublishedCount,
    renderedExamsCount: Array.from(renderedPagesMap.values()).filter((v) => v.examMax > 0).length,
    orphanAnswers: grouped.orphanAnswers.slice(0, 30),
    orphanAudios: grouped.orphanAudios.slice(0, 30),
    byLevel,
    previewSample: grouped.exams.slice(0, 25).map((e) => ({
      id: e.id,
      title: e.title,
      level: e.level,
      sourceName: e.sourceName,
      hasAnswer: e.hasAnswer,
      hasAudio: e.hasAudio,
      objectKey: e.objectKey,
    })),
  };
}
