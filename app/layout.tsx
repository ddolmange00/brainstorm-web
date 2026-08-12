import type { Metadata } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// 데이터/메타(작성자·시각·개수)의 가독성을 높이는 모노 폰트.
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "팀 브레인스토밍 툴",
  description: "팀원들과 함께 아이디어를 마인드맵으로 펼치는 브레인스토밍 보드",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={`h-full ${mono.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
