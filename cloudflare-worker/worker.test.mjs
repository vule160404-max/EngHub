import { describe, it } from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

function createMockBucket(objects = {}) {
  const calls = { get: [], head: [] };
  return {
    calls,
    async get(key, options) {
      calls.get.push(key);
      const entry = objects[key];
      if (!entry) return null;
      const inm = options?.onlyIf?.get?.("if-none-match");
      if (inm && inm === entry.httpEtag) {
        return { httpEtag: entry.httpEtag, size: entry.size };
      }
      return {
        httpEtag: entry.httpEtag,
        size: entry.size,
        body: entry.body,
      };
    },
    async head(key) {
      calls.head.push(key);
      const entry = objects[key];
      if (!entry) return null;
      return { httpEtag: entry.httpEtag, size: entry.size };
    },
  };
}

describe("EngHub Cloudflare R2 WebP Worker", () => {
  const sampleKey = "pages/5f5dc03a2e3d7179e69c923c/exam/p1.webp";
  const answerKey = "pages/5f5dc03a2e3d7179e69c923c/answer/p2.webp";

  it("serves valid WebP exam page with 1-year immutable cache headers", async () => {
    const bucket = createMockBucket({
      [sampleKey]: { httpEtag: '"etag-1"', size: 12, body: "webp-content" },
    });
    const res = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${sampleKey}`),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/webp");
    assert.equal(res.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(res.headers.get("etag"), '"etag-1"');
    assert.equal(await res.text(), "webp-content");
  });

  it("strips version query string (?v=2) when reading from R2", async () => {
    const bucket = createMockBucket({
      [answerKey]: { httpEtag: '"etag-2"', size: 6, body: "ans-p2" },
    });
    const res = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${answerKey}?v=2`),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(res.status, 200);
    assert.deepEqual(bucket.calls.get, [answerKey]);
  });

  it("returns 304 Not Modified when If-None-Match matches ETag", async () => {
    const bucket = createMockBucket({
      [sampleKey]: { httpEtag: '"etag-1"', size: 12, body: "webp-content" },
    });
    const res = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${sampleKey}`, {
        headers: { "If-None-Match": '"etag-1"' },
      }),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(res.status, 304);
  });

  it("handles HEAD requests via bucket.head without downloading body", async () => {
    const bucket = createMockBucket({
      [sampleKey]: { httpEtag: '"etag-1"', size: 123292, body: "webp-content" },
    });
    const res = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${sampleKey}`, { method: "HEAD" }),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-length"), "123292");
    assert.deepEqual(bucket.calls.head, [sampleKey]);
    assert.equal(bucket.calls.get.length, 0);
  });

  it("blocks raw PDFs, MP3s, root, and traversal paths with 403 before touching R2", async () => {
    const bucket = createMockBucket({});
    const blockedUrls = [
      "https://enghub-pages.demo.workers.dev/",
      "https://enghub-pages.demo.workers.dev/vao%2010/de-ha-noi.pdf",
      "https://enghub-pages.demo.workers.dev/thpt/audio.mp3",
      "https://enghub-pages.demo.workers.dev/pages/../vao%2010/de.pdf",
      "https://enghub-pages.demo.workers.dev/pages/5f5dc03a2e3d7179e69c923c/exam/p1.pdf",
    ];
    for (const url of blockedUrls) {
      const res = await worker.fetch(
        new Request(url),
        { EXAM_BUCKET: bucket },
        { waitUntil() {} },
      );
      assert.equal(res.status, 403);
    }
    assert.equal(bucket.calls.get.length, 0);
    assert.equal(bucket.calls.head.length, 0);
  });

  it("rejects non-GET/HEAD/OPTIONS methods with 405 and missing pages with 404", async () => {
    const bucket = createMockBucket({});
    const postRes = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${sampleKey}`, { method: "POST" }),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(postRes.status, 405);

    const notFoundRes = await worker.fetch(
      new Request(`https://enghub-pages.demo.workers.dev/${sampleKey}`),
      { EXAM_BUCKET: bucket },
      { waitUntil() {} },
    );
    assert.equal(notFoundRes.status, 404);
  });
});
