"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  FileCheck2,
  GraduationCap,
  Headphones,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";
import { WorkspaceLoader } from "@/components/WorkspaceLoader";

const BENEFITS = [
  {
    code: "01",
    icon: FileCheck2,
    title: "500+ Đề vào 10 & THPT",
    desc: "Đề chính thức và thi thử các tỉnh, kèm đáp án chi tiết.",
  },
  {
    code: "02",
    icon: Headphones,
    title: "Đọc đề & Nghe Audio trực tiếp",
    desc: "Hiển thị sắc nét trên mọi thiết bị, tích hợp sẵn file nghe.",
  },
  {
    code: "03",
    icon: GraduationCap,
    title: "Luyện IELTS AI",
    desc: "Chấm Writing tự động, thẻ từ SM-2, sửa lỗi & nghe chép.",
  },
];

export default function LoginPage() {
  const { firebaseReady, loading, signingIn, bootstrapPending, profile, authError, signInGoogle } = useAuth();
  const router = useRouter();
  const authBusy = loading || signingIn || bootstrapPending || Boolean(profile);

  const [inAppBrowser, setInAppBrowser] = useState(false);
  const [copied, setCopied] = useState(false);
  const [redirectingAfterLogin, setRedirectingAfterLogin] = useState(false);

  useEffect(() => {
    router.prefetch("/");
  }, [router]);

  useEffect(() => {
    if (!loading && profile && !bootstrapPending) {
      setRedirectingAfterLogin(true);
      const t = window.setTimeout(() => {
        router.replace("/");
      }, 650);
      return () => window.clearTimeout(t);
    }
  }, [loading, profile, bootstrapPending, router]);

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
      // ignore clipboard errors
    }
  }

  if (signingIn || bootstrapPending || profile || redirectingAfterLogin) {
    return (
      <WorkspaceLoader
        title={
          profile
            ? `Xin chào ${profile.displayName.trim().split(/\s+/).slice(-1)[0] || "bạn"}`
            : "Đang xác thực tài khoản Google"
        }
        subtitle="Đang đồng bộ kho đề thi, tủ sách cá nhân & tiến độ IELTS của bạn..."
        stepText={profile ? "WORKSPACE · READY" : "AUTH · VERIFYING"}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5] text-[#141413]">
      <header className="border-b border-[#E6E1D8]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo size="md" showTag />
          <Link
            href="/pricing"
            className="eh-press rounded-lg border border-[#E6E1D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#141413] hover:border-[#141413]"
          >
            Xem bảng giá
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
          <section className="eh-animate-in lg:col-span-7">
            <span className="eh-mono inline-block rounded border border-[#E6E1D8] bg-[#F3F0EA] px-2.5 py-1 text-[11px] font-medium text-[#57544E]">
              ENGHUB
            </span>
            <h1 className="eh-serif mt-3 text-3xl font-semibold leading-tight tracking-tight text-[#141413] sm:text-4xl">
              Kho đề Tiếng Anh &amp; Phòng luyện IELTS
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#57544E]">
              Tặng <strong>10 lượt mở đề PDF miễn phí</strong> khi đăng nhập lần đầu. Đồng bộ lịch sử ôn tập giữa máy tính và điện thoại.
            </p>

            <div className="mt-8 divide-y divide-[#E6E1D8] border-y border-[#E6E1D8]">
              {BENEFITS.map((b) => {
                const Icon = b.icon;
                return (
                  <div key={b.title} className="flex items-start gap-4 py-4">
                    <span className="eh-mono mt-0.5 text-xs font-semibold text-[#C6613F]">
                      /{b.code}
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-[#141413]">{b.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#57544E]">{b.desc}</p>
                    </div>
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#858178]" />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="eh-animate-in lg:col-span-5" style={{ animationDelay: "50ms" }}>
            <div className="rounded-2xl border border-[#E6E1D8] bg-white p-6 sm:p-8">
              <p className="eh-mono text-[11px] font-medium uppercase tracking-wider text-[#858178]">
                Xác thực 1 chạm
              </p>
              <h2 className="eh-serif mt-1 text-2xl font-semibold text-[#141413]">
                Vào không gian học của bạn
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#57544E]">
                Sử dụng tài khoản Google cá nhân để đồng bộ tủ đề đã lưu, tiến độ IELTS và 10 lượt mở khóa đề miễn phí.
              </p>

              {inAppBrowser && (
                <div className="mt-5 rounded-xl border border-[#E5C1B5] bg-[#FDF2EE] p-4 text-xs text-[#9E3F20]">
                  <p className="flex items-center gap-2 font-bold">
                    <TriangleAlert className="h-4 w-4" />
                    Bạn đang mở từ trình duyệt trong ứng dụng (Zalo/Messenger)
                  </p>
                  <p className="mt-1 leading-relaxed">
                    Hãy mở liên kết này bằng <strong>Safari</strong> hoặc <strong>Chrome</strong> để Google cho phép đăng nhập an toàn.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="eh-press mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E5C1B5] bg-white px-3 py-1.5 text-xs font-semibold text-[#9E3F20]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Đã chép liên kết" : "Chép liên kết"}
                  </button>
                </div>
              )}

              {!firebaseReady && (
                <div className="mt-5 rounded-xl border border-[#E5C1B5] bg-[#FDF2EE] p-4 text-xs text-[#9E3F20]">
                  Hệ thống xác thực đang bảo trì. Vui lòng thử lại sau ít phút.
                </div>
              )}

              {authError && (
                <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs leading-relaxed text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={!firebaseReady || authBusy}
                onClick={signInGoogle}
                className="eh-press mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#141413] px-4 text-sm font-semibold text-[#FAF8F5] hover:bg-[#2C2B28] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authBusy ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
                  </span>
                )}
                {profile || signingIn
                  ? "Đang mở kho đề..."
                  : loading
                    ? "Đang kiểm tra..."
                    : "Tiếp tục với Google"}
              </button>

              <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-[#858178]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#23633D]" />
                <span>
                  Không lưu mật khẩu, không tự động thu phí. Khi tiếp tục, bạn đồng ý với{" "}
                  <Link href="/legal?tab=terms" className="font-semibold text-[#141413] underline">
                    Điều khoản
                  </Link>{" "}
                  và{" "}
                  <Link href="/legal?tab=privacy" className="font-semibold text-[#141413] underline">
                    Bảo mật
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
