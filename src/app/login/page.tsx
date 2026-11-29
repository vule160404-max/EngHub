"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Headphones, FileCheck2, GraduationCap, ShieldCheck, TriangleAlert } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";

const BENEFITS = [
  {
    icon: FileCheck2,
    title: "Đề thi vào 10 và thi THPT",
    desc: "Hơn 490 đề các tỉnh, thành phố, hầu hết có đáp án.",
  },
  {
    icon: Headphones,
    title: "Có file nghe đi kèm",
    desc: "Bấm là nghe được ngay, không cần tải thêm.",
  },
  {
    icon: GraduationCap,
    title: "Tự luyện IELTS mỗi ngày",
    desc: "Viết bài có AI chấm, học từ vựng, sửa lỗi sai, nghe chép.",
  },
];

const STEPS = ["Bấm nút “Đăng nhập bằng Google”", "Chọn tài khoản Google của bạn", "Vào kho đề và chọn đề cần ôn"];

export default function LoginPage() {
  const { firebaseReady, loading, signingIn, profile, authError, signInGoogle } = useAuth();
  const router = useRouter();
  const authBusy = loading || signingIn || Boolean(profile);

  const [inAppBrowser, setInAppBrowser] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    router.prefetch("/");
  }, [router]);

  useEffect(() => {
    if (!loading && profile) {
      router.replace("/");
    }
  }, [loading, profile, router]);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    setInAppBrowser(/Zalo|FBAN|FBAV|FB_IAB|Instagram|TikTok|Line\//i.test(navigator.userAgent));
  }, []);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard may be blocked; the instructions above still apply
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="border-b border-slate-100">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <BrandLogo size="md" showTag={false} />
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
          <section className="eh-animate-in">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-4xl lg:text-5xl">
              Kho đề Tiếng Anh miễn phí cho học sinh
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Tìm đúng đề cần ôn, xem ngay trên điện thoại hoặc máy tính, tải về khi cần. Không quảng cáo, không phải trả tiền.
            </p>

            <ul className="mt-8 space-y-5">
              {BENEFITS.map((b) => {
                const Icon = b.icon;
                return (
                  <li key={b.title} className="flex items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-base font-bold text-slate-900">{b.title}</p>
                      <p className="mt-0.5 text-sm text-slate-600">{b.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="eh-animate-in" style={{ animationDelay: "60ms" }}>
            <div className="rounded-3xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">
                Bắt đầu trong 10 giây
              </h2>

              <ol className="mt-5 space-y-3">
                {STEPS.map((step, i) => (
                  <li key={step} className="flex items-center gap-3 text-sm font-medium text-slate-700">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>

              {inAppBrowser && (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="flex items-center gap-2 font-bold">
                    <TriangleAlert className="h-4 w-4" />
                    Bạn đang mở trong ứng dụng (Zalo, Facebook, TikTok…)
                  </p>
                  <p className="mt-1.5 leading-relaxed">
                    Google có thể không cho đăng nhập ở đây. Hãy mở trang này bằng <strong>Chrome</strong> hoặc <strong>Safari</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="eh-press mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Đã sao chép liên kết" : "Sao chép liên kết để dán vào Chrome"}
                  </button>
                </div>
              )}

              {!firebaseReady && (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Hệ thống đăng nhập đang được cấu hình. Vui lòng thử lại sau ít phút.
                </div>
              )}

              {authError && (
                <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={!firebaseReady || authBusy}
                onClick={signInGoogle}
                className="eh-press mt-6 flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-blue-600 px-4 text-base font-bold text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {authBusy ? (
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                  </span>
                )}
                {profile || signingIn
                  ? "Đang vào kho đề..."
                  : loading
                    ? "Đang kiểm tra..."
                    : "Đăng nhập bằng Google"}
              </button>

              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Không cần mật khẩu, không cần thẻ thanh toán. Khi tiếp tục, bạn đồng ý với{" "}
                  <Link href="/legal?tab=terms" className="font-semibold text-blue-600 hover:underline">
                    Điều khoản
                  </Link>{" "}
                  và{" "}
                  <Link href="/legal?tab=privacy" className="font-semibold text-blue-600 hover:underline">
                    Chính sách bảo mật
                  </Link>
                  .
                </span>
              </p>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
