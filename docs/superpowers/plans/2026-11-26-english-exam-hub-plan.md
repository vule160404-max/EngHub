# English Exam Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, production-ready Studocu-inspired English Exam Hub web application using Next.js (App Router, TypeScript), Firebase (Google Auth + Cloud Firestore), Cloudflare R2 (`mvklass-exam-files`), and hardened SePay VietQR payment reconciliation.

**Architecture:** Next.js App Router handles both the minimalist Studocu-style UI and all security-sensitive backend API routes (`firebase-admin` token verification, atomic Firestore transactions for 10 free unlocks and SePay payments, `pdf-lib` 3-page preview slicing cached on R2, `@aws-sdk/client-s3` Presigned URLs, and ZIP bundling). Client browsers never mutate quotas, subscriptions, or orders directly—locked down via `firestore.rules` authored by `firestore-rules-author`.

**Tech Stack:** Next.js 16 (App Router, TypeScript), React 19, Tailwind CSS, Lucide Icons, `firebase`, `firebase-admin`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `pdf-lib`, `pdfjs-dist`, `jszip`, `vitest`.

**Spec:** `docs/superpowers/specs/2026-11-26-english-exam-hub-design.md`

## Global Constraints
- Mandatory Google Sign-In before browsing or accessing exam files (`email_verified == true` enforced server-side).
- Free quota: `10` unique exam unlocks (`freeQuotaLimit = 10`); preview limited to first `2-3` pages via server-sliced `previews/{examId}.pdf` without ever leaking original R2 URLs.
- 4 paid tiers exact pricing & durations: `starter_1m` (`49000`, `30d`), `focus_3m` (`79000`, `90d`), `pro_6m` (`129000`, `180d`), `master_1y` (`229000`, `365d`), each unlocking strictly enforced features.
- SePay webhook security: `timingSafeEqual` over `BANK_WEBHOOK_SECRET`, incoming-only (`in`/`credit`), destination account check, `+07:00` local time parsing, deterministic `txnKey` idempotency, exact VND amount match, atomic Firestore Transaction, immutable `audit_logs`.
- Leave undeployed web URL (`APP_ORIGIN`), `BANK_WEBHOOK_SECRET`, and Firebase project secrets blank/placeholder in `.env.example` and `.env.local` (never commit secrets; never expose `example.env.txt` keys in repo or logs).
- R2 Sync must exclude `/online/<id>/images/`, `previews/`, and image extensions; parse all 63 provinces, `VMP*`, `LGH`, `TVHL`, `VIP`, and `global_success` (`Lop 6-12`, `GK1/CK1/GK2/CK2/On tap`).

## Review Focus
- SePay local timestamp (`UTC+7` without offset) causing false `expired` orders when compared against UTC `expiresAt`.
- Duplicate/retried SePay webhook calls or partial/mismatch VND amounts triggering double subscription days or false activation.
- Bank transfer memo stripped of spaces (`ENGHUBPM1A2B3C4D5EG3M`) failing `refCode` extraction.
- Free user preview leaking full PDF via DevTools Network Presigned URL instead of sliced 2-3 page preview.
- Global Success filenames without `vao 10` falling back into `entrance_10` or missing `VMPHCM`/`VMPHP`/`VIP001`/`TVHL 001` real bucket patterns.

---

### Task 1: Project Scaffolding & Core Configuration
**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/layout.tsx`, `src/app/globals.css`, `src/lib/env.ts`, `src/lib/plans.ts`

- [ ] Initialize Next.js TypeScript project structure, install dependencies (`next`, `react`, `react-dom`, `firebase`, `firebase-admin`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `pdf-lib`, `pdfjs-dist`, `jszip`, `lucide-react`, `vitest`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/postcss`), configure `.gitignore` and `.env.example` (leaving undeployed URL and webhook secret blank), and safely initialize `.env.local` from `example.env.txt` R2 keys without echoing secrets.
- [ ] Implement server-authoritative `SUBSCRIPTION_PLANS` (`free`, `starter_1m`, `focus_3m`, `pro_6m`, `master_1y`) and `getPlanCapabilities()` in `src/lib/plans.ts`.

### Task 2: R2 Filename Parser & 63-Province / Global Success Engine (TDD)
**Files:**
- Create: `src/lib/r2/provinces.ts`, `src/lib/r2/parser.ts`, `src/lib/r2/parser.test.ts`

- [ ] Write Vitest specs covering all real R2 patterns (`CT`, `HN`, `HP`, `NB`, `TPHCM`, `VMPHN/NA/NB/PT/TH/HCM/HP`, `LGH001`, `TVHL 001`, `VIP001`), image/`online/`/`previews/` exclusions, answer/audio grouping, mojibake repair, and `Global Success` (`Lop 6-12`, `GK1/CK1/GK2/CK2/On tap`).
- [ ] Implement `provinces.ts` (all 63 provinces + sources) and `parser.ts` until all tests pass.

### Task 3: Cloudflare R2 Client, Presigner & Secure Preview Slicer
**Files:**
- Create: `src/lib/r2/client.ts`, `src/lib/r2/preview.ts`, `src/lib/r2/sync.ts`

- [ ] Implement S3-compatible R2 client (`mvklass-exam-files`), `createR2SignedGetUrl` (with `inline` vs `attachment`), `createR2SignedPutUrl` (`.pdf` max 50MB, `.mp3/.m4a` max 100MB), `resolveR2ObjectKey` with `r2ObjectKeyCandidates`, and `slicePreviewPdf` (`pdf-lib` extracting pages `1..3` and lazy-caching to `previews/{examId}.pdf`).
- [ ] Run a dry-run verification script against the real 951 keys in `mvklass-exam-files` to verify 100% classification accuracy.

### Task 4: Firebase Admin/Client Setup, Entitlements & SePay Security Engine (TDD)
**Files:**
- Create: `src/lib/firebase/client.ts`, `src/lib/firebase/admin.ts`, `src/lib/auth/server.ts`, `src/lib/entitlements.ts`, `src/lib/entitlements.test.ts`, `src/lib/payments/sepay.ts`, `src/lib/payments/sepay.test.ts`

- [ ] Write unit tests for `entitlements.ts` (10 unique unlocks, daily limits, tier feature gates, subscription stacking math) and `sepay.ts` (constant-time signature verification, `UTC+7` date normalization, `PM<10hex>` memo extraction with/without spaces, deterministic txn ID fallback, destination account validation, exact VND amount check).
- [ ] Implement `firebase/client.ts`, `firebase/admin.ts`, `auth/server.ts`, `entitlements.ts`, and `payments/sepay.ts` until all tests pass.

### Task 5: Backend API Routes & Firestore Security Rules (`firestore-rules-author`)
**Files:**
- Create: `src/app/api/auth/bootstrap/route.ts`, `src/app/api/exams/route.ts`, `src/app/api/exams/[id]/preview/route.ts`, `src/app/api/exams/[id]/access/route.ts`, `src/app/api/exams/bundle/route.ts`, `src/app/api/payments/checkout/route.ts`, `src/app/api/payments/recheck/route.ts`, `src/app/api/webhooks/sepay/route.ts`, `src/app/api/library/route.ts`, `src/app/api/requests/route.ts`, `src/app/api/admin/r2/sync/route.ts`, `src/app/api/admin/r2/upload-url/route.ts`, `src/app/api/admin/orders/route.ts`, `src/app/api/admin/users/route.ts`
- Delegate: `firestore.rules`, `firestore.indexes.json`

- [ ] Implement all Next.js App Router API routes with strict Firebase ID Token verification, CORS origin guard, Firestore Transactions for quota & SePay settlement, and immutable `audit_logs`.
- [ ] Invoke `firestore-rules-author` subagent to design and harden `firestore.rules` matching the exact schema and queries.

### Task 6: Studocu-Style Clean UI, PDF Viewer, Pricing & Admin Console
**Files:**
- Create: `src/components/AuthGate.tsx`, `src/components/Navbar.tsx`, `src/components/Sidebar.tsx`, `src/components/ExamCard.tsx`, `src/components/PdfViewer.tsx`, `src/components/AudioBar.tsx`, `src/app/login/page.tsx`, `src/app/page.tsx`, `src/app/doc/[slug]/page.tsx`, `src/app/pricing/page.tsx`, `src/app/library/page.tsx`, `src/app/admin/page.tsx`

- [ ] Build clean, uncluttered Studocu-inspired UI (`#FFFFFF` / `#F7F8FA`, `#2563EB` cobalt accent), mandatory Google login portal, 4-tab exam browser (`Thi vào 10`, `THPT Quốc Gia`, `Global Success 6–12`, `Chuyên đề/IELTS`), document reader with locked 3-page preview overlay + inline/download gating + Pro Split-View + Audio player + ZIP bundle downloader, 4-tier pricing + live SePay QR checkout polling, and Admin R2 upload/sync/order reconciliation console.

### Task 7: Full Verification
- [ ] Run `npx vitest run`, `npx tsc --noEmit`, `npm run build`, R2 live dry-run sync check, and smoke-verify local server routes.
