#!/usr/bin/env python3
"""
Batch-converts all published EngHub PDFs (exam + answer) on Cloudflare R2 into
trimmed, crisp WebP page images (`pages/{examId}/{exam|answer}/p{N}.webp`)
with `Cache-Control: public, max-age=31536000, immutable` for Option B
(R2 + Cloudflare Custom Domain CDN) + VietJack-style inline reading.

Usage:
  python scripts/render-pdf-pages.py --limit 5           # Test 5 sample exams first
  python scripts/render-pdf-pages.py --workers 8         # Convert full R2 library (resumable)
  python scripts/render-pdf-pages.py --force --limit 5   # Re-render even if already rendered
"""

import argparse
import concurrent.futures
import io
import os
import re
import sys
import threading
import time
from pathlib import Path

import boto3
from botocore.config import Config
import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1.base_query import FieldFilter
import pymupdf
from PIL import Image

CACHE_CONTROL_IMMUTABLE = "public, max-age=31536000, immutable"
THREAD_LOCAL = threading.local()


def load_env_local(env_path: Path) -> None:
    if not env_path.exists():
        raise FileNotFoundError(f"Missing {env_path}")
    for line in env_path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\s*([^#=\s]+)\s*=(.*)$", line)
        if not m:
            continue
        key, val = m.group(1), m.group(2).strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        os.environ.setdefault(key, val)


def get_r2_client():
    client = getattr(THREAD_LOCAL, "r2_client", None)
    if client is None:
        account_id = os.environ["R2_ACCOUNT_ID"].strip()
        client = boto3.client(
            "s3",
            endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"].strip(),
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"].strip(),
            region_name="auto",
            config=Config(
                signature_version="s3v4",
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
                retries={"max_attempts": 4, "mode": "standard"},
                s3={"addressing_style": "path"},
            ),
        )
        THREAD_LOCAL.r2_client = client
    return client


def trim_vertical_whitespace(img: Image.Image, pad_y: int = 18, bg_threshold: int = 247) -> Image.Image | None:
    """
    Trims excess blank top and bottom whitespace while keeping horizontal alignment intact
    so stitched pages flow like one continuous VietJack document without horizontal jitter.
    Returns None if the page is completely blank.
    """
    if img.mode != "RGB":
        img = img.convert("RGB")
    gray = img.convert("L")
    # Mask pixels darker than near-white background
    mask = gray.point(lambda p: 255 if p < bg_threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return None
    _, top, _, bottom = bbox
    # Ignore tiny 1-2px scan specks alone if almost empty, still keep anything real
    w, h = img.size
    crop_top = max(0, top - pad_y)
    crop_bottom = min(h, bottom + pad_y)
    if crop_bottom <= crop_top:
        return img
    return img.crop((0, crop_top, w, crop_bottom))


def render_pdf_bytes_to_webp_pages(pdf_bytes: bytes, target_width: int = 1280, quality: int = 84) -> list[bytes]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    webp_pages: list[bytes] = []
    try:
        for page in doc:
            rect = page.rect
            page_w = max(1.0, float(rect.width))
            scale = min(3.0, max(1.6, target_width / page_w))
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            trimmed = trim_vertical_whitespace(img)
            if trimmed is None:
                continue
            buf = io.BytesIO()
            trimmed.save(buf, format="WEBP", quality=quality, method=4)
            webp_pages.append(buf.getvalue())
    finally:
        doc.close()

    # Fallback: if all pages looked blank to threshold, render page 1 untrimmed so exam isn't empty
    if not webp_pages:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        try:
            if len(doc) > 0:
                page = doc[0]
                scale = min(2.5, max(1.5, target_width / max(1.0, float(page.rect.width))))
                pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                buf = io.BytesIO()
                img.save(buf, format="WEBP", quality=quality, method=4)
                webp_pages.append(buf.getvalue())
        finally:
            doc.close()

    return webp_pages


def process_single_exam(
    bucket: str,
    exam: dict,
    force: bool,
    target_width: int,
    quality: int,
    local_out_dir: Path | None = None,
) -> dict:
    exam_id = exam["id"]
    obj_key = exam.get("objectKey") or ""
    ans_key = exam.get("answerObjectKey") or ""
    cur_exam_pages = int(exam.get("examPageCount") or 0)
    cur_ans_pages = int(exam.get("answerPageCount") or 0)

    need_exam = bool(obj_key) and (force or cur_exam_pages <= 0 or local_out_dir is not None)
    need_ans = bool(ans_key) and (force or cur_ans_pages <= 0 or local_out_dir is not None)

    if not need_exam and not need_ans:
        return {"id": exam_id, "skipped": True, "examPages": cur_exam_pages, "answerPages": cur_ans_pages}

    r2 = get_r2_client()
    new_exam_count = cur_exam_pages
    new_ans_count = cur_ans_pages
    uploaded_bytes = 0

    for kind, key in [("exam", obj_key if need_exam else ""), ("answer", ans_key if need_ans else "")]:
        if not key:
            continue
        resp = r2.get_object(Bucket=bucket, Key=key)
        pdf_bytes = resp["Body"].read()
        pages = render_pdf_bytes_to_webp_pages(pdf_bytes, target_width=target_width, quality=quality)
        for idx, page_bytes in enumerate(pages, start=1):
            out_key = f"pages/{exam_id}/{kind}/p{idx}.webp"
            if local_out_dir is not None:
                dest = local_out_dir / out_key
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(page_bytes)
            else:
                r2.put_object(
                    Bucket=bucket,
                    Key=out_key,
                    Body=page_bytes,
                    ContentType="image/webp",
                    CacheControl=CACHE_CONTROL_IMMUTABLE,
                )
            uploaded_bytes += len(page_bytes)
        if kind == "exam":
            new_exam_count = len(pages)
        else:
            new_ans_count = len(pages)

    return {
        "id": exam_id,
        "title": exam.get("title", exam_id),
        "skipped": False,
        "examPages": new_exam_count,
        "answerPages": new_ans_count,
        "uploadedKB": round(uploaded_bytes / 1024, 1),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Render EngHub R2 PDFs to trimmed WebP pages")
    parser.add_argument("--limit", type=int, default=0, help="Max exams to convert (0 = all pending)")
    parser.add_argument("--workers", type=int, default=8, help="Concurrent worker threads")
    parser.add_argument("--width", type=int, default=1280, help="Target page pixel width")
    parser.add_argument("--quality", type=int, default=84, help="WebP quality (1-100)")
    parser.add_argument("--force", action="store_true", help="Re-render already converted exams")
    parser.add_argument("--exam-id", type=str, default="", help="Only render one specific examId")
    parser.add_argument(
        "--local-dir",
        type=str,
        default="",
        help="Optional local directory to export WebP tree instead of uploading to R2",
    )
    args = parser.parse_args()
    local_out_dir = Path(args.local_dir).resolve() if args.local_dir else None

    root = Path(__file__).resolve().parent.parent
    load_env_local(root / ".env.local")

    bucket = os.environ.get("R2_BUCKET", "mvklass-exam-files").strip() or "mvklass-exam-files"

    if not firebase_admin._apps:
        cred = credentials.Certificate(
            {
                "type": "service_account",
                "project_id": os.environ["FIREBASE_PROJECT_ID"].strip(),
                "client_email": os.environ["FIREBASE_CLIENT_EMAIL"].strip(),
                "private_key": os.environ["FIREBASE_PRIVATE_KEY"].replace("\\n", "\n").strip(),
                "token_uri": "https://oauth2.googleapis.com/token",
            }
        )
        firebase_admin.initialize_app(cred)

    db = firestore.client()
    exams_col = db.collection("exams")

    if args.exam_id:
        snap = exams_col.document(args.exam_id).get()
        docs = [snap] if snap.exists else []
    else:
        docs = list(exams_col.where(filter=FieldFilter("isPublished", "==", True)).stream())

    candidates = []
    for doc in docs:
        d = doc.to_dict() or {}
        d["id"] = doc.id
        cur_e = int(d.get("examPageCount") or 0)
        cur_a = int(d.get("answerPageCount") or 0)
        has_ans = bool(d.get("answerObjectKey"))
        if not args.force and cur_e > 0 and (not has_ans or cur_a > 0):
            continue
        candidates.append(d)

    # Sort deterministically by examSortOrder so top exams convert first
    candidates.sort(key=lambda x: (int(x.get("examSortOrder") or 9999999), str(x.get("title") or "")))
    if args.limit > 0:
        candidates = candidates[: args.limit]

    print(f"Found {len(candidates)} pending exams to convert (force={args.force}, workers={args.workers}).", flush=True)
    if not candidates:
        return 0

    t0 = time.time()
    done_count = 0
    error_count = 0
    total_kb = 0.0

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        future_map = {
            pool.submit(
                process_single_exam,
                bucket,
                ex,
                args.force,
                args.width,
                args.quality,
                local_out_dir,
            ): ex
            for ex in candidates
        }
        for future in concurrent.futures.as_completed(future_map):
            ex = future_map[future]
            try:
                res = future.result()
                done_count += 1
                if not res.get("skipped"):
                    if local_out_dir is None:
                        now_ms = int(time.time() * 1000)
                        exams_col.document(res["id"]).update(
                            {
                                "examPageCount": res["examPages"],
                                "answerPageCount": res["answerPages"] if res["answerPages"] > 0 else None,
                                "pageCount": res["examPages"],
                                "pagesVersion": 1,
                                "pagesRenderedAtMs": now_ms,
                            }
                        )
                    total_kb += float(res.get("uploadedKB") or 0)
                    if len(candidates) <= 15 or done_count % 10 == 0 or done_count == len(candidates):
                        elapsed = time.time() - t0
                        print(
                            f"[{done_count}/{len(candidates)}] {res['id']} "
                            f"exam={res['examPages']}p ans={res['answerPages']}p "
                            f"({res['uploadedKB']} KB, total {round(total_kb/1024, 2)} MB, {elapsed:.1f}s) "
                            f"- {res.get('title', '')}",
                            flush=True,
                        )
            except Exception as exc:
                error_count += 1
                print(f"[ERROR] {ex['id']} ({ex.get('objectKey')}): {exc}", file=sys.stderr, flush=True)

    elapsed = time.time() - t0
    print(
        f"Finished: converted={done_count}, errors={error_count}, "
        f"totalUploadedMB={round(total_kb / 1024, 2)}, elapsed={elapsed:.1f}s",
        flush=True,
    )
    return 1 if error_count > 0 and done_count == 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
