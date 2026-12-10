import type { Metadata } from "next";
import "./globals.css";
import InvitePasswordSetup from "../components/auth/invite-password-setup";
import SessionGuard from "../components/auth/session-guard";
import SiteHeader from "../components/site-header";
import SiteFooter from "../components/site-footer";

export const metadata: Metadata = {
  title: "The Scrambled | CLB Rubik NTH",
  description: "Câu lạc bộ Rubik trường THPT Nguyễn Thượng Hiền.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body><InvitePasswordSetup><SessionGuard><SiteHeader />{children}<SiteFooter /></SessionGuard></InvitePasswordSetup></body>
    </html>
  );
}
