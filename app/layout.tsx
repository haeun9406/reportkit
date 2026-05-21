import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReportKit",
  description: "PPT 자동 정렬, 오탈자 점검, DART 사업보고서 조회 MVP"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
