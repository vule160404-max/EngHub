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
  Flame,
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
    a: "Tự động 100% qua cổng VietQR & Pay-Personal 24/7. Ngay khi bạn quét mã QR chuyển khoản đúng số tiền và nội dung, tài khoản tự động kích hoạt sau 5–15 giây mà không cần chờ duyệt.",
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
    a: "Nhắn ngay Zalo hỗ trợ 0916 045 202 (hoặc bấm nút Zalo trên màn hình) kèm ảnh chụp giao dịch để Admin kích hoạt ngay trong 1 phút.",
  },
];

export default function PricingPage() {
  const { loading: authLoading, profile, entitlements, authFetch, refreshProfile, signInGoogle } = useAuth();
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
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang tải bảng giá...
      </div>
    );
  }

  const currentPlan = entitlements ? SUBSCRIPTION_PLANS[entitlements.effectivePlanId] : null;
  const countdownMins = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const countdownSecs = String(remainingSec % 60).padStart(2, "0");

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* High-Converting Hero Hook */}
        <div className="eh-animate-in mx-auto max-w-3xl text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-blue-200 bg-blue-50/90 px-3.5 py-1 text-xs font-bold text-blue-700">
            <Crown className="h-3.5 w-3.5 text-blue-600" />
            <span>
              Gói hiện tại: {currentPlan?.name || "Dùng thử"}
              {!entitlements?.isPaidActive &&
                ` · Còn ${entitlements?.freeDownloadsRemaining ?? 10}/10 lượt tải đề miễn phí`}
            </span>
          </div>

          <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Chỉ bằng 1 cốc trà sữa — Mở khóa trọn bộ{" "}
            <span className="text-blue-600">500+ Đề thi, Đáp án &amp; IELTS AI</span>
          </h1>

          <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Không quảng cáo, không phí ẩn, không tự động trừ tiền. Quét mã VietQR kích hoạt tự động chỉ sau <strong>10 giây</strong>.
          </p>

          {/* 3 Instant Value Anchor Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800">
              <Zap className="h-3.5 w-3.5 text-emerald-600" />
              Kích hoạt tự động 24/7 (5–15 giây)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              Thanh toán 1 lần · Không tự gia hạn
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-900">
              <Flame className="h-3.5 w-3.5 text-amber-600" />
              Rẻ hơn photo 2 tập đề giấy
            </span>
          </div>
        </div>

        {error && (
          <div className="mx-auto mt-5 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* 4 Punchy, Decoy-Anchored Pricing Cards */}
        <div className="mt-9 grid items-stretch gap-5 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          {PAID_PLAN_LIST.map((plan, idx) => {
            const isPopular = plan.id === "focus_3m";
            const isBestSaver = plan.id === "master_1y";
            const isCurrent =
              entitlements?.effectivePlanId === plan.id && entitlements.isPaidActive;

            return (
              <div
                key={plan.id}
                style={{ animationDelay: `${idx * 40}ms` }}
                className={`eh-animate-in eh-card relative flex flex-col justify-between rounded-2xl border bg-white p-5 sm:p-6 ${
                  isPopular
                    ? "border-2 border-blue-600 shadow-lg shadow-blue-600/10 ring-4 ring-blue-50 lg:-translate-y-2"
                    : isBestSaver
                      ? "border-amber-300 bg-gradient-to-b from-white to-amber-50/20"
                      : "border-slate-200"
                }`}
              >
                {plan.badge && (
                  <span
                    className={`absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-wide uppercase shadow-xs ${
                      isPopular
                        ? "bg-blue-600 text-white"
                        : "bg-amber-500 text-white"
                    }`}
                  >
                    {isPopular ? "★ Phổ biến nhất · 82% chọn" : plan.badge}
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-slate-900">
                      {plan.name}
                    </h2>
                    {plan.savingsPercent > 0 && (
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        -{plan.savingsPercent}%
                      </span>
                    )}
                  </div>

                  {/* Price + Strikethrough Anchor */}
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-black tracking-tight text-slate-900">
                      {plan.priceVnd.toLocaleString("vi-VN")}đ
                    </span>
                    {plan.originalPriceVnd && (
                      <span className="text-xs font-semibold text-slate-400 line-through">
                        {plan.originalPriceVnd.toLocaleString("vi-VN")}đ
                      </span>
                    )}
                    <span className="text-xs font-medium text-slate-500">
                      / {plan.durationDays} ngày
                    </span>
                  </div>

                  {/* Daily Cost Hook Pill */}
                  <div
                    className={`mt-2 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                      isPopular
                        ? "bg-blue-50 text-blue-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>{plan.hookLine}</span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed font-medium text-slate-600">
                    {plan.summary}
                  </p>

                  <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs font-medium text-slate-700">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            isPopular
                              ? "bg-blue-600 text-white"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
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
                    className={`eh-press flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-extrabold transition-all disabled:opacity-60 ${
                      isPopular
                        ? "bg-blue-600 text-white shadow-md shadow-blue-600/25 hover:bg-blue-700"
                        : isBestSaver
                          ? "bg-slate-900 text-white hover:bg-slate-800"
                          : "border border-slate-300 bg-white text-slate-800 hover:border-blue-600 hover:bg-blue-50/50 hover:text-blue-700"
                    }`}
                  >
                    {creating === plan.id ? (
                      "Đang tạo mã VietQR..."
                    ) : isCurrent ? (
                      "Gia hạn thêm gói này"
                    ) : isPopular ? (
                      <>
                        <span>Mở khóa ngay · 79.000đ</span>
                        <ArrowRight className="h-4 w-4" />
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

        {/* Psychology Decoy Banner: Why 79k is the no-brainer choice */}
        <div className="mt-7 flex flex-col items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 text-white shadow-md sm:flex-row">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
              <QrCode className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-sm font-extrabold">
                Mẹo tiết kiệm: Gói Bứt Phá 3 Tháng (79.000đ) chỉ chênh 30.000đ so với gói 1 tháng
              </p>
              <p className="mt-0.5 text-xs text-blue-100">
                Bạn nhận được <strong>gấp 3 lần thời gian (90 ngày)</strong> + mở khóa quyền <strong>Tải file Đáp án PDF &amp; File nghe MP3</strong> về máy.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating !== null}
            onClick={() => void handleCheckout("focus_3m")}
            className="eh-press shrink-0 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-blue-700 shadow-xs hover:bg-blue-50"
          >
            Quét QR gói 79k ngay
          </button>
        </div>

        {/* Collapsible Comparison Table to keep the page ultra-clean and short */}
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="eh-press inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <span>{showCompare ? "Thu gọn bảng so sánh chi tiết" : "Xem bảng so sánh quyền lợi chi tiết các gói"}</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${showCompare ? "rotate-180" : ""}`} />
          </button>
        </div>

        {showCompare && (
          <section className="eh-animate-in mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#f8fafc] text-slate-600">
                  <tr>
                    <th className="px-5 py-3.5 font-bold text-slate-800">Quyền lợi</th>
                    <th className="px-3 py-3.5 text-center font-semibold">Dùng thử (0đ)</th>
                    <th className="px-3 py-3.5 text-center font-semibold">1 Tháng (49k)</th>
                    <th className="bg-blue-50/80 px-3 py-3.5 text-center font-extrabold text-blue-700">
                      3 Tháng (79k) ★
                    </th>
                    <th className="px-3 py-3.5 text-center font-semibold">6 Tháng (129k)</th>
                    <th className="px-3 py-3.5 text-center font-semibold">1 Năm (229k)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FEATURE_MATRIX.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3 font-semibold text-slate-900">{row.label}</td>
                      {row.vals.map((val, i) => {
                        const isFocusCol = i === 2;
                        return (
                          <td
                            key={i}
                            className={`px-3 py-3 text-center ${
                              isFocusCol ? "bg-blue-50/40 font-bold text-slate-900" : "text-slate-700"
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
        )}

        {/* Short FAQ + Legal footnote */}
        <section className="mx-auto mt-10 max-w-3xl">
          <h3 className="text-center text-base font-extrabold text-slate-900">
            Câu hỏi thường gặp
          </h3>
          <div className="mt-4 space-y-2">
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
                    className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-xs font-bold text-slate-900 hover:bg-slate-50/70 sm:text-sm"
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
                      <p className="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-600">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-500">
            Khi thanh toán, bạn đồng ý với{" "}
            <Link href="/legal?tab=refund" className="font-semibold text-blue-600 hover:underline">
              Chính sách thanh toán
            </Link>{" "}
            và{" "}
            <Link href="/legal?tab=terms" className="font-semibold text-blue-600 hover:underline">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveOrder(null)}
        >
          <div
            className="eh-pop-in relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>

            {activeOrder.status === "paid" ? (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
                <span className="mt-2 inline-block rounded-full bg-emerald-50 px-3 py-0.5 text-[11px] font-extrabold text-emerald-700">
                  Đã nhận chuyển khoản · Tự động kích hoạt thành công
                </span>
                <h3 className="mt-2 text-xl font-extrabold text-slate-900">
                  Đã mở khóa gói {activeOrder.planName}!
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Hệ thống đã tự động mở khóa các tính năng của gói cước trên tài khoản của bạn:
                </p>

                <ul className="mt-3.5 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-left text-xs font-semibold text-slate-800">
                  {(SUBSCRIPTION_PLANS[activeOrder.planId]?.highlights || []).map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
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
                  className="eh-press mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700"
                >
                  Vào kho đề sử dụng ngay
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pr-7">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-5 w-5 text-blue-600" />
                    <h3 className="text-base font-extrabold text-slate-900">
                      Quét mã VietQR · {activeOrder.planName}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                    <Clock className="h-3 w-3" />
                    {countdownMins}:{countdownSecs}
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  Mở ứng dụng Ngân hàng bất kỳ hoặc MoMo quét mã QR bên dưới. Số tiền và nội dung chuyển khoản đã được điền tự động.
                </p>

                <div className="mt-3.5 flex flex-col items-center rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5">
                  {activeOrder.qrConfigured && activeOrder.qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeOrder.qrUrl}
                      alt="Mã VietQR NAPAS 247"
                      className="h-60 w-auto rounded-xl border border-slate-200 bg-white object-contain p-1.5 shadow-2xs"
                    />
                  ) : (
                    <div className="flex w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-xs leading-relaxed text-amber-900">
                      <p className="font-bold">
                        {profile?.role === "admin"
                          ? "Bạn chưa điền Số tài khoản nhận tiền VietQR trong mục Quản trị → Đơn nâng cấp."
                          : "Cổng QR tự động đang cập nhật tài khoản nhận. Bạn hãy nhắn Zalo để mở khóa ngay trong 1 phút:"}
                      </p>
                      {profile?.role === "admin" ? (
                        <Link
                          href="/admin?tab=orders"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 font-bold text-white hover:bg-blue-700"
                        >
                          Cấu hình Số tài khoản &amp; Pay-Personal ngay
                        </Link>
                      ) : (
                        <a
                          href="https://zalo.me/0916045202"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0068FF] px-3.5 py-2 font-bold text-white hover:bg-[#0057d9]"
                        >
                          Nhắn Zalo kích hoạt: 0916 045 202
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Số tiền chính xác:</span>
                    <button
                      type="button"
                      onClick={() => copyValue(String(activeOrder.amountVnd), "số tiền")}
                      className="inline-flex items-center gap-1 font-extrabold text-slate-900 hover:text-blue-600"
                    >
                      {activeOrder.amountVnd.toLocaleString("vi-VN")}đ
                      <Copy className="h-3 w-3 text-slate-400" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Nội dung CK (bắt buộc):</span>
                    <button
                      type="button"
                      onClick={() => copyValue(activeOrder.transferContent, "nội dung chuyển khoản")}
                      className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1 font-mono text-xs font-bold text-white hover:bg-blue-700"
                    >
                      {activeOrder.transferContent}
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>

                  {activeOrder.accountNumber && (
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-slate-500">
                        {activeOrder.bankName} ({activeOrder.accountName || "Chủ TK"}):
                      </span>
                      <button
                        type="button"
                        onClick={() => copyValue(activeOrder.accountNumber || "", "số tài khoản")}
                        className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 hover:text-blue-600"
                      >
                        {activeOrder.accountNumber}
                        <Copy className="h-3 w-3 text-slate-400" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <span className="h-2 w-2 animate-ping rounded-full bg-emerald-500" />
                    Tự động kiểm tra giao dịch mỗi 5 giây...
                  </span>
                  <button
                    type="button"
                    disabled={rechecking}
                    onClick={() => void checkOrderStatus(activeOrder.refCode)}
                    className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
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
