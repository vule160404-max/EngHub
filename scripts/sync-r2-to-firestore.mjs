import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const require = createRequire(import.meta.url);
const ts = require("typescript");

// Load .env.local without extra deps
const envLines = fs.readFileSync(path.resolve(".env.local"), "utf8").split(/\r?\n/);
for (const line of envLines) {
  const m = line.match(/^\s*([^#=\s]+)\s*=(.*)$/);
  if (!m) continue;
  let val = m[2].trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  process.env[m[1]] = val;
}

// Transpile exact src/lib/r2/provinces.ts and parser.ts in memory/temp
const tmpDir = path.resolve(".next/sync-tmp");
fs.mkdirSync(tmpDir, { recursive: true });
for (const file of ["provinces.ts", "parser.ts"]) {
  const src = fs.readFileSync(path.resolve("src/lib/r2", file), "utf8");
  let js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  if (file === "parser.ts") js = js.replace("./provinces", "./provinces.cjs");
  fs.writeFileSync(path.join(tmpDir, file.replace(".ts", ".cjs")), js, "utf8");
}
const { groupR2KeysToExams } = require(path.join(tmpDir, "parser.cjs"));

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const bucket = process.env.R2_BUCKET || "mvklass-exam-files";
const keys = [];
let continuationToken;
do {
  const res = await r2.send(
    new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: continuationToken }),
  );
  for (const item of res.Contents || []) {
    if (item.Key && !item.Key.endsWith("/")) keys.push(item.Key);
  }
  continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
} while (continuationToken);

const grouped = groupR2KeysToExams(keys);

const renderedPagesMap = new Map();
for (const k of keys) {
  const m = k.match(/^pages\/([a-z0-9_-]{8,64})\/(exam|answer)\/p(\d{1,4})\.webp$/i);
  if (!m) continue;
  const [, examId, kind, pageStr] = m;
  const pNum = Number(pageStr);
  const entry = renderedPagesMap.get(examId) || { examMax: 0, answerMax: 0 };
  if (kind.toLowerCase() === "exam" && pNum > entry.examMax) entry.examMax = pNum;
  if (kind.toLowerCase() === "answer" && pNum > entry.answerMax) entry.answerMax = pNum;
  renderedPagesMap.set(examId, entry);
}

if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    }),
    projectId: process.env.FIREBASE_PROJECT_ID,
  });
}

const db = getFirestore();
const nowMs = Date.now();
const examsCol = db.collection("exams");
const CHUNK = 400;

for (let i = 0; i < grouped.exams.length; i += CHUNK) {
  const batch = db.batch();
  for (const exam of grouped.exams.slice(i, i + CHUNK)) {
    const rendered = renderedPagesMap.get(exam.id);
    const examPageCount = rendered && rendered.examMax > 0 ? rendered.examMax : null;
    const answerPageCount = rendered && rendered.answerMax > 0 ? rendered.answerMax : null;
    batch.set(
      examsCol.doc(exam.id),
      {
        ...exam,
        accessGroup: "standard",
        viewCount: 0,
        downloadCount: 0,
        pageCount: examPageCount,
        examPageCount,
        answerPageCount,
        pagesVersion: examPageCount ? 1 : null,
        isPublished: true,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      },
      { merge: true },
    );
  }
  await batch.commit();
}

await db.collection("audit_logs").add({
  action: "cli_initial_r2_sync",
  actorUid: "system:cli",
  totalR2Keys: keys.length,
  syncedCount: grouped.exams.length,
  ignoredCount: grouped.ignoredCount,
  createdAtMs: nowMs,
});

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(
  JSON.stringify({
    ok: true,
    totalR2Keys: keys.length,
    ignoredCount: grouped.ignoredCount,
    syncedExams: grouped.exams.length,
    orphanAnswers: grouped.orphanAnswers.length,
  }),
);
