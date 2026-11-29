"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Minus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useToast } from "@/components/ToastProvider";
import { PAID_PLAN_LIST, PaidPlanId, SUBSCRIPTION_PLANS } from "@/lib/plans";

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
  vietQrPayload?: string;
  qrConfigured: boolean;
  bankCode?: string;
  bankName: string;
  bankLogo?: string;
  accountNumber: string | null;
  accountName: string | null;
}

interface MatrixRow {
  label: string;
  vals: Array<boolean | string>;
}

const FEATURE_MATRIX: MatrixRow[] = [
  {
    label: "Tải Đề thi PDF",
    vals: ["10 đề đầu", "30 đề/ngày", "60 đề/ngày", "120 đề/ngày", "300 đề/ngày"],
  },
  {
    label: "Đáp án & Lời giải chi tiết",
    vals: ["Đề đã mở", "Xem trên web", "Xem + Tải PDF", "Xem + Tải PDF", "Xem + Tải PDF"],
  },
  {
    label: "File nghe luyện tập (Audio MP3)",
    vals: ["Nghe thử 30s", "Nghe trọn bài", "Nghe + Tải MP3", "Nghe + Tải MP3", "Nghe + Tải MP3"],
  },
  {
    label: "Phòng luyện IELTS AI (Chấm Writing, Từ vựng SM-2)",
    vals: ["Cơ bản", true, true, true, true],
  },
  {
    label: "Chế độ Tập trung (Làm tối xung quanh, sáng đề)",
    vals: [false, false, true, true, true],
  },
  {
    label: "Xem song song (Đề bên trái | Đáp án bên phải)",
    vals: [false, false, false, true, true],
  },
  {
    label: "Tải gộp nhiều đề cùng lúc (File nén ZIP)",
    vals: [false, false, false, "10 đề/lần", "30 đề/lần"],
  },
];

const FAQ_ITEMS = [
  {
    q: "Chuyển khoản xong bao lâu thì tài khoản được mở khóa?",
    a: "Tự động 100% qua cổng VietQR & Pay-Personal 24/7. Ngay khi bạn quét mã QR chuyển khoản đúng số tiền và nội dung, tài khoản tự động kích hoạt đúng gói của bạn sau 5–15 giây.",
  },
  {
    q: "Có bị tự động trừ tiền gia hạn hàng tháng không?",
    a: "Hoàn toàn không. Bạn chỉ thanh toán 1 lần duy nhất cho gói mình chọn, không lưu thẻ và không bao giờ tự động trừ tiền.",
  },
  {
    q: "Đang dùng gói thấp muốn nâng cấp lên gói cao hơn thì sao?",
    a: "Bạn được nâng cấp ngay lập tức và toàn bộ số ngày còn dư của gói cũ sẽ được cộng dồn vào thời hạn mới.",
  },
  {
    q: "Chuyển khoản nhầm nội dung hoặc cần hỗ trợ gấp thì làm sao?",
    a: "Nhắn ngay Zalo hỗ trợ 0916 045 202 (nút Zalo góc dưới màn hình) kèm ảnh chụp giao dịch để Admin kích hoạt ngay trong 1 phút.",
  },
];

export default function PricingPage() {
  const {
    loading: authLoading,
    profile,
    entitlements,
    authFetch,
    refreshProfile,
    signInGoogle,
  } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [activeOrder, setActiveOrder] = useState<OrderPayload | null>(null);
  const [creating, setCreating] = useState<PaidPlanId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [remainingSec, setRemainingSec] = useState<number>(1800);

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
    const pollTimer = setInterval(() => {
      void checkOrderStatus(activeOrder.refCode);
    }, 3000);
    return () => clearInterval(pollTimer);
  }, [activeOrder, checkOrderStatus]);

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "pending") return;
    const updateClock = () => {
      const sec = Math.max(0, Math.floor((activeOrder.expiresAtMs - Date.now()) / 1000));
      setRemainingSec(sec);
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, [activeOrder]);

  async function handleCheckout(planId: PaidPlanId) {
    if (!profile) {
      showToast("Vui lòng đăng nhập Google trước khi mở mã QR thanh toán.", "info");
      await signInGoogle();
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

  function copyValue(value: string, label: string) {
    navigator.clipboard.writeText(value);
    showToast(`Đã sao chép ${label}!`, "success");
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm text-[#858178]">
        Đang tải bảng giá...
      </div>
    );
  }

  const currentPlan = entitlements ? SUBSCRIPTION_PLANS[entitlements.effectivePlanId] : null;
  const countdownMins = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const countdownSecs = String(remainingSec % 60).padStart(2, "0");

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-9 sm:px-6 sm:py-12">
        {/* Minimalist Editorial Header + Value Hook */}
        <div className="eh-animate-in mx-auto max-w-3xl text-center">
          <div className="eh-mono inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#E6E1D8] bg-white px-3.5 py-1 text-[11px] font-medium text-[#57544E]">
            <Crown className="h-3.5 w-3.5 text-[#C6613F]" />
            <span>
              Gói hiện tại: <strong className="text-[#141413]">{currentPlan?.name || "Dùng thử"}</strong>
              {!entitlements?.isPaidActive &&
                ` · Còn ${entitlements?.freeDownloadsRemaining ?? 10}/10 lượt mở đề miễn phí`}
            </span>
          </div>

          <h1 className="eh-serif mt-4 text-3xl font-semibold tracking-tight text-[#141413] sm:text-5xl">
            Đầu tư nhỏ như một cốc trà sữa. Mở khóa trọn bộ kho đề &amp; IELTS AI.
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#57544E]">
            Thanh toán một lần duy nhất qua mã VietQR. Hệ thống tự động nhận diện giao dịch và kích hoạt đúng gói cước của bạn chỉ sau <strong>10 giây</strong>.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-[#57544E]">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E1D8] bg-white px-2.5 py-1">
              <Zap className="h-3.5 w-3.5 text-[#C6613F]" />
              Kích hoạt tự động 24/7
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E1D8] bg-white px-2.5 py-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#23633D]" />
              Không tự động gia hạn
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E1D8] bg-white px-2.5 py-1">
              <Sparkles className="h-3.5 w-3.5 text-[#C6613F]" />
              Rẻ hơn photo 2 tập đề giấy
            </span>
          </div>
        </div>

        {error && (
          <div className="mx-auto mt-5 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* 4 Minimalist Editorial Pricing Cards */}
        <div className="mt-10 grid items-stretch gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          {PAID_PLAN_LIST.map((plan, idx) => {
            const isPopular = plan.id === "focus_3m";
            const isCurrent =
              entitlements?.effectivePlanId === plan.id && entitlements.isPaidActive;

            return (
              <div
                key={plan.id}
                style={{ animationDelay: `${idx * 35}ms` }}
                className={`eh-animate-in eh-card relative flex flex-col justify-between rounded-2xl border p-5 sm:p-6 ${
                  isPopular
                    ? "border-2 border-[#141413] bg-white shadow-md lg:-translate-y-1.5"
                    : "border-[#E6E1D8] bg-white"
                }`}
              >
                {plan.badge && (
                  <span
                    className={`eh-mono absolute -top-3 left-5 rounded-full px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      isPopular
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "border border-[#E5C1B5] bg-[#FDF2EE] text-[#9E3F20]"
                    }`}
                  >
                    {isPopular ? "★ Phổ biến nhất · 82% chọn" : plan.badge}
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#141413]">
                      {plan.name}
                    </h2>
                    {plan.savingsPercent > 0 && (
                      <span className="eh-mono rounded bg-[#EEF5F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#23633D]">
                        -{plan.savingsPercent}%
                      </span>
                    )}
                  </div>

                  {/* Price + Strikethrough Anchor */}
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="eh-serif text-3xl font-semibold tracking-tight text-[#141413]">
                      {plan.priceVnd.toLocaleString("vi-VN")}đ
                    </span>
                    {plan.originalPriceVnd && (
                      <span className="eh-mono text-xs text-[#858178] line-through">
                        {plan.originalPriceVnd.toLocaleString("vi-VN")}đ
                      </span>
                    )}
                    <span className="eh-mono text-[11px] text-[#858178]">
                      / {plan.durationDays}d
                    </span>
                  </div>

                  {/* Daily Cost Hook Pill */}
                  <div
                    className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      isPopular
                        ? "bg-[#FDF2EE] text-[#9E3F20]"
                        : "bg-[#F3F0EA] text-[#57544E]"
                    }`}
                  >
                    <span>{plan.hookLine}</span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-[#57544E]">
                    {plan.summary}
                  </p>

                  <ul className="mt-4 space-y-2.5 border-t border-[#EFECE6] pt-4 text-xs text-[#141413]">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6613F]" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    disabled={creating !== null}
                    onClick={() => void handleCheckout(plan.id as PaidPlanId)}
                    className={`eh-press flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all disabled:opacity-60 ${
                      isPopular
                        ? "bg-[#141413] text-[#FAF8F5] hover:bg-[#2C2B28]"
                        : "border border-[#D4CEC3] bg-[#FAF8F5] text-[#141413] hover:border-[#141413] hover:bg-white"
                    }`}
                  >
                    {creating === plan.id ? (
                      "Đang tạo mã VietQR..."
                    ) : isCurrent ? (
                      "Gia hạn thêm gói này"
                    ) : isPopular ? (
                      <>
                        <span>Mở khóa ngay · 79.000đ</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      `Chọn gói ${plan.priceVnd / 1000}k`
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Minimalist Decoy Callout */}
        <div className="mt-7 flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#E6E1D8] bg-white px-6 py-4 sm:flex-row">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5C1B5] bg-[#FDF2EE] text-[#C6613F]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#141413] sm:text-sm">
                Gợi ý tối ưu: Gói Bứt Phá 3 Tháng (79.000đ) chỉ chênh 30.000đ so với gói 1 tháng
              </p>
              <p className="mt-0.5 text-xs text-[#57544E]">
                Bạn nhận được <strong>gấp 3 thời gian (90 ngày)</strong> + mở khóa tải <strong>Đáp án PDF, Audio MP3 &amp; Chế độ Tập trung</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating !== null}
            onClick={() => void handleCheckout("focus_3m")}
            className="eh-press shrink-0 rounded-xl bg-[#C6613F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE5233]"
          >
            Quét QR gói 79k
          </button>
        </div>

        {/* Collapsible Comparison Table */}
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="eh-press inline-flex items-center gap-2 rounded-xl border border-[#E6E1D8] bg-white px-4 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
          >
            <span>
              {showCompare
                ? "Thu gọn bảng so sánh quyền lợi"
                : "Xem bảng so sánh quyền lợi chi tiết các gói"}
            </span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showCompare ? "rotate-180" : ""}`} />
          </button>
        </div>

        {showCompare && (
          <section className="eh-animate-in mt-4 overflow-hidden rounded-2xl border border-[#E6E1D8] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-[#E6E1D8] bg-[#F3F0EA] text-[#57544E]">
                  <tr>
                    <th className="px-5 py-3 font-semibold text-[#141413]">Quyền lợi</th>
                    <th className="px-3 py-3 text-center font-medium">Dùng thử (0đ)</th>
                    <th className="px-3 py-3 text-center font-medium">1 Tháng (49k)</th>
                    <th className="bg-[#FDF2EE] px-3 py-3 text-center font-semibold text-[#9E3F20]">
                      3 Tháng (79k) ★
                    </th>
                    <th className="px-3 py-3 text-center font-medium">6 Tháng (129k)</th>
                    <th className="px-3 py-3 text-center font-medium">1 Năm (229k)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {FEATURE_MATRIX.map((row) => (
                    <tr key={row.label} className="hover:bg-[#FAF8F5]">
                      <td className="px-5 py-3 font-medium text-[#141413]">{row.label}</td>
                      {row.vals.map((val, i) => {
                        const isFocusCol = i === 2;
                        return (
                          <td
                            key={i}
                            className={`px-3 py-3 text-center ${
                              isFocusCol ? "bg-[#FDF2EE]/40 font-semibold text-[#141413]" : "text-[#57544E]"
                            }`}
                          >
                            {val === true ? (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#EEF5F0] text-[#23633D]">
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            ) : val === false ? (
                              <span className="inline-flex items-center justify-center text-[#D4CEC3]">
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
        )}

        {/* Short FAQ + Legal footnote */}
        <section className="mx-auto mt-10 max-w-3xl">
          <h3 className="eh-serif text-center text-xl font-semibold text-[#141413]">
            Câu hỏi thường gặp
          </h3>
          <div className="mt-4 space-y-2">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-xl border border-[#E6E1D8] bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-xs font-semibold text-[#141413] hover:bg-[#FAF8F5] sm:text-sm"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#858178] transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-[#141413]" : ""
                      }`}
                    />
                  </button>
                  <div className="eh-accordion-content" data-open={isOpen}>
                    <div className="eh-accordion-inner">
                      <p className="border-t border-[#EFECE6] px-4 py-3 text-xs leading-relaxed text-[#57544E]">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-5 text-center text-[11px] text-[#858178]">
            Khi thanh toán, bạn đồng ý với{" "}
            <Link href="/legal?tab=refund" className="font-semibold text-[#141413] underline">
              Chính sách thanh toán
            </Link>{" "}
            và{" "}
            <Link href="/legal?tab=terms" className="font-semibold text-[#141413] underline">
              Điều khoản sử dụng
            </Link>{" "}
            của EngHub.
          </p>
        </section>
      </main>

      <Footer />

      {/* VietQR & Pay-Personal Instant Checkout Modal */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveOrder(null)}
        >
          <div
            className="eh-pop-in relative w-full max-w-md rounded-2xl border border-[#E6E1D8] bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-[#858178] hover:bg-[#F3F0EA] hover:text-[#141413]"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>

            {activeOrder.status === "paid" ? (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#23633D]" />
                <span className="eh-mono mt-2 inline-block rounded-full bg-[#EEF5F0] px-3 py-0.5 text-[11px] font-semibold text-[#23633D]">
                  Đã nhận chuyển khoản · Tự động kích hoạt thành công
                </span>
                <h3 className="eh-serif mt-2 text-2xl font-semibold text-[#141413]">
                  Đã mở khóa gói {activeOrder.planName}
                </h3>
                <p className="mt-1 text-xs text-[#57544E]">
                  Các tính năng của gói cước đã được kích hoạt tự động trên tài khoản của bạn:
                </p>

                <ul className="mt-3.5 space-y-2 rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] p-3.5 text-left text-xs font-medium text-[#141413]">
                  {(SUBSCRIPTION_PLANS[activeOrder.planId]?.highlights || []).map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#23633D]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => {
                    setActiveOrder(null);
                    router.push("/");
                  }}
                  className="eh-press mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#141413] px-6 py-3 text-xs font-semibold text-[#FAF8F5] hover:bg-[#2C2B28]"
                >
                  Vào kho đề sử dụng ngay
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pr-7">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-[#C6613F]" />
                    <h3 className="text-sm font-semibold text-[#141413]">
                      Quét mã VietQR · {activeOrder.planName}
                    </h3>
                  </div>
                  <span className="eh-mono inline-flex items-center gap-1 rounded-md border border-[#E6E1D8] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-semibold text-[#141413]">
                    <Clock className="h-3 w-3 text-[#C6613F]" />
                    {countdownMins}:{countdownSecs}
                  </span>
                </div>

                <p className="mt-1 text-xs text-[#57544E]">
                  Mở ứng dụng Ngân hàng bất kỳ quét mã QR bên dưới. Số tiền và nội dung chuyển khoản đã được điền sẵn.
                </p>

                <div className="mt-3.5 flex flex-col items-center rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] p-3.5">
                  {activeOrder.qrConfigured && activeOrder.qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeOrder.qrUrl}
                      alt="Mã VietQR NAPAS 247"
                      className="h-60 w-auto rounded-lg border border-[#E6E1D8] bg-white object-contain p-1.5"
                    />
                  ) : (
                    <div className="flex w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#E5C1B5] bg-[#FDF2EE] p-4 text-center text-xs leading-relaxed text-[#9E3F20]">
                      <p className="font-semibold">
                        {profile?.role === "admin"
                          ? "Bạn chưa điền Số tài khoản nhận tiền VietQR trong mục Quản trị → Đơn nâng cấp."
                          : "Cổng QR tự động đang cập nhật tài khoản nhận. Bạn hãy nhắn Zalo để mở khóa ngay trong 1 phút:"}
                      </p>
                      {profile?.role === "admin" ? (
                        <Link
                          href="/admin?tab=orders"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-3.5 py-2 font-semibold text-white"
                        >
                          Cấu hình Số tài khoản &amp; Pay-Personal
                        </Link>
                      ) : (
                        <a
                          href="https://zalo.me/0916045202"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#141413] px-3.5 py-2 font-semibold text-white"
                        >
                          Nhắn Zalo kích hoạt: 0916 045 202
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3.5 space-y-2 rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#57544E]">Số tiền chính xác:</span>
                    <button
                      type="button"
                      onClick={() => copyValue(String(activeOrder.amountVnd), "số tiền")}
                      className="eh-mono inline-flex items-center gap-1 font-semibold text-[#141413] hover:text-[#C6613F]"
                    >
                      {activeOrder.amountVnd.toLocaleString("vi-VN")}đ
                      <Copy className="h-3 w-3 text-[#858178]" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#57544E]">Nội dung CK (bắt buộc):</span>
                    <button
                      type="button"
                      onClick={() => copyValue(activeOrder.transferContent, "nội dung chuyển khoản")}
                      className="eh-press eh-mono inline-flex items-center gap-1.5 rounded-md bg-[#141413] px-2.5 py-1 text-xs font-semibold text-[#FAF8F5] hover:bg-[#2C2B28]"
                    >
                      {activeOrder.transferContent}
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>

                  {activeOrder.accountNumber && (
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[#57544E]">
                        {activeOrder.bankName} ({activeOrder.accountName || "Chủ TK"}):
                      </span>
                      <button
                        type="button"
                        onClick={() => copyValue(activeOrder.accountNumber || "", "số tài khoản")}
                        className="eh-mono inline-flex items-center gap-1 font-semibold text-[#141413] hover:text-[#C6613F]"
                      >
                        {activeOrder.accountNumber}
                        <Copy className="h-3 w-3 text-[#858178]" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#23633D]">
                    <span className="h-2 w-2 animate-ping rounded-full bg-[#23633D]" />
                    Tự động kiểm tra mỗi 3 giây...
                  </span>
                  <button
                    type="button"
                    disabled={rechecking}
                    onClick={() => void checkOrderStatus(activeOrder.refCode)}
                    className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#FAF8F5]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${rechecking ? "animate-spin" : ""}`} />
                    Tôi đã chuyển khoản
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
