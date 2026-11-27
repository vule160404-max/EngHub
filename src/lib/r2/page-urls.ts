export const RENDERED_PAGE_KEY_RE =
  /^pages\/([a-z0-9_-]{8,64})\/(exam|answer)\/p(\d{1,4})\.webp$/i;

export function getPublicR2CdnBase(): string {
  return (process.env.NEXT_PUBLIC_R2_CDN_URL || "")
    .trim()
    .replace(/\/+$/, "");
}

export function buildRenderedPageKey(
  examId: string,
  kind: "exam" | "answer",
  pageNum: number,
): string {
  const safeId = String(examId || "").replace(/[^a-z0-9_-]/gi, "");
  return `pages/${safeId}/${kind}/p${pageNum}.webp`;
}

/**
 * Resolves the browser URL for a pre-rendered WebP exam/answer page.
 * - Option B (when NEXT_PUBLIC_R2_CDN_URL is set, e.g. https://cdn.tenmien.vn):
 *   points directly to Cloudflare Custom Domain CDN with 1-year edge caching (0 Vercel hits, ~0 R2 ops).
 * - Fallback (before Custom Domain is linked):
 *   routes via /api/pages/[...key] which caches at Vercel Edge (s-maxage=31536000, immutable).
 */
export function buildRenderedPageUrl(
  examId: string,
  kind: "exam" | "answer",
  pageNum: number,
  pagesVersion?: number | null,
): string {
  const key = buildRenderedPageKey(examId, kind, pageNum);
  const cdnBase = getPublicR2CdnBase();
  const revSuffix = pagesVersion && pagesVersion > 1 ? `?v=${pagesVersion}` : "";
  if (cdnBase) {
    return `${cdnBase}/${key}${revSuffix}`;
  }
  return `/api/pages/${key}${revSuffix}`;
}
