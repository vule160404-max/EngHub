"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crown,
  Info,
  Minus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useToast } from "@/components/ToastProvider";
import { FREE_OPEN_ACCESS_MODE, PAID_PLAN_LIST, PaidPlanId, SUBSCRIPTION_PLANS } from "@/lib/plans";

interface OrderPayload {
  refCode: string;
  planId: PaidPlanId;
  planName: string;
  amountVnd: number;
  durationDays: number;
  transferContent: string;
  status: string;
  expiresAtMs: number;
  qrUrl: string;
  qrConfigured: boolean;
  bankName: string;
  accountNumber: string | null;
  accountName: string | null;
}

interface MatrixRow {
  label: string;
  tooltip?: string;
  vals: Array<boolean | string>;
}

const FEATURE_MATRIX: MatrixRow[] = [
  {
    label: "Tải Đề thi PDF",
    tooltip: "Hạn mức tải mỗi ngày rất rộng rãi, chỉ nhằm chống tải tự động; học sinh và giáo viên ôn thi bình thường thoải mái sử dụng.",
    vals: ["10 đề đầu", "30 đề/ngày", "60 đề/ngày", "120 đề/ngày", "300 đề/ngày"],
  },
  {
    label: "Xem trọn trang đề & Phiếu tô đáp án A/B/C/D",
    vals: ["10 đề đã mở", true, true, true, true],
  },
  {
    label: "Đáp án & Lời giải chi tiết",
    tooltip: "Xem trực tuyến hoặc mở ngăn đối chiếu đáp án ngay trên điện thoại và máy tính.",
    vals: ["Xem đề đã mở", "Xem trực tuyến", "Xem + Tải PDF", "Xem + Tải PDF", "Xem + Tải PDF"],
  },
  {
    label: "Luyện IELTS Studio (Viết AI, Từ vựng SM-2, Nghe chép)",
    tooltip: "Đồng bộ tiến độ IELTS giữa máy tính và điện thoại.",
    vals: ["Cơ bản", "Đồng bộ tài khoản", "Đồng bộ tài khoản", "Đồng bộ tài khoản", "Đồng bộ tài khoản"],
  },
  {
    label: "File nghe luyện tập (MP3)",
    vals: ["Nghe thử 30s", "Nghe trọn bài", "Nghe + Tải MP3", "Nghe + Tải MP3", "Nghe + Tải MP3"],
  },
  {
    label: "Lưu tài liệu & Thư mục môn học",
    vals: ["Tối đa 5 mục", "30 tài liệu", "10 thư mục", "Không giới hạn + Ghi chú", "Không giới hạn + Tiến độ"],
  },
  {
    label: "Chế độ đọc ban đêm (nền tối)",
    tooltip: "Chuyển giao diện đọc sang nền tối dịu mắt khi học buổi tối.",
    vals: [false, false, true, true, true],
  },
  {
    label: "Xem song song (Đề | Đáp án)",
    tooltip: "Chia đôi màn hình đặt Đề thi bên trái và Đáp án bên phải để tự chấm bài cực nhanh.",
    vals: [false, false, false, true, true],
  },
  {
    label: "Tải trọn bộ nhiều đề cùng lúc (ZIP cho lớp học)",
    vals: [false, false, false, "Tối đa 10 đề/lần", "Tối đa 30 đề/lần"],
  },
  {
    label: "Xem sớm đề mới & Yêu cầu bổ sung đề",
    vals: [false, false, false, "Xem sớm đề mới", "Xem sớm + Yêu cầu"],
  },
];

const FAQ_ITEMS = [
  {
    q: "Thanh toán xong bao lâu thì tài khoản được nâng cấp?",
    a: "Hệ thống tự động kiểm tra giao dịch chuyển khoản QR 24/7. Ngay khi bạn chuyển khoản đúng số tiền và nội dung, gói cước sẽ tự kích hoạt sau 5–30 giây mà không cần chờ duyệt tay.",
  },
  {
    q: "Hết hạn gói cước thì các đề đã lưu và thư mục có bị mất không?",
    a: "Không. Toàn bộ danh sách đề đã lưu, ghi chú cá nhân và 10 đề miễn phí đã mở khóa vẫn được giữ nguyên trong Thư viện của bạn.",
  },
  {
    q: "Nếu đang dùng gói 1 tháng mà muốn nâng cấp lên gói 3 tháng hoặc 6 tháng thì sao?",
    a: "Quyền lợi của gói cao hơn sẽ có hiệu lực ngay lập tức, đồng thời số ngày còn dư của gói cũ sẽ được cộng dồn vào thời hạn mới.",
  },
  {
    q: "10 lượt tải miễn phí ban đầu được tính như thế nào?",
    a: "Mỗi đề thi bạn mở khóa lần đầu tiên sẽ trừ 1 lượt. Khi bạn mở lại hoặc tải lại đúng đề đã từng mở khóa trước đó, hệ thống sẽ không trừ thêm lượt nào.",
  },
  {
    q: "Nếu chuyển khoản nhầm nội dung hoặc cần hỗ trợ thì liên hệ ở đâu?",
    a: "Hệ thống tự động lưu lại mọi giao dịch cần rà soát. Bạn chỉ cần nhắn Zalo hỗ trợ nhanh 0916 045 202 (nút Zalo ở góc dưới màn hình) hoặc gửi biên lai về vule160404@gmail.com để được kích hoạt ngay.",
  },
];

export default function PricingPage() {
  const { loading: authLoading, profile, entitlements, authFetch, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [activeOrder, setActiveOrder] = useState<OrderPayload | null>(null);
  const [creating, setCreating] = useState<PaidPlanId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [agreedTerms, setAgreedTerms] = useState<boolean>(true);

  useEffect(() => {
    if (!authLoading && !profile) {
      router.replace("/login");
    }
  }, [authLoading, profile, router]);

  const checkOrderStatus = useCallback(
    async (refCode: string) => {
      setRechecking(true);
      try {
        const res = await authFetch("/api/payments/recheck", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refCode }),
        });
        const data = await res.json();
        if (res.ok && data.status === "paid") {
          setActiveOrder((prev) => (prev ? { ...prev, status: "paid" } : prev));
          await refreshProfile();
          showToast("Kích hoạt gói thành công!", "success");
        }
      } finally {
        setRechecking(false);
      }
    },
    [authFetch, refreshProfile, showToast],
  );

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "pending") return;
    const timer = setInterval(() => {
      checkOrderStatus(activeOrder.refCode);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeOrder, checkOrderStatus]);

  async function handleCheckout(planId: PaidPlanId) {
    if (!agreedTerms) {
      showToast("Vui lòng tích đồng ý với Điều khoản sử dụng & Chính sách hoàn tiền trước khi đăng ký.", "warning");
      return;
    }
    setCreating(planId);
    setError(null);
    try {
      const res = await authFetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error === "CANNOT_DOWNGRADE_ACTIVE_PLAN"
            ? "Tài khoản của bạn đang có gói cao hơn còn hạn."
            : data.error || "Không tạo được đơn thanh toán.",
        );
        return;
      }
      setActiveOrder(data.order);
    } finally {
      setCreating(null);
    }
  }

  function copyValue(value: string) {
    navigator.clipboard.writeText(value);
    showToast("Đã sao chép nội dung chuyển khoản.", "success");
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang tải bảng giá...
      </div>
    );
  }

  const currentPlan = entitlements ? SUBSCRIPTION_PLANS[entitlements.effectivePlanId] : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        {FREE_OPEN_ACCESS_MODE && (
          <div className="mb-8 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 text-center shadow-2xs">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-slate-900">
              EngHub hiện đang mở miễn phí 100% toàn bộ tính năng cao cấp
            </h2>
            <p className="mx-auto mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-700">
              Tất cả học viên &amp; giáo viên đã đăng nhập đều được tặng quyền lợi tương đương gói cao nhất: tải Đề thi, Đáp án PDF, File nghe MP3, đối chiếu đáp án di động, phiếu tô A/B/C/D, đồng bộ IELTS Studio và tải trọn bộ ZIP.
            </p>
            <Link
              href="/"
              className="eh-press mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Vào kho đề miễn phí ngay
            </Link>
          </div>
        )}

        <div className="eh-animate-in text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700">
            <Crown className="h-3.5 w-3.5" />
            Gói hiện tại: {FREE_OPEN_ACCESS_MODE ? "Miễn phí 100% (Toàn quyền)" : currentPlan?.name}
            {!FREE_OPEN_ACCESS_MODE &&
              !entitlements?.isPaidActive &&
              ` · Còn ${entitlements?.freeDownloadsRemaining ?? 0}/10 lượt miễn phí`}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
            Bảng quyền lợi học sinh &amp; giáo viên trên EngHub
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Minh bạch, không tự động gia hạn ẩn. Thiết kế tối ưu cho mùa ôn thi vào 10, tốt nghiệp THPT và luyện IELTS mỗi ngày.
          </p>
        </div>

        {error && (
          <div className="mx-auto mt-6 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Mandatory legal agreement checkbox before checkout */}
        {!FREE_OPEN_ACCESS_MODE && (
          <div className="mx-auto mt-6 flex max-w-2xl items-center justify-center">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-2xs">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600"
              />
              <span>
                Tôi đã đọc và đồng ý với{" "}
                <Link href="/legal?tab=refund" className="font-semibold text-blue-600 hover:underline">
                  Chính sách thanh toán &amp; hoàn tiền
                </Link>
                ,{" "}
                <Link href="/legal?tab=terms" className="font-semibold text-blue-600 hover:underline">
                  Điều khoản sử dụng
                </Link>{" "}
                và{" "}
                <Link href="/legal?tab=copyright" className="font-semibold text-blue-600 hover:underline">
                  Nguồn tài liệu
                </Link>{" "}
                của EngHub.
              </span>
            </label>
          </div>
        )}

        {/* Fixed horizontal alignment: floating top badges + uniform header rows */}
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 items-stretch pt-2">
          {PAID_PLAN_LIST.map((plan, idx) => {
            const isPopular = plan.badge === "Phổ biến nhất";
            const isCurrent = entitlements?.effectivePlanId === plan.id && entitlements.isPaidActive;

            return (
              <div
                key={plan.id}
                style={{ animationDelay: `${idx * 45}ms` }}
                className={`eh-animate-in eh-card relative flex flex-col justify-between rounded-2xl border bg-white p-6 ${
                  isPopular
                    ? "border-blue-600 ring-2 ring-blue-100 shadow-md lg:-translate-y-1.5"
                    : "border-slate-200"
                }`}
              >
                {plan.badge && (
                  <span
                    className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-0.5 text-[11px] font-bold shadow-xs ${
                      isPopular
                        ? "bg-blue-600 text-white"
                        : "bg-amber-500 text-white"
                    }`}
                  >
                    {plan.badge}
                  </span>
                )}

                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {plan.name}
                  </h2>

                  <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-h-[42px]">
                    <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                      {plan.priceVnd.toLocaleString("vi-VN")}đ
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      / {plan.durationDays} ngày
                    </span>
                  </div>

                  <p className="mt-1 text-xs font-semibold text-emerald-700 min-h-[18px]">
                    ~{plan.monthlyEquivalentVnd.toLocaleString("vi-VN")}đ/tháng
                    {plan.savingsPercent > 0 ? ` · Tiết kiệm ${plan.savingsPercent}%` : " · Gói 30 ngày"}
                  </p>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 min-h-[36px]">
                    {plan.summary}
                  </p>

                  <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {FREE_OPEN_ACCESS_MODE ? (
                  <Link
                    href="/"
                    className="eh-press mt-6 inline-flex w-full items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    Đang mở miễn phí cho bạn
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={creating !== null}
                    onClick={() => handleCheckout(plan.id as PaidPlanId)}
                    className={`eh-press mt-6 w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${
                      isPopular
                        ? "bg-blue-600 text-white shadow-md shadow-blue-600/20 hover:bg-blue-700"
                        : "border border-slate-300 bg-white text-slate-800 hover:border-blue-600 hover:bg-blue-50/40 hover:text-blue-700"
                    }`}
                  >
                    {creating === plan.id
                      ? "Đang tạo mã QR..."
                      : isCurrent
                        ? "Gia hạn thêm"
                        : "Đăng ký gói này"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Payment Trust Strip */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-2">
            <QrCode className="h-4 w-4 text-blue-600" />
            Hỗ trợ VietQR mọi ngân hàng & MoMo
          </span>
          <span className="inline-flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-500" />
            Kích hoạt tự động trong 30 giây
          </span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Không tự động gia hạn ẩn · Minh bạch 100%
          </span>
        </div>

        {/* Upgraded Comparison Table: sticky header, icons, highlighted Focus column, tooltips */}
        <section className="mt-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-bold text-slate-900">So sánh chi tiết quyền lợi từng gói</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#f8fafc] text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5 font-bold text-slate-800">Tính năng & Quyền lợi</th>
                  <th className="px-4 py-3.5 text-center font-semibold">Free (0đ)</th>
                  <th className="px-4 py-3.5 text-center font-semibold">Starter (49k)</th>
                  <th className="bg-blue-50/80 px-4 py-3.5 text-center font-bold text-blue-700">
                    Focus (79k) ★
                  </th>
                  <th className="px-4 py-3.5 text-center font-semibold">Pro (129k)</th>
                  <th className="px-4 py-3.5 text-center font-semibold">Master (229k)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FEATURE_MATRIX.map((row) => (
                  <tr key={row.label} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      <div className="inline-flex items-center gap-1.5">
                        <span>{row.label}</span>
                        {row.tooltip && (
                          <span
                            title={row.tooltip}
                            className="group relative inline-flex cursor-help text-slate-400 hover:text-blue-600"
                          >
                            <Info className="h-3.5 w-3.5" />
                            <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-56 -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-2 text-[11px] font-normal leading-snug text-white shadow-lg group-hover:block">
                              {row.tooltip}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>
                    {row.vals.map((val, i) => {
                      const isFocusCol = i === 2;
                      return (
                        <td
                          key={i}
                          className={`px-4 py-3.5 text-center ${
                            isFocusCol ? "bg-blue-50/40 font-semibold text-slate-900" : "text-slate-700"
                          }`}
                        >
                          {val === true ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : val === false ? (
                            <span className="inline-flex items-center justify-center text-slate-300">
                              <Minus className="h-4 w-4" />
                            </span>
                          ) : (
                            <span>{val}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="mx-auto mt-14 max-w-3xl">
          <h3 className="text-center text-xl font-bold text-slate-900">
            Câu hỏi thường gặp
          </h3>
          <div className="mt-6 space-y-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50/70"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-blue-600" : ""
                      }`}
                    />
                  </button>
                  <div className="eh-accordion-content" data-open={isOpen}>
                    <div className="eh-accordion-inner">
                      <p className="border-t border-slate-100 px-5 py-3.5 text-xs leading-relaxed text-slate-600">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />

      {/* SePay VietQR Modal */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="eh-pop-in relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>

            {activeOrder.status === "paid" ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  Kích hoạt gói thành công!
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Gói <strong>{activeOrder.planName}</strong> đã được cộng vào tài khoản của bạn.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrder(null);
                    router.push("/");
                  }}
                  className="eh-press mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Vào kho đề ngay
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-blue-600" />
                  <h3 className="text-lg font-bold text-slate-900">
                    Thanh toán VietQR · {activeOrder.planName}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Hệ thống tự động kích hoạt sau 5–30 giây khi nhận đúng số tiền và nội dung chuyển khoản.
                </p>

                <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-200 bg-[#f8fafc] p-4">
                  {activeOrder.qrConfigured && activeOrder.qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeOrder.qrUrl}
                      alt="Mã VietQR SePay"
                      className="h-56 w-56 rounded-lg border border-slate-200 bg-white object-contain"
                    />
                  ) : (
                    <div className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-xs leading-relaxed text-amber-800">
                      <span>Cổng thanh toán QR tự động đang tạm bảo trì. Vui lòng nhắn Zalo hỗ trợ để được kích hoạt nhanh.</span>
                      <a
                        href="https://zalo.me/0916045202"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0068FF] px-3 py-1.5 font-semibold text-white hover:bg-[#0057d9]"
                      >
                        Nhắn Zalo: 0916 045 202
                      </a>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Số tiền chính xác:</span>
                    <span className="font-bold text-slate-900">
                      {activeOrder.amountVnd.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Nội dung CK:</span>
                    <button
                      type="button"
                      onClick={() => copyValue(activeOrder.transferContent)}
                      className="eh-press inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 font-mono font-bold text-blue-700 hover:bg-blue-100"
                    >
                      {activeOrder.transferContent}
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                  {activeOrder.accountNumber && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">
                        {activeOrder.bankName} ({activeOrder.accountName || "Chủ TK"}):
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {activeOrder.accountNumber}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Đơn {activeOrder.refCode} · Đang chờ giao dịch...
                  </span>
                  <button
                    type="button"
                    disabled={rechecking}
                    onClick={() => checkOrderStatus(activeOrder.refCode)}
                    className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${rechecking ? "animate-spin" : ""}`} />
                    Kiểm tra ngay
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
