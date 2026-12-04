"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  return <main className="auth-page">
    <div className="auth-shell panel">
      <Link href="/" className="auth-back"><ArrowLeft size={17}/> Về trang chủ</Link>
      <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84}/>
      <h1>{mode === "login" ? "Đăng nhập" : "Đăng ký"}</h1>
      <p className="auth-intro">{mode === "login" ? "Chào mừng trở lại The Scrambled." : "Tham gia cộng đồng The Scrambled."}</p>
      <button className="secondary wide" type="button" onClick={()=>alert("Đăng nhập Google sẽ khả dụng sau khi hoàn tất cấu hình Supabase OAuth.")}>G　Tiếp tục với Google</button>
      <div className="or">hoặc</div>
      {mode === "signup" && <label>Họ và tên<input autoComplete="name" placeholder="Nhập họ tên"/></label>}
      <label>Email<input type="email" autoComplete="email" placeholder="Nhập địa chỉ email"/></label>
      <label>Mật khẩu<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="Nhập mật khẩu"/></label>
      <button className="primary wide" type="button" onClick={()=>alert("Chức năng tài khoản đang được hoàn thiện.")}>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</button>
      <p className="auth-switch">{mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"} <button type="button" onClick={()=>setMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Đăng ký ngay" : "Đăng nhập"}</button></p>
    </div>
  </main>;
}
