"use client";

export interface RenderedBrowserPage {
  pageNum: number;
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Renders a PDF File in the Admin's browser using pdfjs-dist, trims excess empty
 * top/bottom whitespace while preserving left/right alignment, and encodes WebP blobs.
 * Works on Vercel serverless with zero server-side native PDF binaries.
 */
export async function renderPdfFileToWebpPages(
  file: File,
  options?: { targetWidth?: number; quality?: number; onProgress?: (done: number, total: number) => void },
): Promise<RenderedBrowserPage[]> {
  const targetWidth = options?.targetWidth ?? 1280;
  const quality = options?.quality ?? 0.84;

  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const results: RenderedBrowserPage[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = Math.min(3.0, Math.max(1.5, targetWidth / Math.max(1, baseVp.width)));
    const viewport = page.getViewport({ scale });

    const rawCanvas = document.createElement("canvas");
    rawCanvas.width = Math.floor(viewport.width);
    rawCanvas.height = Math.floor(viewport.height);
    const rawCtx = rawCanvas.getContext("2d", { willReadFrequently: true });
    if (!rawCtx) continue;

    rawCtx.fillStyle = "#ffffff";
    rawCtx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
    await page.render({ canvasContext: rawCtx, viewport }).promise;

    // Auto-trim top & bottom blank whitespace (threshold < 247 luminance)
    const { width, height } = rawCanvas;
    const imgData = rawCtx.getImageData(0, 0, width, height).data;

    let minY = height;
    let maxY = -1;
    // Sample every 2nd column horizontally for fast vertical scan
    for (let y = 0; y < height; y += 1) {
      const rowOffset = y * width * 4;
      let rowHasInk = false;
      for (let x = 0; x < width; x += 2) {
        const i = rowOffset + x * 4;
        if (imgData[i] < 247 || imgData[i + 1] < 247 || imgData[i + 2] < 247) {
          rowHasInk = true;
          break;
        }
      }
      if (rowHasInk) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    if (maxY < minY) {
      // Blank page — skip unless document has no non-blank pages
      if (pdf.numPages === 1) {
        minY = 0;
        maxY = height - 1;
      } else {
        options?.onProgress?.(pageNum, pdf.numPages);
        continue;
      }
    }

    const padY = 18;
    const cropTop = Math.max(0, minY - padY);
    const cropBottom = Math.min(height, maxY + 1 + padY);
    const cropH = Math.max(1, cropBottom - cropTop);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = width;
    outCanvas.height = cropH;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) continue;
    outCtx.drawImage(rawCanvas, 0, cropTop, width, cropH, 0, 0, width, cropH);

    const blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob((b) => resolve(b), "image/webp", quality),
    );

    if (blob) {
      results.push({
        pageNum: results.length + 1,
        blob,
        width,
        height: cropH,
      });
    }
    options?.onProgress?.(pageNum, pdf.numPages);
  }

  return results;
}
