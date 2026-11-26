"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";
import { PAID_PLAN_LIST } from "@/lib/plans";

export default function LoginPage() {
  const { firebaseReady, loading, profile, authError, signInGoogle } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && profile) {
      router.replace("/");
    }
  }, [loading, profile, router]);

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo size="md" showTag />
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Vào 10 · THPT QG · Global Success
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="eh-animate-in lg:col-span-7">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <Sparkles className="h-3.5 w-3.5" />
              497+ đề thi chuẩn · Tặng ngay 10 lượt tải miễn phí
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0d3166] sm:text-4xl">
              Thư viện đề thi &amp; tài liệu Tiếng Anh gọn nhẹ, xem và tải ngay.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Tổng hợp đề thi chính thức, đề sở các tỉnh, nguồn Vũ Mai Phương, Lời Giải Hay và trọn bộ đề giữa kỳ, cuối kỳ, ôn tập theo chương trình Global Success kèm đáp án PDF &amp; file nghe luyện tập.
            </p>

            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-blue-600 shrink-0" />
                Tặng ngay <strong>10 lượt tải đề PDF miễn phí</strong> khi đăng nhập
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-blue-600 shrink-0" />
                Đề thi, Đáp án và File nghe đi kèm nhau — xem hoặc tải về dễ dàng
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-blue-600 shrink-0" />
                Lọc nhanh theo 63 tỉnh thành, khối lớp 6–12, kỳ thi &amp; năm học
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-blue-600 shrink-0" />
                Nâng cấp linh hoạt qua mã QR ngân hàng, tự kích hoạt sau 30 giây
              </li>
            </ul>
          </div>

          <div className="eh-animate-in lg:col-span-5" style={{ animationDelay: "70ms" }}>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
              <div className="mb-4">
                <BrandLogo size="lg" showTag={false} />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Đăng nhập để vào kho đề</h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Chỉ cần 1 chạm bằng tài khoản Google — nhận ngay <strong>10 lượt mở khóa đề miễn phí</strong>.
              </p>

              {!firebaseReady && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  Hệ thống đăng nhập Google đang được cấu hình. Vui lòng thử lại sau ít phút.
                </div>
              )}

              {authError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={!firebaseReady || loading}
                onClick={signInGoogle}
                className="eh-press mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-xs hover:border-blue-400 hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{loading ? "Đang kiểm tra đăng nhập..." : "Tiếp tục với Google"}</span>
              </button>

              <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Đăng nhập an toàn qua Google · Không cần tạo mật khẩu mới.</span>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Bằng việc tiếp tục, bạn đồng ý với{" "}
                <Link href="/legal?tab=terms" className="font-semibold text-blue-600 hover:underline">
                  Điều khoản sử dụng
                </Link>{" "}
                và{" "}
                <Link href="/legal?tab=privacy" className="font-semibold text-blue-600 hover:underline">
                  Chính sách bảo mật
                </Link>{" "}
                của EngHub.
              </p>
            </div>
          </div>
        </div>

        <section className="mt-16">
          <div className="mb-7 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900">Bảng giá nâng cấp minh bạch</h2>
            <span className="text-xs text-slate-500">Dùng hết 10 lượt miễn phí mới cần nâng cấp</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 pt-2">
            {PAID_PLAN_LIST.map((plan, idx) => {
              const isPopular = plan.badge === "Phổ biến nhất";
              return (
                <div
                  key={plan.id}
                  style={{ animationDelay: `${(idx + 1) * 45}ms` }}
                  className={`eh-animate-in eh-card relative rounded-xl border bg-white p-5 ${
                    isPopular
                      ? "border-blue-500 ring-2 ring-blue-100"
                      : "border-slate-200"
                  }`}
                >
                  {plan.badge && (
                    <span
                      className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-bold shadow-xs ${
                        isPopular ? "bg-blue-600 text-white" : "bg-amber-500 text-white"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                  <div className="pt-1 text-sm font-bold text-slate-900">{plan.name}</div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-slate-900">
                      {(plan.priceVnd / 1000).toFixed(0)}k
                    </span>
                    <span className="text-xs text-slate-500">/ {plan.durationDays} ngày</span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                    {plan.highlights.slice(0, 3).map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
