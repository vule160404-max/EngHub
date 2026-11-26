# Design Spec: Nền Tảng Kho Đề Tiếng Anh (Firebase + SePay + R2 + Studocu UI)

**Ngày cập nhật:** 2026-11-26  
**Trạng thái:** Đã duyệt triển khai (kết nối R2 thật đã xác minh; chờ URL web & Firebase/SePay secret khi deploy)  
**Phạm vi:** Di chuyển hoàn toàn từ Supabase sang Firebase; tích hợp thanh toán SePay VietQR bảo mật cao; kết nối Cloudflare R2 (`mvklass-exam-files`); bỏ hoàn toàn phần làm bài Online; giao diện Studocu tối giản, dễ dùng.

---

## 1. Mục tiêu & Phạm vi sản phẩm

Xây dựng website lưu trữ, tìm kiếm, xem trực tiếp và tải tài liệu ôn thi Tiếng Anh chuyên nghiệp theo phong cách **Studocu** (sáng, tối giản, dễ thao tác), gồm 3 trụ cột nội dung chính:

1. **Đề thi vào 10** (đủ 63 tỉnh/thành phố, đề chính thức, nguồn thầy/cô như Vũ Mai Phương, Lời Giải Hay, Sưu tầm).
2. **Đề thi THPT Quốc Gia** (đề minh họa, đề sở/trường, bộ đề luyện thi theo năm).
3. **Đề kiểm tra & ôn tập chương trình Global Success (Lớp 6 – 12):** Giữa kỳ 1 (`GK1`), Cuối kỳ 1 (`CK1`), Giữa kỳ 2 (`GK2`), Cuối kỳ 2 (`CK2`) và Đề ôn tập / Đề cương.
4. *(Kế thừa kho R2 cũ)* **Chuyên đề ôn tập (`topic`)** và **IELTS (`ielts`)** nếu có sẵn trong bucket.

### Ràng buộc phạm vi (Non-Goals)
- **Bỏ hoàn toàn tính năng làm bài thi Online** (`exam-online`, `eng10-online-exam.js`, bảng `exam_online_exams`, `exam_online_assets`).
- **Lọc sạch tài nguyên rác từ hệ thống cũ:** Khi đồng bộ R2, hệ thống **bắt buộc bỏ qua** toàn bộ prefix `/online/<id>/images/`, `previews/`, và mọi định dạng ảnh (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`, `.bmp`, `.ico`) để không hiển thị nhầm ảnh minh họa câu hỏi cũ thành đề PDF.

---

## 2. Kết quả phân tích `KHO-DE-MIGRATION-PACKAGE` & Bảng ánh xạ sang Firebase

### 2.1. Ánh xạ thành phần từ Supabase cũ sang hệ thống mới

| Thành phần hệ thống cũ (Supabase) | Thành phần mới (Next.js + Firebase + R2) | Thay đổi & Nâng cấp chính |
| :--- | :--- | :--- |
| Supabase Auth | **Firebase Authentication (Google Sign-In)** | Bắt buộc đăng nhập Google trước khi vào kho; xác thực `email_verified == true`. |
| `profiles`, `portal_premium_entitlements`, `portal_account_audit` | Firestore `users/{uid}` + `audit_logs/{logId}` | Hợp nhất gói trả phí vào `users/{uid}.subscription` (4 bậc thời hạn); bỏ `portal_plan` cũ gây xung đột (`088`). |
| `portal_premium_products` (bán lẻ từng nhóm `entrance_10` 69k / `university` 49k) | Server constant `SUBSCRIPTION_PLANS` (4 gói toàn kho theo thời hạn) | Mở khóa toàn bộ kho (Vào 10 + THPT + Global Success + IELTS) theo 4 gói **49k / 79k / 129k / 229k** với quyền lợi phân tầng. |
| `portal_premium_orders`, `bank_transactions`, `bank_webhook_events` | Firestore `orders/{refCode}`, `bank_transactions/{txnKey}`, `bank_webhook_events/{eventId}` | Dùng `refCode` (`PM...`) làm khóa giao dịch nguyên tử `O(1)` trong Firestore Transaction. |
| `exam_download_daily_credits` (`085`) | `users/{uid}/unlocked_exams/{examId}` + `users/{uid}.dailyDownloadTracker` | User Free có **10 lượt mở khóa đề duy nhất** trọn đời ban đầu; User trả phí có trần fair-use theo ngày. |
| 6 Edge Functions (`exam-*`, `portal-premium-checkout`, `bank-webhook`) | **Next.js App Router API Routes** (Node.js runtime) + `firebase-admin` | Loại bỏ CORS `*`, tập trung xác thực Firebase ID Token + ký Presigned URL R2 + SePay webhook ở một codebase duy nhất. |

### 2.2. Các lỗ hổng & thiếu sót ở code cũ đã phát hiện và khắc phục triệt để

1. **Chống mất tính bất biến (Idempotency) trong `bank-webhook`:**
   - *Lỗi cũ:* `bank-webhook/index.ts` dùng fallback `|| crypto.randomUUID()` nếu thiếu mã giao dịch từ webhook — nếu cùng 1 webhook gửi lại mà thiếu ID chuẩn, nó sẽ tạo bản ghi mới.
   - *Khắc phục mới:* Yêu cầu ID giao dịch từ SePay (`id` / `referenceCode` / `transactionId`); nếu thiếu, băm SHA-256 cố định từ `(provider, occurredAt, amountVnd, transferContent, payerAccount)` làm document ID `sepay_<key>` để **không bao giờ cộng dồn gói 2 lần** cho cùng một giao dịch.
2. **Kiểm tra tài khoản nhận tiền & chiều giao dịch:**
   - *Lỗi cũ:* `bank-webhook/index.ts` chỉ check `transferType` (`in`), chưa đối chiếu số tài khoản nhận tiền nếu payload có gửi kèm.
   - *Khắc phục mới:* Nếu payload chứa `accountNumber` hoặc `subAccount`, bắt buộc khớp với `SEPAY_QR_ACC` cấu hình trong biến môi trường server; mọi giao dịch ra (`out`/`debit`) bị bỏ qua an toàn.
3. **Lỗi múi giờ địa phương `UTC+7` của SePay (bài học từ SQL `082`):**
   - *Lỗi cũ:* SePay gửi `transactionDate` dạng giờ Việt Nam không kèm múi giờ (`YYYY-MM-DD HH:mm:ss`), từng gây sai lệch +7 tiếng khiến đơn hợp lệ bị đánh dấu `expired`.
   - *Khắc phục mới:* Mọi chuỗi ngày giờ không có offset từ SePay được chuẩn hóa cứng sang `+07:00` (`Asia/Ho_Chi_Minh`) ngay khi nhận webhook; giữ nguyên cơ chế `recheck` tự động để xử lý trường hợp webhook đến trễ.
4. **Hạn chế CORS `*` & không để lộ secret:**
   - *Lỗi cũ:* Toàn bộ Edge Functions cũ mở `Access-Control-Allow-Origin: "*"` và file bàn giao để lộ cấu hình Supabase anon key / số tài khoản dạng text.
   - *Khắc phục mới:* Khóa CORS chỉ cho phép origin chính thức của web; toàn bộ khóa `R2_*`, `FIREBASE_PRIVATE_KEY`, `BANK_WEBHOOK_SECRET`, `SEPAY_QR_ACC`, `SEPAY_QR_BANK` lưu tuyệt đối trong biến môi trường server (`.env.local` / Vercel/Hosting secrets).
5. **Hoàn thiện Parser R2 cũ (`exam-sync-r2` & `exam-r2-upload-url`):**
   - *Thiếu sót cũ:* `exam-sync-r2` mới map ~18 tỉnh thay vì 63 tỉnh, chưa lọc `/online/<id>/images/`, chưa có **Global Success**, và `exam-r2-upload-url` chặn file `.mp3`.
   - *Khắc phục mới:* Tích hợp đủ **63 tỉnh thành + mã nguồn** (`VMP`, `VMPTH`, `VMP+[Mã tỉnh]`, `LGH`...), giữ `repairMojibake()` và `r2ObjectKeyCandidates()` để tương thích ngược file cũ trên `mvklass-exam-files`, bổ sung upload `.mp3`/`.m4a`, và thêm nhánh nhận diện `global_success`.

---

## 3. Kiến trúc hệ thống & Stack đề xuất

- **Framework:** **Next.js (App Router, TypeScript)** chạy trên **Node.js Runtime** (Vercel hoặc Firebase App Hosting — không dùng static export vì cần Server API ký R2, cắt PDF preview, nén ZIP và nhận webhook).
- **UI:** Tailwind CSS + `shadcn/ui` + `pdfjs-dist` (render PDF mượt trực tiếp trên web).
- **Database & Auth:** **Firebase Auth** (Google Provider) + **Cloud Firestore** (`firebase-admin` trên server, `firebase/auth` + modular SDK trên client).
- **Storage:** **Cloudflare R2** (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`).
- **Tối ưu đọc & tìm kiếm Firestore:** Server API cache danh mục metadata `exams` rút gọn (loại bỏ toàn bộ `objectKey` R2 khỏi payload cache công khai) và tự `revalidateTag('exams-catalog')` khi Admin bấm `Sync R2` hoặc chỉnh sửa đề. Tìm kiếm tiếng Việt có dấu/không dấu + lọc 5 tiêu chí cùng lúc đạt độ trễ <10ms mà không tốn hàng nghìn lượt đọc Firestore hay phải tạo hàng chục Composite Index.

---

## 4. Xác thực Google, Hạn mức 10 lượt Free & Bảng giá Subscription

### 4.1. Cổng đăng nhập Google bắt buộc
- Người dùng chưa đăng nhập khi truy cập mọi trang nội dung (`/`, `/doc/[slug]`, `/library`, `/pricing`) đều được chuyển hướng tới màn hình cổng đăng nhập gọn (`/login`), hiển thị tóm tắt kho đề, bảng giá 4 gói và nút **"Đăng nhập bằng Google để bắt đầu (Tặng 10 lượt tải miễn phí)"**.
- Khi đăng nhập lần đầu, endpoint `POST /api/auth/bootstrap` xác thực ID Token qua `firebase-admin` (yêu cầu `email_verified === true`) và tạo document `users/{uid}` với `role: 'user'`, `freeQuotaLimit: 10`, `freeDownloadsUsed: 0`, `tier: 'free'`.

### 4.2. Cơ chế 10 lượt tải miễn phí & Chống lộ file PDF gốc khi Preview
- **Bảo vệ Preview (Không rò link R2 qua DevTools):**
  - Với đề chưa mở khóa của user Free, server **tuyệt đối không cấp Presigned URL của file gốc**.
  - Endpoint `GET /api/exams/[id]/preview` dùng `pdf-lib` cắt đúng **2–3 trang đầu** từ file gốc trên R2 (lưu cache tại `previews/{examId}.pdf` trên R2 cho các lần sau) và trả về đúng 2–3 trang đó. Các trang sau trên giao diện hiển thị khung làm mờ kèm nút *"Dùng 1/10 lượt miễn phí để mở toàn bộ đề"* hoặc *"Nâng cấp từ 49k"*.
- **Trừ lượt nguyên tử theo đề duy nhất (`Unique Exam Unlock`):**
  - Khi user Free bấm mở khóa/tải đề lần đầu, `POST /api/exams/[id]/access` chạy **Firestore Transaction**: kiểm tra nếu `users/{uid}/unlocked_exams/{examId}` đã tồn tại thì cấp URL tải lại mà **không trừ thêm lượt**; nếu chưa tồn tại và `freeDownloadsUsed < 10`, ghi `unlocked_exams/{examId}` và tăng `freeDownloadsUsed` lên `+1`.
  - Khi `freeDownloadsUsed >= 10` và không có Subscription còn hạn: khóa mở đề mới, vẫn cho xem/tải lại 10 đề đã mở, điều hướng sang `/pricing`.

### 4.3. Bảng giá & Quyền lợi phân tầng (49k / 79k / 129k / 229k)

| Quyền lợi / Tính năng | **Free** *(Mặc định)* | **Gói 1: Starter** *(30 ngày)* | **Gói 2: Focus** *(90 ngày — Phổ biến nhất)* | **Gói 3: Pro** *(180 ngày)* | **Gói 4: Master** *(365 ngày)* |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Giá niêm yết** | **0đ** | **49.000đ** | **79.000đ** | **129.000đ** | **229.000đ** |
| **Chi phí quy đổi / tháng** | — | ~49.000đ | ~26.300đ *(tiết kiệm 46%)* | ~21.500đ *(tiết kiệm 56%)* | ~19.000đ *(tiết kiệm 61%)* |
| **Tải Đề thi PDF** | **10 đề đầu tiên** | **Không giới hạn đề** *(Fair-use 30 lượt/ngày)* | **Không giới hạn đề** *(Fair-use 60 lượt/ngày)* | **Không giới hạn đề** *(Fair-use 120 lượt/ngày)* | **Không giới hạn đề** *(Fair-use tối đa 300 lượt/ngày)* |
| **Xem toàn bộ trang PDF (bỏ che mờ)** | Chỉ 10 đề đã mở | Có | Có | Có | Có |
| **Đáp án & Lời giải PDF** | Xem inline của 10 đề đã mở *(không tải)* | **Xem trực tiếp trên web (`inline`)** *(chưa cho tải PDF đáp án)* | **Xem + Tải file PDF Đáp án về máy** | **Xem + Tải PDF Đáp án** | **Xem + Tải PDF Đáp án** |
| **Audio luyện nghe (`.mp3`)** | Nghe thử 30s đầu | **Nghe trực tiếp toàn bài trên web** *(chưa cho tải `.mp3`)* | **Nghe + Tải file `.mp3` về máy** | **Nghe + Tải file `.mp3`** | **Nghe + Tải file `.mp3`** |
| **Lưu tài liệu & Thư mục** | Tối đa 5 mục đánh dấu | Lưu tối đa **30 tài liệu yêu thích** | **Không giới hạn lưu** + Tạo tối đa **10 Thư mục môn học** | **Không giới hạn Thư mục** + **Ghi chú cá nhân** trên từng đề | **Không giới hạn Thư mục & Ghi chú** + **Theo dõi tiến độ (`Chưa làm / Đã làm / Cần ôn lại`)** |
| **Trình đọc nâng cao** | Cơ bản | Cơ bản | Chế độ ban đêm (Dark Reader) | **Split-View song song** *(Đề trái – Đáp án phải)* + In sạch | **Split-View + Phím tắt điều hướng + Lọc danh sách đề cần ôn lại** |
| **Tải gộp / Hàng loạt (ZIP)** | Không | Không | Không | **Tải Combo 1 đề** *(gộp Đề + Đáp án + Audio)* & tải tối đa 10 đề/lần | **Tải hàng loạt theo Bộ/Tỉnh/Chương trình** *(tối đa 30 đề/lần)* |
| **Đặc quyền kho đề & Hỗ trợ** | Đề tiêu chuẩn | Đề tiêu chuẩn | Đề tiêu chuẩn | **Truy cập sớm Đề chính thức & bộ nguồn mới** | **Truy cập sớm + Gửi yêu cầu ưu tiên Admin bổ sung đề/tỉnh còn thiếu** |

---

## 5. Kiến trúc Thanh toán SePay & Bảo mật Giao dịch Tài chính

### 5.1. Luồng Checkout & Đối soát tự động
1. **Tạo đơn (`POST /api/payments/checkout`):**
   - Input từ client chỉ gồm `planId` (`starter_1m` | `focus_3m` | `pro_6m` | `master_1y`). Server tra bảng giá cứng (`49000`, `79000`, `129000`, `229000`), **tuyệt đối không nhận giá hay số ngày từ client**.
   - Nếu user đang có đơn `pending` còn hạn (`expiresAt > now`) cho đúng `(uid, planId, amountVnd)` -> trả lại đơn cũ (kèm link QR động SePay) để tránh tạo rác đơn hàng.
   - Nếu chưa có -> sinh mã `refCode = "PM" + crypto.randomBytes(5).toString("hex").toUpperCase()` (12 ký tự, xác minh không trùng), tạo document `orders/{refCode}` với `status: 'pending'`, `transferContent: "ENGHUB " + refCode + " " + planTag` (với `planTag` là `G1M` / `G3M` / `G6M` / `G12M` — bắt đầu bằng `G` không thuộc hệ hex `[0-9A-F]` nên regex `/(PM[0-9A-F]{10})/i` luôn bắt chuẩn `refCode` kể cả khi ngân hàng xóa khoảng trắng), `expiresAt: now + 30 phút`.
   - Server tạo URL QR động SePay: `https://qr.sepay.vn/img?acc=${SEPAY_QR_ACC}&bank=${SEPAY_QR_BANK}&amount=${amountVnd}&des=${encodeURIComponent(transferContent)}`.
2. **Nhận Webhook SePay (`POST /api/webhooks/sepay`):**
   - Kiểm tra header xác thực `Authorization: Apikey <BANK_WEBHOOK_SECRET>` (hoặc `x-secret-key`) bằng `crypto.timingSafeEqual`. Sai hoặc thiếu Secret -> trả `401` ngay.
   - Bỏ qua các giao dịch tiền ra (`out` / `debit`).
   - Nếu payload có `accountNumber`/`subAccount`, xác minh khớp `SEPAY_QR_ACC`; không khớp -> log quarantine và bỏ qua kích hoạt.
   - Lưu raw event vào `bank_webhook_events` (chỉ giữ header an toàn) để luôn có dấu vết đối soát kể cả khi xảy ra lỗi tạm thời.
   - Chuẩn hóa `occurredAt` theo múi giờ `+07:00`.
   - Chạy **Firestore Transaction** trên `bank_transactions/{txnKey}` và `orders/{refCode}` và `users/{uid}`:
     - **Kiểm tra trùng lặp (Idempotency):** Nếu `bank_transactions/{txnKey}` đã có và `status === 'applied'` -> trả `200 ALREADY_APPLIED`, không động vào user.
     - **Kiểm tra trạng thái đơn:** Nếu `order` không tồn tại hoặc không còn `pending` -> đánh dấu `txn.status = 'needs_review'`.
     - **Kiểm tra quá hạn:** Nếu `occurredAt > order.expiresAt + 2 phút` -> đánh dấu `order.status = 'expired'` và `txn.status = 'needs_review'` để Admin kiểm tra (tránh mất tiền oan nếu khách chuyển trễ).
     - **Kiểm tra khớp tiền tuyệt đối:** Nếu `txn.amountVnd !== order.amountVnd` -> đánh dấu cả hai là `needs_review` + ghi lý do chênh lệch tiền, không kích hoạt.
     - **Kích hoạt nguyên tử:** Cập nhật `order.status = 'paid'`, `bankTransactionId = txnKey`, `paidAt = occurredAt`; cập nhật `users/{uid}.subscription`: `expiresAt = max(currentExpiresAt, now) + durationDays * 86400_000`; ghi `bank_transactions/{txnKey}.status = 'applied'`; ghi bản ghi bất biến vào `audit_logs`.
3. **Kiểm tra lại đơn (`POST /api/payments/recheck`):**
   - Cho phép frontend polling mỗi 5–8 giây khi đang mở mã QR (có rate limit tối đa 1 lần / 3 giây theo `uid` + `orderId`, chỉ chủ đơn hoặc admin mới gọi được). Nếu webhook đã ghi `bank_transactions` trạng thái `pending`/`needs_review` khớp `refCode` + `amountVnd` nhưng trước đó bị nghẽn tạm thời, server thử chạy lại transaction đối soát.
4. **Duyệt / Thu hồi thủ công cho Admin (`POST /api/admin/orders/action` & `/api/admin/users/subscription`):**
   - Cho phép Admin duyệt các giao dịch `needs_review` (chuyển khoản thiếu/trễ hạn sau khi xác minh đã nhận đủ) hoặc cấp/thu hồi gói thủ công kèm ghi chú bắt buộc -> mọi thao tác ghi thẳng vào `audit_logs`.

### 5.2. Mô hình Dữ liệu Firestore & Security Rules (`firestore.rules`)
- **Collections:** `exams`, `users`, `users/{uid}/unlocked_exams`, `users/{uid}/folders`, `users/{uid}/saved_exams`, `orders`, `bank_transactions`, `bank_webhook_events`, `audit_logs`, `exam_requests`.
- **Quy tắc bảo mật bắt buộc trong `firestore.rules`:**
  - Mặc định deny tất cả (`allow read, write: if false;`).
  - `exams`: Chỉ `request.auth != null && resource.data.isPublished == true` mới được đọc; cấm client ghi.
  - `users/{uid}`: Chỉ chủ tài khoản (`request.auth.uid == uid`) được đọc; cấm client tự sửa `role`, `freeQuotaLimit`, `freeDownloadsUsed`, `subscription`, `dailyDownloadTracker`.
  - `users/{uid}/unlocked_exams`, `orders`, `bank_transactions`, `bank_webhook_events`, `audit_logs`: Client bị cấm tuyệt đối ghi/sửa/xóa (`allow write: if false`). `orders` chỉ cho chủ đơn (`resource.data.uid == request.auth.uid`) đọc các trường hiển thị trạng thái.
  - `users/{uid}/folders`, `users/{uid}/saved_exams`, `exam_requests`: Chủ tài khoản chỉ được tạo/sửa/xóa trong đúng giới hạn schema, kiểm tra độ dài chuỗi, whitelist giá trị enum, và bảo vệ `uid` bất biến.

---

## 6. Quy chuẩn R2 & Bộ Parser Mở Rộng (Global Success + 63 Tỉnh)

1. **Tương thích kho thật trên `mvklass-exam-files` (đã quét thực tế 951 object):**
   - Thực tế bucket hiện có `810` file trong `vao 10/`, `140` file trong `thpt/`, và `1` file ảnh `.jpg` trong `online/.../images/`.
   - Các mẫu mã thực tế cần bóc tách chuẩn: `CT` (Cần Thơ), `HN`, `HP`, `NB`, `TPHCM`, `VMPHN/VMPNA/VMPNB/VMPPT/VMPTH/VMPHCM/VMPHP` (Vũ Mai Phương theo tỉnh — vừa gắn `teacher: Vũ Mai Phương`, vừa gắn `provinceCode` để lọc theo tỉnh vẫn thấy cả đề thầy/cô của tỉnh đó), `LGH001..` (Lời Giải Hay), `TVHL 001..` (Thư Viện Học Liệu / Nguồn tổng hợp), `VIP001..` (Sưu tầm).
   - Bộ `sync-r2` gọi `ListObjectsV2` với bộ lọc loại trừ `/online/<id>/images/`, `previews/`, và toàn bộ đuôi ảnh.
   - Tích hợp `repairMojibake()` khi đọc tên hiển thị, giữ nguyên `objectKey` gốc khi lưu, và dùng `r2ObjectKeyCandidates()` dự phòng khi kiểm tra file tồn tại.
   - Bảng tra cứu đầy đủ **63 mã tỉnh/thành phố** và **mã nguồn** đúng theo [02-QUY-CHUAN-KHO-DE-R2.md](file:///c:/Users/vule1/Downloads/KHO-DE-MIGRATION-PACKAGE/02-QUY-CHUAN-KHO-DE-R2.md).
2. **Thứ tự ưu tiên phân loại cấp học (để không nhận nhầm Global Success về Vào 10):**
   - `entrance_10`: Nếu chứa `vao 10` / `thi vao 10`.
   - `university`: Nếu chứa `thpt` / `qg` / `quoc gia` / `dai hoc` / `tot nghiep`.
   - `ielts`: Nếu chứa `ielts`.
   - `global_success`: Nếu chứa `global success` / `globalsuccess` / `gs` hoặc khối lớp `lop 6`..`lop 12` / `tieng anh 6`..`tieng anh 12` / `ta6`..`ta12` -> bóc tách thêm `grade` (`6..12`) và `examPeriod` (`midterm_1`, `final_1`, `midterm_2`, `final_2`, `review`).
   - Fallback cuối cùng khi không khớp nhóm trên: `entrance_10` (bảo toàn 100% file cũ).
3. **Upload Admin (`/api/admin/r2/upload-url`):**
   - Cho phép cả `.pdf` (tối đa 50MB) và `.mp3` / `.m4a` (tối đa 100MB), gắn Presigned PUT URL 15 phút và tự xếp thư mục nếu Admin không nhập prefix (`Global Success/Lop X/`, `Vào 10/`, `thpt/`, `ielts/`).

---

## 7. Giao diện UI/UX phong cách Studocu (Basic, Sáng, Dễ dùng)

- **Bảng màu & Typography:** Nền trắng `#FFFFFF` + nền phụ `#F7F8FA`, viền mảnh `#E5E7EB`, chữ `#111827`, 1 màu nhấn xanh dương học thuật `#2563EB`, font `Inter` / `Plus Jakarta Sans`.
- **4 màn hình cốt lõi:**
  1. **`/login` (Cổng Google):** Gọn, chuyên nghiệp, hiển thị số liệu kho đề, bảng giá 4 gói và nút Google Sign-In duy nhất.
  2. **`/` (Trang Kho Đề kiểu Studocu):** Sticky header (Logo + Thanh tìm kiếm lớn + Badge quota/gói + Avatar) -> Sidebar trái (Chương trình: `Thi vào 10`, `THPT Quốc Gia`, `Global Success 6–12`, `Chuyên đề/IELTS` + `Thư viện của tôi`) -> Hàng lọc chip ngang + Lưới thẻ đề 3-trong-1 (`[PDF] [Đáp án] [MP3]`, `Chính thức`, `Đã mở`).
  3. **`/doc/[slug]` (Trang Đọc kiểu Studocu):** Breadcrumb + Thanh công cụ (`Tải Đề PDF`, `Lưu vào thư mục`, bật `Split-View` cho Pro+) + Thanh phát Audio MP3 ghim cố định + Khung PDF.js cuộn dọc (2–3 trang đầu cho Free chưa mở, full cho đã mở/trả phí).
  4. **`/pricing` & `/admin`:** Bảng giá 4 cột làm nổi bật gói **90 ngày (79k)** + trang thanh toán QR SePay tự kiểm tra trạng thái real-time; trang Admin quản lý Upload R2, Sync R2 (Preview trước khi lưu), Đối soát đơn `needs_review` và Yêu cầu bổ sung đề.

---

## 8. Biến môi trường cần có khi triển khai chạy thật

File [example.env.txt](file:///c:/Users/vule1/Downloads/edu/example.env.txt) hiện đang trống (`0 byte`). Khi cấu hình chạy thật (`.env.local`), cần điền:
- **Cloudflare R2:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=mvklass-exam-files`
- **Firebase Client:** `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`
- **Firebase Admin:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- **SePay & Bảo mật:** `SEPAY_QR_BANK=MB`, `SEPAY_QR_ACC=<Số_TK_Nhận>`, `SEPAY_ACCOUNT_NAME=<Tên_Chủ_TK>`, `BANK_WEBHOOK_SECRET=<Chuỗi_bí_mật_>=32_ký_tự>`, `ADMIN_EMAILS`, `APP_ORIGIN`
