import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getServerEnv } from "@/lib/env";

let cachedClient: S3Client | null = null;

export function getR2Client(): { client: S3Client; bucket: string } {
  const env = getServerEnv();
  if (!env.r2AccountId || !env.r2AccessKeyId || !env.r2SecretAccessKey || !env.r2Bucket) {
    throw new Error("R2_NOT_CONFIGURED");
  }
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${env.r2AccountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.r2AccessKeyId,
        secretAccessKey: env.r2SecretAccessKey,
      },
    });
  }
  return { client: cachedClient, bucket: env.r2Bucket };
}

export function buildContentDisposition(
  disposition: "inline" | "attachment",
  fileName: string,
): string {
  const safe =
    String(fileName || "tai-lieu")
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\]/g, "_")
      .trim() || "tai-lieu";
  const encoded = encodeURIComponent(fileName || safe).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `${disposition}; filename="${safe}"; filename*=UTF-8''${encoded}`;
}

export function r2ObjectKeyCandidates(objectKey: string): string[] {
  const key = String(objectKey || "").replace(/^\/+/, "").trim();
  if (!key) return [];
  const parts = key.split("/");
  const fileName = parts.pop() || "";
  const folder = parts.join("/");
  const variants = [folder, "vao 10", "Vào 10", "Vao 10", "vao-10", "thpt", "THPT", "ielts", "global success"];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const cand of [key, ...variants.map((v) => [v, fileName].filter(Boolean).join("/"))]) {
    const clean = cand.replace(/^\/+/, "").trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export async function r2ObjectExists(objectKey: string): Promise<boolean> {
  const { client, bucket } = getR2Client();
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
    return true;
  } catch {
    return false;
  }
}

export async function resolveR2ObjectKey(objectKey: string): Promise<string> {
  for (const candidate of r2ObjectKeyCandidates(objectKey)) {
    if (await r2ObjectExists(candidate)) return candidate;
  }
  return "";
}

export async function createR2SignedGetUrl(params: {
  objectKey: string;
  fileName: string;
  disposition: "inline" | "attachment";
  expiresInSeconds?: number;
}): Promise<string> {
  const { client, bucket } = getR2Client();
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: params.objectKey,
    ResponseContentDisposition: buildContentDisposition(params.disposition, params.fileName),
  });
  return getSignedUrl(client, cmd, {
    expiresIn: Math.max(60, Math.min(900, params.expiresInSeconds ?? 300)),
  });
}

export async function createR2SignedPutUrl(params: {
  objectKey: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const { client, bucket } = getR2Client();
  const cmd = new PutObjectCommand({
    Bucket: bucket,
    Key: params.objectKey,
    ContentType: params.contentType,
  });
  return getSignedUrl(client, cmd, {
    expiresIn: Math.max(60, Math.min(900, params.expiresInSeconds ?? 900)),
  });
}

export async function listAllR2Keys(prefix = ""): Promise<string[]> {
  const { client, bucket } = getR2Client();
  const keys: string[] = [];
  let continuationToken: string | undefined;
  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix || undefined,
        ContinuationToken: continuationToken,
      }),
    );
    for (const item of res.Contents || []) {
      if (item.Key && !item.Key.endsWith("/")) keys.push(item.Key);
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);
  return Array.from(new Set(keys)).sort((a, b) => a.localeCompare(b));
}

export async function readR2ObjectBytes(objectKey: string): Promise<Uint8Array> {
  const { client, bucket } = getR2Client();
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
  if (!res.Body) throw new Error("R2_EMPTY_BODY");
  return res.Body.transformToByteArray();
}

export async function putR2ObjectBytes(
  objectKey: string,
  bytes: Uint8Array,
  contentType: string,
  cacheControl?: string,
): Promise<void> {
  const { client, bucket } = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: bytes,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  );
}

export async function deleteR2Object(objectKey: string): Promise<void> {
  const { client, bucket } = getR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}
