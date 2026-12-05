"use client";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowLeft, CircleAlert, LoaderCircle } from "lucide-react";
import { createClient } from "../../lib/supabase";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const supabase = createClient();

    if (mode === "login") {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        setBusy(false);
        return;
      }
      window.location.assign("/");
      return;
    }

    const { error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
      },
    });
    if (signUpError) setError(signUpError.message);
    else setMessage("Đã gửi email xác nhận. Hãy mở email và làm theo hướng dẫn trước khi đăng nhập.");
    setBusy(false);
  }

  return <main className="auth-page">
    <div className="auth-shell panel">
      <Link href="/" className="auth-back"><ArrowLeft size={17}/> Về trang chủ</Link>
      <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84} priority/>
      <h1>{mode === "login" ? "Đăng nhập" : "Đăng ký"}</h1>
      <p className="auth-intro">{mode === "login" ? "Chào mừng trở lại The Scrambled." : "Tham gia cộng đồng The Scrambled."}</p>
      <button className="secondary wide" type="button" onClick={() => setError("Đăng nhập Google chưa được bật trong cấu hình Supabase của dự án.")}>G　Tiếp tục với Google</button>
      <div className="or">hoặc</div>
      <form onSubmit={submit}>
        {mode === "signup" && <label>Họ và tên<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" placeholder="Nhập họ tên" required/></label>}
        <label>Email<input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" placeholder="Nhập địa chỉ email" required/></label>
        <label>Mật khẩu<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="Nhập mật khẩu" minLength={8} required/></label>
        <button className="primary wide auth-action" type="submit" disabled={busy}>
          {busy ? <><LoaderCircle className="auth-spin" size={17}/> Đang xử lý...</> : mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
        </button>
      </form>
      {error && <p className="auth-error"><CircleAlert size={17}/>{error}</p>}
      {message && <p className="auth-success">{message}</p>}
      <p className="auth-switch">{mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"} <button type="button" onClick={()=>{setMode(mode === "login" ? "signup" : "login");setMessage("");setError("");}}>{mode === "login" ? "Đăng ký ngay" : "Đăng nhập"}</button></p>
    </div>
  </main>;
}
