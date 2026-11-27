import { NextRequest, NextResponse } from "next/server";
import { readR2ObjectBytes } from "@/lib/r2/client";
import { RENDERED_PAGE_KEY_RE } from "@/lib/r2/page-urls";

/**
 * Edge-cached fallback endpoint for rendered WebP pages (used only when
 * NEXT_PUBLIC_R2_CDN_URL is not configured yet). Restricts keys strictly
 * to `pages/{examId}/{exam|answer}/p{N}.webp` and sets 1-year immutable caching.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const objectKey = Array.isArray(path) ? path.join("/") : "";
  if (!RENDERED_PAGE_KEY_RE.test(objectKey)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    const bytes = await readR2ObjectBytes(objectKey);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not Found", { status: 404 });
  }
}
