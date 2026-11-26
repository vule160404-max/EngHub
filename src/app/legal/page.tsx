"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CreditCard,
  FileText,
  Mail,
  MessageCircle,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";

type LegalTab = "terms" | "privacy" | "refund" | "copyright";

const TABS: Array<{ id: LegalTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "terms", label: "Điều khoản sử dụng", icon: FileText },
  { id: "privacy", label: "Chính sách bảo mật", icon: ShieldCheck },
  { id: "refund", label: "Thanh toán & Hoàn tiền", icon: CreditCard },
  { id: "copyright", label: "Bản quyền & Nguồn tài liệu", icon: Scale },
];

const ZALO_URL = "https://zalo.me/0916045202";

function LegalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawTab = searchParams.get("tab") as LegalTab | null;
  const activeTab: LegalTab =
    rawTab && TABS.some((t) => t.id === rawTab) ? rawTab : "terms";

  function selectTab(id: LegalTab) {
    router.replace(`/legal?tab=${id}`, { scroll: false });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="eh-press rounded-xl">
            <BrandLogo size="md" showTag />
          </Link>
          <Link
            href="/"
            className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại kho đề
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Chính sách &amp; Điều khoản EngHub
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Minh bạch về quyền lợi người học, nguồn tài liệu sưu tầm, bảo vệ dữ liệu cá nhân và chính sách hỗ trợ.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTab(t.id)}
                className={`eh-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Policy Body */}
        <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-8">
          {activeTab === "terms" && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-700">
              <div>
                <h2 className="text-xl font-bold text-slate-900">1. Điều khoản Sử dụng</h2>
                <p className="mt-1 text-xs text-slate-500">Cập nhật lần cuối: Tháng 11/2026</p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">1.1. Giới thiệu &amp; Chấp nhận điều khoản</h3>
                <p>
                  Chào mừng bạn đến với <strong>EngHub</strong> — nền tảng tổng hợp, phân loại và cung cấp công cụ tra cứu tài liệu ôn thi Tiếng Anh (Vào lớp 10, THPT Quốc Gia, chương trình Global Success lớp 6–12 và IELTS). Khi đăng nhập hoặc đăng ký gói nâng cấp tại EngHub, bạn xác nhận đã đọc và đồng ý với các quy định dưới đây. Nếu bạn dưới 18 tuổi, vui lòng tham khảo ý kiến phụ huynh trước khi thực hiện thanh toán.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">1.2. Tài khoản cá nhân</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Sử dụng cá nhân:</strong> Mỗi tài khoản Google chỉ dành cho <strong>01 cá nhân</strong> sử dụng. Không chia sẻ tài khoản cho nhiều người dùng chung, cho thuê hoặc mua bán lại tài khoản.
                  </li>
                  <li>
                    <strong>Bảo vệ tài khoản:</strong> Hệ thống có quyền rà soát khi phát hiện đăng nhập bất thường từ quá nhiều thiết bị/địa chỉ mạng khác nhau trong thời gian ngắn để bảo vệ quyền lợi chung.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">1.3. Hạn mức tải mỗi ngày (Chống tải tự động)</h3>
                <p>
                  Để giữ tốc độ tải nhanh, ổn định cho toàn bộ học sinh và ngăn công cụ tự động cào dữ liệu, các gói trả phí áp dụng hạn mức tải rất rộng rãi theo ngày (tự làm mới vào 00:00 mỗi ngày theo giờ Việt Nam):
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Gói Starter (1 tháng):</strong> Tối đa 30 đề/ngày.</li>
                  <li><strong>Gói Focus (3 tháng):</strong> Tối đa 60 đề/ngày.</li>
                  <li><strong>Gói Pro (6 tháng):</strong> Tối đa 120 đề/ngày (tải gộp file nén ZIP tối đa 10 đề/lần).</li>
                  <li><strong>Gói Master (1 năm):</strong> Tối đa 300 đề/ngày (tải gộp tối đa 30 đề/lần).</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">1.4. Các hành vi không được phép</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>Dùng phần mềm/công cụ tự động để tải hàng loạt tài liệu, đáp án hoặc file nghe từ hệ thống.</li>
                  <li>Tải tài liệu từ EngHub để bán lại, phát tán thương mại hoặc lập kho cạnh tranh.</li>
                  <li>Can thiệp kỹ thuật nhằm vượt qua giới hạn xem trước, khóa đáp án hoặc hệ thống thanh toán.</li>
                </ul>
                <p className="text-xs text-slate-500">
                  EngHub có quyền tạm khóa hoặc chấm dứt tài khoản vi phạm nghiêm trọng các quy định trên mà không hoàn phí.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">1.5. Miễn trừ trách nhiệm</h3>
                <p>
                  Tài liệu trên EngHub được tổng hợp phục vụ mục đích học tập và tham khảo. Chúng tôi luôn cố gắng kiểm duyệt và sắp xếp sạch sẽ, nhưng không đảm bảo 100% tài liệu không có lỗi đánh máy hoặc thay đổi theo cấu trúc đề mới nhất của từng Sở Giáo dục.
                </p>
              </section>
            </div>
          )}

          {activeTab === "privacy" && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-700">
              <div>
                <h2 className="text-xl font-bold text-slate-900">2. Chính sách Bảo mật Thông tin</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">2.1. Dữ liệu chúng tôi thu thập</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Thông tin tài khoản Google:</strong> Tên hiển thị, địa chỉ email và ảnh đại diện để tạo hồ sơ học tập. EngHub <strong>không lưu mật khẩu</strong> của bạn.
                  </li>
                  <li>
                    <strong>Dữ liệu học tập cá nhân:</strong> Danh sách đề đã mở khóa, đề đã lưu, thư mục môn học, ghi chú cá nhân, trạng thái tiến độ ôn tập và yêu cầu bổ sung đề.
                  </li>
                  <li>
                    <strong>Thông tin giao dịch nâng cấp:</strong> Mã đơn hàng, tên gói, thời hạn sử dụng và trạng thái đối soát chuyển khoản. EngHub <strong>không bao giờ thu thập hay lưu trữ</strong> số thẻ ngân hàng, mã bảo mật hay mật khẩu ví điện tử của bạn.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">2.2. Mục đích sử dụng dữ liệu</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>Đồng bộ thư viện đã lưu, ghi chú và lịch sử tải đề của bạn trên mọi thiết bị.</li>
                  <li>Tự động kích hoạt gói nâng cấp và tính chính xác 10 lượt tải miễn phí ban đầu.</li>
                  <li>Bảo vệ tài khoản trước các truy cập bất thường và hỗ trợ khi bạn cần tra soát thanh toán.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">2.3. Cam kết không chia sẻ thương mại</h3>
                <p>
                  EngHub cam kết <strong>không bán, cho thuê hoặc chia sẻ</strong> thông tin cá nhân của bạn cho bất kỳ bên quảng cáo nào. Dữ liệu chỉ được lưu trữ an toàn trên hạ tầng đám mây (Google Firebase &amp; Cloudflare) để phục vụ vận hành trang web.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">2.4. Quyền chỉnh sửa &amp; Xóa dữ liệu</h3>
                <p>
                  Bạn có quyền yêu cầu xóa vĩnh viễn tài khoản cùng toàn bộ dữ liệu học tập liên quan bất cứ lúc nào bằng cách nhắn qua{" "}
                  <a href={ZALO_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 underline">
                    Zalo 0916 045 202
                  </a>{" "}
                  hoặc email <strong>vule160404@gmail.com</strong>. Yêu cầu sẽ được xử lý trong tối đa 07 ngày làm việc.
                </p>
              </section>
            </div>
          )}

          {activeTab === "refund" && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-700">
              <div>
                <h2 className="text-xl font-bold text-slate-900">3. Chính sách Thanh toán, Nâng cấp &amp; Hoàn tiền</h2>
                <p className="mt-1 text-xs text-slate-500">Minh bạch chi phí — không tự động gia hạn ẩn</p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">3.1. Trải nghiệm miễn phí &amp; Bản chất khoản phí gói</h3>
                <p>
                  Mọi tài khoản mới đều nhận sẵn <strong>10 lượt tải đề PDF miễn phí</strong> để kiểm tra chất lượng tài liệu và tốc độ tải trước khi quyết định nâng cấp.
                </p>
                <p>
                  Phí các gói nâng cấp tại EngHub (49.000đ – 229.000đ) là <strong>phí duy trì hạ tầng máy chủ lưu trữ tốc độ cao, chi phí sưu tầm &amp; phân loại tài liệu, cùng các tiện ích đọc học trực tuyến</strong> (xem song song Đề – Đáp án, chế độ đọc ban đêm, đồng hồ bấm giờ, tải trọn bộ file nén ZIP, quản lý thư mục). Tất cả các gói đều thanh toán 1 lần, <strong>không tự động trừ tiền gia hạn</strong>.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">3.2. Thời gian kích hoạt &amp; Quy định nâng cấp</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Kích hoạt tự động:</strong> Giao dịch chuyển khoản đúng số tiền và nội dung mã QR sẽ tự động kích hoạt sau <strong>5–30 giây</strong> (tối đa 5 phút nếu ngân hàng nghẽn mạng).
                  </li>
                  <li>
                    <strong>Nâng cấp lên gói cao hơn:</strong> Quyền lợi gói mới áp dụng ngay lập tức và <strong>số ngày còn lại của gói cũ được cộng dồn</strong> vào thời hạn mới.
                  </li>
                  <li>
                    <strong>Hỗ trợ chuyển khoản nhầm nội dung:</strong> Gửi ảnh biên lai qua Zalo{" "}
                    <a href={ZALO_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 underline">
                      0916 045 202
                    </a>{" "}
                    để được kiểm tra và kích hoạt thủ công nhanh chóng.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">3.3. Chính sách Hoàn tiền</h3>
                <p>
                  Vì tài liệu số có thể xem và tải ngay sau khi kích hoạt (và bạn đã có 10 lượt miễn phí để dùng thử trước), EngHub <strong>không hoàn tiền</strong> nếu gói đã kích hoạt thành công và tài khoản đã sử dụng quyền lợi xem/tải tài liệu.
                </p>
                <p>Tuy nhiên, EngHub cam kết <strong>hoàn tiền 100%</strong> trong vòng 3–5 ngày làm việc nếu:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Bạn chuyển khoản nhầm hoặc bị trùng lặp nhiều lần cho cùng một gói.</li>
                  <li>Hệ thống gặp lỗi kỹ thuật không thể kích hoạt gói trong vòng 24 giờ sau khi xác nhận đã nhận tiền.</li>
                  <li>Tính năng cốt lõi của gói bị lỗi diện rộng từ phía EngHub và không thể khắc phục trong 72 giờ.</li>
                </ul>
              </section>
            </div>
          )}

          {activeTab === "copyright" && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-700">
              <div>
                <h2 className="text-xl font-bold text-slate-900">4. Chính sách Bản quyền &amp; Nguồn tài liệu</h2>
                <p className="mt-1 text-xs text-slate-500">Minh bạch nguồn sưu tầm &amp; Cam kết gỡ bỏ trong 24–48 giờ</p>
              </div>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">4.1. Minh bạch về nguồn tài liệu</h3>
                <p>
                  EngHub là nền tảng <strong>tổng hợp, phân loại và lưu trữ tài liệu ôn thi Tiếng Anh</strong> nhằm giúp học sinh và giáo viên tra cứu tập trung, tiết kiệm thời gian tìm kiếm.
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Chúng tôi không tự nhận là tác giả biên soạn gốc</strong> đối với các đề thi, tài liệu sưu tầm trên hệ thống. Kho tài liệu bao gồm: đề thi chính thức công khai của Bộ/Sở Giáo dục &amp; Đào tạo, tài liệu cộng đồng chia sẻ, và các bộ tài liệu ôn luyện được sưu tầm từ nhiều nguồn khác nhau (bao gồm cả các tài liệu trả phí mà quản trị viên đã thu thập để lưu trữ phục vụ học tập).
                  </li>
                  <li>
                    <strong>Bản chất phí duy trì gói:</strong> Khoản phí thành viên tại EngHub chỉ dùng để chi trả hạ tầng máy chủ lưu trữ, băng thông tốc độ cao, công sức biên mục/ghép cặp Đề – Đáp án – File nghe và các công cụ học tập trên giao diện web; EngHub <strong>không bán bản quyền nội dung gốc</strong> của bất kỳ tác giả thứ ba nào.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">4.2. Quyền sở hữu giao diện &amp; hệ thống</h3>
                <p>
                  Mã nguồn trang web, giao diện trình đọc, logo <strong>EngHub</strong> và cấu trúc phân loại thuộc quyền quản lý của đội ngũ vận hành EngHub.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">4.3. Quy trình Thông báo &amp; Gỡ bỏ (Notice &amp; Takedown)</h3>
                <p>
                  EngHub tôn trọng tuyệt đối quyền sở hữu trí tuệ của các thầy/cô giáo, tác giả và đơn vị xuất bản. Nếu bạn là chủ sở hữu bản quyền hợp pháp (hoặc đại diện được ủy quyền) và không muốn tài liệu của mình xuất hiện trên EngHub, vui lòng liên hệ trực tiếp với chúng tôi kèm thông tin:
                </p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Đường dẫn (URL) hoặc tên/mã đề của tài liệu cần gỡ bỏ.</li>
                  <li>Thông tin liên hệ của bạn (Họ tên, đơn vị, số điện thoại hoặc email).</li>
                  <li>Xác nhận hoặc bằng chứng bạn là tác giả/chủ sở hữu bản quyền tài liệu đó.</li>
                </ol>
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                  <strong>Cam kết xử lý nhanh:</strong> Ngay sau khi nhận được yêu cầu hợp lệ, EngHub sẽ xác minh và <strong>gỡ bỏ hoàn toàn tài liệu khỏi hệ thống trong vòng 24–48 giờ làm việc</strong>, đồng thời phản hồi xác nhận lại cho bạn.
                </div>
              </section>
            </div>
          )}

          {/* Contact Box at bottom of every policy tab */}
          <div className="mt-8 border-t border-slate-200 pt-6">
            <h3 className="text-sm font-bold text-slate-900">Thông tin liên hệ hỗ trợ &amp; khiếu nại bản quyền</h3>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
              <a
                href={ZALO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="eh-press inline-flex items-center gap-2 rounded-xl bg-[#0068FF] px-4 py-2 font-semibold text-white hover:bg-[#0057d9]"
              >
                <MessageCircle className="h-4 w-4" />
                Nhắn Zalo hỗ trợ nhanh: 0916 045 202
              </a>
              <a
                href="mailto:vule160404@gmail.com"
                className="eh-press inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Mail className="h-4 w-4 text-blue-600" />
                vule160404@gmail.com
              </a>
              <span className="text-slate-500">Giờ hỗ trợ: 08:00 – 22:00 (Thứ 2 – Chủ Nhật)</span>
            </div>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}

export default function LegalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
          Đang tải chính sách...
        </div>
      }
    >
      <LegalContent />
    </Suspense>
  );
}
