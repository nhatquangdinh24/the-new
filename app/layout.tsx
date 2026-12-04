import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "The Scrambled | CLB Rubik NTH",
  description: "Câu lạc bộ Rubik trường THPT Nguyễn Thượng Hiền.",
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="vi"><body>{children}</body></html>;
}