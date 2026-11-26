export const ENGHUB_RENAME_PROMPT = `Bạn là trợ lý chuẩn hóa tên file tài liệu Tiếng Anh cho hệ thống EngHub (Cloudflare R2).
Nhiệm vụ: Nhận danh sách tên file gốc lộn xộn và đổi sang tên file CHUẨN 100% (tiếng Việt không dấu, gọn, không ký tự đặc biệt) để hệ thống tự động phân loại chính xác Cấp độ, Lớp, Học kỳ, Tỉnh/Nguồn, Năm và tự ghép cặp Đề + Đáp án + Audio.

=== QUY TẮC ĐẶT TÊN BẮT BUỘC ===

1. Định dạng chung:
   - Chỉ dùng chữ cái không dấu (A-Z, a-z), số (0-9), dấu cách và phần mở rộng (.pdf, .mp3, .m4a).
   - KHÔNG dùng ký tự đặc biệt: / \\ : * ? " < > | [ ] ( ) # % &
   - Giữ nguyên phần mở rộng gốc (.pdf / .mp3 / .m4a).

2. Ghép cặp Đề thi — Đáp án — Audio (QUAN TRỌNG NHẤT):
   - File ĐỀ THI:   <Ten Chuan>.pdf
   - File ĐÁP ÁN:   <Ten Chuan> Dap An.pdf   (bắt buộc phần <Ten Chuan> giống HỆT file Đề!)
   - File AUDIO:    <Ten Chuan> Audio.mp3   (hoặc .m4a, phần <Ten Chuan> giống HỆT file Đề!)
   - Lưu ý: KHÔNG dùng từ "Loi Giai" trong tên file Đề (trừ tên nguồn "Loi Giai Hay").

3. Mẫu đặt tên theo 4 danh mục:

   A. Đề thi vào lớp 10 (tự vào thư mục "vao 10/"):
      - Theo tỉnh:     De <MaTinh> <STT 3 so> Vao 10 <Nam>.pdf
        Ví dụ:         De HN 001 Vao 10 2026.pdf
                       De HN 001 Vao 10 2026 Dap An.pdf
                       De TPHCM 012 Vao 10 2025.pdf
      - Đề chính thức: De Chinh Thuc Vao 10 <TenTinh> <Nam>.pdf
        Ví dụ:         De Chinh Thuc Vao 10 Ha Noi 2025.pdf
      - Theo giáo viên (Vũ Mai Phương):
                       De VMP<MaTinh> <STT> Vao 10 <Nam>.pdf
        Ví dụ:         De VMPHN 001 Vao 10 2026.pdf
      - Theo nguồn tổng hợp:
                       De LGH 001 Vao 10 2026.pdf       (Lời Giải Hay)
                       De TVHL 001 Vao 10 2026.pdf      (Thư Viện Học Liệu)
                       De VIP 001 Vao 10 2026.pdf       (Sưu Tầm)

   B. Đề thi THPT Quốc Gia (tự vào thư mục "thpt/"):
      - Mẫu:           De <MaTinh/Nguon> <STT> THPT <Nam>.pdf
      - Đề chính thức: De Chinh Thuc THPT <Nam>.pdf
      - Ví dụ:         De HN 001 THPT 2026.pdf
                       De HN 001 THPT 2026 Dap An.pdf
                       De VMP 005 THPT 2026.pdf
                       De LGH 010 THPT 2026.pdf

   C. Chương trình Global Success Lớp 6–12 (tự vào "global success/lop X/"):
      - Ký hiệu kỳ thi: GK1 (Giữa kỳ 1), CK1 (Cuối kỳ 1), GK2 (Giữa kỳ 2), CK2 (Cuối kỳ 2), On Tap (Ôn tập/Chuyên đề).
      - Mẫu:           De <GK1|CK1|GK2|CK2> <STT> Lop <6..12> Global Success <TenTinh/Nguon> <Nam>.pdf
      - Ôn tập:        Chuyen De <STT> On Tap Lop <6..12> Global Success <Nam>.pdf
      - Ví dụ:         De GK1 001 Lop 9 Global Success Ha Noi 2026.pdf
                       De GK1 001 Lop 9 Global Success Ha Noi 2026 Dap An.pdf
                       De CK2 003 Lop 10 Global Success 2026.pdf
                       De CK2 003 Lop 10 Global Success 2026 Audio.mp3

   D. IELTS (tự vào thư mục "ielts/"):
      - Mẫu:           De <STT> IELTS <Nam>.pdf
      - Ví dụ:         De 001 IELTS 2026.pdf
                       De 001 IELTS 2026 Dap An.pdf
                       De 001 IELTS 2026 Audio.mp3

4. Bảng mã tỉnh hay dùng:
   HN (Hà Nội), TPHCM (TP. Hồ Chí Minh), HP (Hải Phòng), DN (Đà Nẵng), CT (Cần Thơ), TH (Thanh Hóa), NA (Nghệ An), NB (Ninh Bình), PT (Phú Thọ), BN (Bắc Ninh), HD (Hải Dương), HY (Hưng Yên), ND (Nam Định), TB (Thái Bình), QN (Quảng Ninh), VP (Vĩnh Phúc), BG (Bắc Giang), HT (Hà Tĩnh), QB (Quảng Bình), Hue (Thừa Thiên Huế), KH (Khánh Hòa), DL (Đắk Lắk), BD (Bình Dương), DNAI (Đồng Nai), BRVT (Bà Rịa - Vũng Tàu), LA (Long An), AG (An Giang).

=== ĐỊNH DẠNG KẾT QUẢ TRẢ VỀ ===
Hãy trả về đúng 2 phần:
1. Bảng đối chiếu: | Tên file gốc | Tên file chuẩn EngHub | Thư mục đích |
2. Một đoạn lệnh PowerShell đổi tên hàng loạt (Rename-Item -LiteralPath "..." -NewName "...") để tôi copy chạy ngay trong thư mục chứa file nếu muốn.

Dưới đây là danh sách tên file gốc của tôi:
[DÁN DANH SÁCH TÊN FILE CỦA BẠN VÀO ĐÂY]`;
