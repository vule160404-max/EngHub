import { PDFDocument } from "pdf-lib";
import { putR2ObjectBytes, r2ObjectExists, readR2ObjectBytes } from "./client";

const PREVIEW_PAGE_LIMIT = 3;

export interface PreviewPdfResult {
  bytes: Uint8Array;
  totalPages: number;
  previewPages: number;
}

/**
 * Serves a strictly truncated PDF (first 3 pages max) for locked free previews.
 * Lazy-caches the sliced PDF under previews/{examId}.pdf on R2 so the original
 * Presigned URL is never exposed to un-unlocked free browsers.
 */
export async function getOrCreatePreviewPdf(
  examId: string,
  sourceObjectKey: string,
): Promise<PreviewPdfResult> {
  const previewKey = `previews/${examId}.pdf`;
  const hasCached = await r2ObjectExists(previewKey);

  if (hasCached) {
    const cachedBytes = await readR2ObjectBytes(previewKey);
    const cachedDoc = await PDFDocument.load(cachedBytes, { ignoreEncryption: true });
    return {
      bytes: cachedBytes,
      totalPages: cachedDoc.getPageCount(), // fallback; UI reads exact exam.pageCount when known
      previewPages: cachedDoc.getPageCount(),
    };
  }

  const originalBytes = await readR2ObjectBytes(sourceObjectKey);
  const srcDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const count = Math.min(PREVIEW_PAGE_LIMIT, Math.max(1, totalPages));

  const outDoc = await PDFDocument.create();
  const pageIndices = Array.from({ length: count }, (_, i) => i);
  const copied = await outDoc.copyPages(srcDoc, pageIndices);
  for (const page of copied) {
    outDoc.addPage(page);
  }
  const previewBytes = await outDoc.save();

  // Best-effort cache write to R2; failure should not block serving the preview.
  putR2ObjectBytes(previewKey, previewBytes, "application/pdf").catch(() => undefined);

  return {
    bytes: previewBytes,
    totalPages,
    previewPages: count,
  };
}
