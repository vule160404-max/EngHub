import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Newsreader, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { ZaloFloatingButton } from "@/components/ZaloFloatingButton";

const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const fontSerif = Newsreader({
  subsets: ["latin", "vietnamese"],
  variable: "--font-serif",
  style: ["normal", "italic"],
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EngHub · Kho Đề Tiếng Anh & Phòng Luyện IELTS AI",
  description:
    "Kho đề thi Tiếng Anh vào 10 các tỉnh, THPT Quốc Gia, Global Success lớp 6–12 và phòng luyện IELTS AI kèm đáp án chi tiết & audio luyện nghe.",
  icons: {
    icon: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${fontSans.variable} ${fontSerif.variable} ${fontMono.variable}`}
    >
      <body className="antialiased font-sans text-[#141413] bg-[#FAF8F5] selection:bg-[#E8E2D5] selection:text-[#141413]">
        <AuthProvider>
          <ToastProvider>
            {children}
            <ZaloFloatingButton />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
