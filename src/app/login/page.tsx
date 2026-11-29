"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  Check,
  Columns2,
  Download,
  FileCheck2,
  FolderHeart,
  Gift,
  Headphones,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";

const QUICK_SUGGESTIONS = [
  "Vào 10 Hà Nội",
  "THPT Quốc Gia",
  "Có Audio MP3",
  "Đề chính thức",
];

const SAMPLE_EXAMS = [
  {
    code: "HN 001",
    level: "Thi vào 10",
    title: "Đề Thi Vào 10 Hà Nội — Chuẩn cấu trúc Sở GD&ĐT",
    source: "Sở GD&ĐT Hà Nội",
    tags: ["Đáp án PDF", "Chính thức"],
    year: "2025–2026",
  },
  {
    code: "TPHCM 012",
    level: "Thi vào 10",
    title: "Đề Tuyển Sinh Lớp 10 TP. Hồ Chí Minh (Kèm lời giải)",
    source: "Sở GD&ĐT TP.HCM",
    tags: ["Đáp án PDF", "Chi tiết"],
    year: "2025–2026",
  },
  {
    code: "THPT 005",
    level: "THPT Quốc Gia",
    title: "Đề Ôn Thi Tốt Nghiệp THPT Tiếng Anh (Form 2025)",
    source: "Bộ GD&ĐT · Tổng hợp",
    tags: ["Đáp án PDF", "Form mới"],
    year: "2025–2026",
  },
  {
    code: "VMPHN 003",
    level: "Thi vào 10",
    title: "Bộ Đề Luyện Thi Vào 10 — Cô Vũ Mai Phương",
    source: "Vũ Mai Phương · Hà Nội",
    tags: ["Đáp án PDF", "Chọn lọc"],
    year: "2025–2026",
  },
  {
    code: "GS9 GK1",
    level: "Global Success 9",
    title: "Đề Kiểm Tra Giữa Kỳ 1 Tiếng Anh 9 Global Success",
    source: "Global Success · Lớp 9",
    tags: ["Đáp án PDF", "Audio MP3"],
    year: "2025–2026",
  },
  {
    code: "LGH 018",
    level: "THPT Quốc Gia",
    title: "Đề Thi Thử THPT Tiếng Anh — Nguồn Lời Giải Hay",
    source: "Lời Giải Hay",
    tags: ["Đáp án PDF", "Giải thích"],
    year: "2025–2026",
  },
];

const FEATURES = [
  {
    icon: Download,
    color: "bg-blue-50 text-blue-600",
    title: "Tải không giới hạn Đề + Đáp án + Audio",
    desc: "Mở khóa trọn vẹn mọi trang PDF sắc nét, tải Đề thi, Đáp án chi tiết và File nghe MP3 miễn phí 100%.",
  },
  {
    icon: Columns2,
    color: "bg-indigo-50 text-indigo-600",
    title: "Xem song song Đề & Đáp án",
    desc: "Chia đôi màn hình đặt Đề bên trái và Đáp án bên phải để tự chấm bài và đối chiếu ngay trong 1 cửa sổ.",
  },
  {
    icon: Moon,
    color: "bg-emerald-50 text-emerald-600",
    title: "Đọc ban đêm & Đồng hồ bấm giờ",
    desc: "Tích hợp chế độ đọc nền tối dịu mắt và đồng hồ đếm ngược 60/90 phút ngay trên thanh công cụ PDF.",
  },
  {
    icon: FolderHeart,
    color: "bg-amber-50 text-amber-600",
    title: "Thư mục cá nhân & Tải trọn bộ ZIP",
    desc: "Lưu đề yêu thích vào thư mục môn học, ghi chú lỗi sai và tải gộp hàng loạt nhiều đề chỉ với 1 chạm.",
  },
];

export default function LoginPage() {
  const { firebaseReady, loading, signingIn, profile, authError, signInGoogle } = useAuth();
  const router = useRouter();
  const [heroQuery, setHeroQuery] = useState("");
  const authBusy = loading || signingIn || Boolean(profile);

  useEffect(() => {
    router.prefetch("/");
  }, [router]);

  useEffect(() => {
    if (!loading && profile) {
      const savedQ =
        typeof window !== "undefined" ? sessionStorage.getItem("enghub_pending_q") : null;
      if (savedQ) {
        sessionStorage.removeItem("enghub_pending_q");
        router.replace(`/?q=${encodeURIComponent(savedQ)}`);
      } else {
        router.replace("/");
      }
    }
  }, [loading, profile, router]);

  function handleHeroSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = heroQuery.trim();
    if (q && typeof window !== "undefined") {
      sessionStorage.setItem("enghub_pending_q", q);
    }
    if (firebaseReady && !loading) {
      signInGoogle();
    } else {
      document.getElementById("kho-de-mau")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  function handleQuickChip(chip: string) {
    setHeroQuery(chip);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("enghub_pending_q", chip);
    }
    document.getElementById("kho-de-mau")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f7fe] text-slate-900">
      {/* Top Navbar matching clean landing mockup */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/login" className="eh-press rounded-xl">
            <BrandLogo size="md" showTag />
          </Link>

          <div className="flex items-center gap-4 sm:gap-6">
            <a
              href="#kho-de-mau"
              className="hidden text-xs font-semibold text-slate-600 transition-colors hover:text-blue-600 sm:inline"
            >
              Xem kho đề mẫu
            </a>
            <a
              href="#tinh-nang"
              className="hidden text-xs font-semibold text-slate-600 transition-colors hover:text-blue-600 sm:inline"
            >
              Tính năng nổi bật
            </a>
            <button
              type="button"
              disabled={!firebaseReady || authBusy}
              onClick={signInGoogle}
              className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 disabled:opacity-60"
            >
              <span>{profile || signingIn ? "Đang vào kho đề..." : "Đăng nhập miễn phí"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-b from-[#eff4ff] via-[#f6f9ff] to-[#f8fafc] pb-16 pt-12 sm:pt-16">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-center">
            {/* Left Hero Column */}
            <div className="eh-animate-in lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>497+ đề thi chuẩn 2025–2026 · Miễn phí 100% toàn bộ tính năng</span>
              </div>

              <h1 className="mt-5 text-3xl font-extrabold leading-[1.15] tracking-tight text-slate-950 sm:text-5xl">
                Tìm đúng đề Tiếng Anh cần ôn —{" "}
                <span className="bg-gradient-to-r from-[#2563eb] via-[#3b5bfd] to-[#4f46e5] bg-clip-text text-transparent">
                  xem &amp; tải PDF trong 3 giây.
                </span>
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Tổng hợp đề chính thức các Sở GD, Thi vào 10, THPT Quốc Gia và Global Success (6–12) kèm Đáp án PDF &amp; File nghe MP3. Sạch sẽ, không quảng cáo, không link rút gọn.
              </p>

              {/* Hero Search Bar */}
              <form
                onSubmit={handleHeroSearchSubmit}
                className="mt-6 flex max-w-xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-md shadow-blue-900/5 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100"
              >
                <Search className="ml-3 h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Thử tìm: Vào 10 Hà Nội, THPT QG 2025, Global Success..."
                  className="h-10 flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  className="eh-press shrink-0 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 sm:px-5"
                >
                  Tìm đề ngay
                </button>
              </form>

              {/* Quick Suggestion Chips */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">Gợi ý nhanh:</span>
                {QUICK_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleQuickChip(chip)}
                    className="eh-press rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* 3 Trust Checkmarks */}
              <div className="mt-6 grid max-w-lg gap-2.5 text-xs font-medium text-slate-700 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>Mở miễn phí toàn bộ đề &amp; tính năng</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>Không quảng cáo, không link rác</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>Đủ bộ Đề + Đáp án + Audio</span>
                </div>
              </div>
            </div>

            {/* Right Login Card with Gradient Top Border */}
            <div className="eh-animate-in lg:col-span-5" style={{ animationDelay: "70ms" }}>
              <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl shadow-blue-950/5">
                <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-teal-400" />
                <div className="p-6 sm:p-7">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                    <Gift className="h-3.5 w-3.5" />
                    <span>Mở miễn phí toàn bộ tính năng</span>
                  </div>

                  <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950">
                    Vào kho đề miễn phí ngay
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    Đăng nhập 1 chạm bằng Google để xem trọn trang, tải <strong>Đề + Đáp án PDF &amp; File nghe MP3</strong> hoàn toàn miễn phí.
                  </p>

                  {!firebaseReady && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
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
                    disabled={!firebaseReady || authBusy}
                    onClick={signInGoogle}
                    className="eh-press mt-5 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-xs hover:border-blue-400 hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {authBusy ? (
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
                    ) : (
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
                    )}
                    <span>
                      {profile || signingIn
                        ? "Đang vào kho đề..."
                        : loading
                          ? "Đang kiểm tra đăng nhập..."
                          : "Tiếp tục với Google"}
                    </span>
                  </button>

                  <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>hoặc</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>

                  <a
                    href="#kho-de-mau"
                    className="eh-press flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <span>Xem trước đề mẫu bên dưới</span>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </a>

                  {/* Social Proof Pill */}
                  <div className="mt-5 flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
                    <div className="flex -space-x-2">
                      {[
                        { text: "MA", bg: "bg-blue-600" },
                        { text: "TH", bg: "bg-emerald-600" },
                        { text: "KL", bg: "bg-indigo-600" },
                        { text: "NP", bg: "bg-amber-500" },
                      ].map((av) => (
                        <span
                          key={av.text}
                          className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white ${av.bg}`}
                        >
                          {av.text}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-600">
                      <strong className="text-slate-900">1.200+</strong> học sinh &amp; giáo viên đang ôn luyện
                    </p>
                  </div>

                  <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      An toàn qua Google · Không cần mật khẩu · Không yêu cầu thẻ thanh toán. Khi tiếp tục, bạn đồng ý với{" "}
                      <Link href="/legal?tab=terms" className="font-semibold text-blue-600 hover:underline">
                        Điều khoản
                      </Link>{" "}
                      &amp;{" "}
                      <Link href="/legal?tab=privacy" className="font-semibold text-blue-600 hover:underline">
                        Bảo mật
                      </Link>
                      .
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sample Exams Preview Section */}
        <section id="kho-de-mau" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600">
                <Sparkles className="h-3.5 w-3.5" />
                Kho đề mẫu tiêu biểu
              </span>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                497+ đề thi được phân loại sạch sẽ, dễ tìm
              </h2>
            </div>
            <button
              type="button"
              disabled={!firebaseReady || authBusy}
              onClick={signInGoogle}
              className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {profile || signingIn ? "Đang vào kho đề..." : "Mở toàn bộ 497+ đề ngay"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SAMPLE_EXAMS.map((item, idx) => (
              <button
                key={item.code}
                type="button"
                onClick={signInGoogle}
                style={{ animationDelay: `${idx * 40}ms` }}
                className="eh-animate-in eh-card group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {item.level}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {item.code}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900 group-hover:text-blue-700">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {item.source} · {item.year}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                      >
                        {tag.includes("Audio") ? (
                          <Headphones className="h-2.5 w-2.5" />
                        ) : (
                          <FileCheck2 className="h-2.5 w-2.5" />
                        )}
                        {tag}
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-blue-600 group-hover:translate-x-0.5 transition-transform">
                    Xem ngay →
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Highlights Section */}
        <section id="tinh-nang" className="border-t border-slate-200/80 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                Miễn phí 100% — Không giới hạn
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                Trọn bộ công cụ luyện đề cao cấp, mở sẵn cho mọi học viên
              </h2>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f, idx) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="eh-animate-in eh-card rounded-2xl border border-slate-200 bg-[#f8fafc] p-5"
                  >
                    <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${f.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-slate-900">{f.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
