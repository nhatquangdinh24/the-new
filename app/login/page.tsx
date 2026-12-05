"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowLeft, CircleAlert, LoaderCircle } from "lucide-react";
import { createClient } from "../../lib/supabase";

type AuthMode = "login" | "signup";

export default function LoginPage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage("");
    setError("");
  }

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

    // Use Supabase's standard Confirm signup email and the project's Site URL.
    // Do not set emailRedirectTo or depend on a custom TokenHash template/route.
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setBusy(false);
      return;
    }

    // If email confirmation is disabled in Supabase, signUp returns a session.
    if (data.session) {
      window.location.assign("/");
      return;
    }

    setMessage("Đăng ký thành công. Supabase đã gửi email xác nhận đến hộp thư của bạn. Hãy mở email và bấm liên kết xác nhận trước khi đăng nhập.");
    setBusy(false);
  }

  const isLogin = mode === "login";

  return (
    <main className="auth-page">
      <div className="auth-shell panel">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Về trang chủ</Link>
        <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84} priority />
        <h1>{isLogin ? "Đăng nhập" : "Đăng ký"}</h1>
        <p className="auth-intro">
          {isLogin ? "Chào mừng trở lại The Scrambled." : "Tạo tài khoản để tham gia cộng đồng The Scrambled."}
        </p>

        <form onSubmit={submit}>
          {!isLogin && (
            <label>
              Họ và tên
              <input
                value={name}
                onChange={event => setName(event.target.value)}
                autoComplete="name"
                placeholder="Nhập họ tên"
                required
              />
            </label>
          )}
          <label>
            Email
            <input
              value={email}
              onChange={event => setEmail(event.target.value)}
              type="email"
              autoComplete="email"
              placeholder="Nhập địa chỉ email"
              required
            />
          </label>
          <label>
            Mật khẩu
            <input
              value={password}
              onChange={event => setPassword(event.target.value)}
              type="password"
              autoComplete={isLogin ? "current-password" : "new-password"}
              placeholder={isLogin ? "Nhập mật khẩu" : "Tạo mật khẩu (ít nhất 8 ký tự)"}
              minLength={8}
              required
            />
          </label>
          <button className="primary wide auth-action" type="submit" disabled={busy}>
            {busy ? (
              <><LoaderCircle className="auth-spin" size={17}/> Đang xử lý...</>
            ) : isLogin ? "Đăng nhập" : "Tạo tài khoản"}
          </button>
        </form>

        {error && <p className="auth-error"><CircleAlert size={17}/>{error}</p>}
        {message && <p className="auth-success">{message}</p>}

        <p className="auth-switch">
          {isLogin ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
          <button type="button" onClick={() => switchMode(isLogin ? "signup" : "login")}>
            {isLogin ? "Đăng ký ngay" : "Đăng nhập"}
          </button>
        </p>
      </div>
    </main>
  );
}
