/**
 * EngHub R2 WebP CDN Worker
 *
 * Serves ONLY pre-rendered exam/answer WebP pages:
 *   GET/HEAD /pages/{examId}/{exam|answer}/p{N}.webp
 *
 * Security:
 * - Blocks every path outside `/pages/.../*.webp` with 403 BEFORE touching R2,
 *   so raw PDFs and MP3 files in the same bucket (`mvklass-exam-files`) stay private.
 * - Supports ETag / If-None-Match (304 Not Modified) and 1-year immutable browser caching.
 * - Automatically activates Cloudflare Edge Cache (`caches.default`) if bound to a
 *   Custom Domain later, while working cleanly on free `*.workers.dev` today.
 *
 * Required Cloudflare Binding:
 *   R2 Bucket Binding: Variable name = EXAM_BUCKET -> Bucket = mvklass-exam-files
 */

const RENDERED_PAGE_KEY_RE =
  /^pages\/([a-z0-9_-]{8,64})\/(exam|answer)\/p(\d{1,4})\.webp$/i;

const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

function buildBaseHeaders(etag) {
  const headers = new Headers();
  headers.set("Content-Type", "image/webp");
  headers.set("Cache-Control", IMMUTABLE_CACHE_CONTROL);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  if (etag) {
    headers.set("ETag", etag);
  }
  return headers;
}

const worker = {
  async fetch(request, env, ctx) {
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    if (method !== "GET" && method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD, OPTIONS" },
      });
    }

    const url = new URL(request.url);
    const key = url.pathname.replace(/^\/+/, "");

    if (!RENDERED_PAGE_KEY_RE.test(key)) {
      return new Response("Forbidden", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (!env || !env.EXAM_BUCKET) {
      return new Response("R2 binding EXAM_BUCKET is not configured", {
        status: 500,
      });
    }

    // Edge cache lookup (active automatically on Custom Domains; safe no-op on *.workers.dev)
    let edgeCache = null;
    let cacheKey = null;
    if (method === "GET" && typeof caches !== "undefined" && caches.default) {
      try {
        edgeCache = caches.default;
        cacheKey = new Request(url.toString(), { method: "GET" });
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          return cached;
        }
      } catch {
        edgeCache = null;
        cacheKey = null;
      }
    }

    if (method === "HEAD") {
      const headObj = await env.EXAM_BUCKET.head(key);
      if (!headObj) {
        return new Response("Not Found", {
          status: 404,
          headers: { "Cache-Control": "public, max-age=60" },
        });
      }
      const headers = buildBaseHeaders(headObj.httpEtag);
      if (typeof headObj.size === "number") {
        headers.set("Content-Length", String(headObj.size));
      }
      return new Response(null, { status: 200, headers });
    }

    const object = await env.EXAM_BUCKET.get(key, {
      onlyIf: request.headers,
    });

    if (object === null) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "public, max-age=60" },
      });
    }

    const headers = buildBaseHeaders(object.httpEtag);
    if (typeof object.size === "number") {
      headers.set("Content-Length", String(object.size));
    }

    // R2 returns an R2Object without `body` when `onlyIf` (If-None-Match) matches
    if (!("body" in object) || !object.body) {
      return new Response(null, { status: 304, headers });
    }

    const response = new Response(object.body, {
      status: 200,
      headers,
    });

    if (edgeCache && cacheKey && ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(edgeCache.put(cacheKey, response.clone()).catch(() => undefined));
    }

    return response;
  },
};

export default worker;
