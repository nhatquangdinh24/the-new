"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowLeft, CircleAlert, LoaderCircle } from "lucide-react";
import { createClient } from "../../lib/supabase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const { error: signInError } = await createClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setBusy(false);
      return;
    }

    window.location.assign("/");
  }

  return (
    <main className="auth-page">
      <div className="auth-shell panel">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Về trang chủ</Link>
        <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84} priority />
        <h1>Đăng nhập</h1>
        <p className="auth-intro">Đăng nhập vào tài khoản THE SCRAMBLE của bạn.</p>
        <form onSubmit={submit}>
          <label>Email<input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="Nhập địa chỉ email" required /></label>
          <label>Mật khẩu<input value={password} onChange={e => setPassword(e.target.value)} type="password" autoComplete="current-password" placeholder="Nhập mật khẩu" required /></label>
          <button className="primary wide auth-action" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="auth-spin" size={17}/> Đang đăng nhập...</> : "Đăng nhập"}
          </button>
        </form>
        {error && <p className="auth-error"><CircleAlert size={17}/>{error}</p>}
        <p className="auth-switch">Tài khoản mới cần được quản trị viên mời qua email. Mở liên kết mời để thiết lập mật khẩu trước khi đăng nhập.</p>
      </div>
    </main>
  );
}
