import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { ZaloFloatingButton } from "@/components/ZaloFloatingButton";

export const metadata: Metadata = {
  title: "EngHub · Kho Đề Tiếng Anh (Vào 10 · THPT · Global Success)",
  description:
    "Kho đề thi Tiếng Anh vào 10 các tỉnh, THPT Quốc Gia và đề kiểm tra Global Success lớp 6–12 kèm đáp án và audio luyện nghe.",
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
    <html lang="vi">
      <body className="antialiased font-sans text-slate-900 bg-[#f8fafc] selection:bg-blue-100 selection:text-blue-900">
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
