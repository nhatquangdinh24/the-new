"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleAlert, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { createClient } from "../../lib/supabase";

type AuthMode = "login" | "signup";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setForgot(false);
    setMessage("");
    setError("");
    setPassword("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    const supabase = createClient();
    try {
      if (forgot) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: \`${window.location.origin}/\`,
        });
        if (resetError) setError(resetError.message);
        else setMessage("Nếu email tồn tại trong hệ thống, Supabase sẽ gửi liên kết đặt lại mật khẩu. Hãy kiểm tra cả hộp thư Spam.");
        setBusy(false);
        return;
      }

      if (mode === "login") {
        const { data, error: loginError } = await supabase.functions.invoke("username-login", {
          body: { username: username.trim().toLowerCase(), password },
        });
        if (loginError || !data?.session?.access_token || !data?.session?.refresh_token) {
          setError(data?.error || loginError?.message || "Tên tài khoản hoặc mật khẩu không chính xác.");
          setBusy(false);
          return;
        }

        const { error: sessionError } = await supabase.auth.setSession(data.session);
        if (sessionError) {
          setError(sessionError.message);
          setBusy(false);
          return;
        }
        router.replace("/");
        router.refresh();
        return;
      }

      const normalizedUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
        setError("Username dài 3–24 ký tự, chỉ gồm chữ thường, số và dấu gạch dưới.");
        setBusy(false);
        return;
      }
      if (password.length < 8) {
        setError("Mật khẩu cần có ít nhất 8 ký tự.");
        setBusy(false);
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username: normalizedUsername, display_name: displayName.trim() || normalizedUsername } },
      });

      if (signUpError) {
        setError(signUpError.message.includes("profiles_username_lower_unique")
          ? "Username này đã được sử dụng. Hãy chọn tên khác."
          : signUpError.message);
        setBusy(false);
        return;
      }

      if (data.session) {
        router.replace("/");
        router.refresh();
        return;
      }
      setMessage("Đăng ký thành công. Hãy mở email xác nhận của Supabase. Sau khi xác minh, tài khoản sẽ ở trạng thái Chưa phân loại và chờ Leader phê duyệt.");
      setBusy(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể kết nối máy chủ đăng nhập.");
      setBusy(false);
    }
  }

  async function signInGoogle() {
    setBusy(true);
    setError("");
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: \`${window.location.origin}/\` },
    });
    if (oauthError) {
      setError(oauthError.message);
      setBusy(false);
    }
  }

  const isLogin = mode === "login";
  const heading = forgot ? "Đặt lại mật khẩu" : isLogin ? "Đăng nhập" : "Tạo tài khoản";
  return (
    <main className="auth-page">
      <div className="auth-shell panel auth-shell-wide">
        <Link href="/" className="auth-back"><ArrowLeft size={17} /> Về trang chủ</Link>
        <Image src="/club-logo.webp" alt="The Scrambled" width={76} height={76} priority />
        <h1>{heading}</h1>
        <p className="auth-intro">
          {forgot
            ? "Nhập email đã đăng ký. Liên kết đặt lại mật khẩu sẽ được gửi đến email này."
            : isLogin
              ? "Đăng nhập bằng username và mật khẩu của bạn."
              : "Email dùng để xác minh tài khoản và khôi phục mật khẩu; username dùng để đăng nhập."}
        </p>

        <form onSubmit={submit}>
          {forgot ? (
            <label>Email khôi phục
              <input value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="Email đã đăng ký" required />
            </label>
          ) : (
            <>
              {!isLogin && <>
                <label>Tên hiển thị
                  <input value={displayName} onChange={event => setDisplayName(event.target.value)} autoComplete="name" placeholder="Tên của bạn" required />
                </label>
                <label>Username
                  <input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" placeholder="Ví dụ: cuber_nth" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required />
                  <small className="auth-help">3–24 ký tự, chữ không dấu, số hoặc dấu gạch dưới.</small>
                </label>
                <label>Email
                  <input value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="Nhập email để xác minh tài khoản" required />
                </label>
              </>}
              {isLogin && <label>Username
                <input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" placeholder="Nhập username" required />
              </label>}
              <label>Mật khẩu
                <input value={password} onChange={event => setPassword(event.target.value)} type="password" autoComplete={isLogin ? "current-password" : "new-password"} placeholder={isLogin ? "Nhập mật khẩu" : "Tạo mật khẩu (ít nhất 8 ký tự)"} minLength={8} required />
              </label>
            </>
          )}
          <button className="primary wide auth-action" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="auth-spin" size={17} /> Đang xử lý...</> :
              forgot ? <><Mail size={17} /> Gửi liên kết khôi phục</> : isLogin ? "Đăng nhập" : "Đăng ký tài khoản"}
          </button>
        </form>

        {!forgot && isLogin && (
          <>
            <button className="secondary wide auth-google" type="button" onClick={signInGoogle} disabled={busy}>
              <span className="google-mark">G</span> Đăng nhập bằng Google
            </button>
            <button className="auth-forgot" type="button" onClick={() => { setForgot(true); setError(""); setMessage(""); }}>
              Quên mật khẩu? Khôi phục bằng email
            </button>
          </>
        )}
        {forgot && <button className="auth-forgot" type="button" onClick={() => { setForgot(false); setError(""); setMessage(""); }}>← Quay lại đăng nhập</button>}
        {error && <p className="auth-error"><CircleAlert size={17} />{error}</p>}
        {message && <p className="auth-success"><ShieldCheck size={17} />{message}</p>}
        {!forgot && <p className="auth-switch">
          {isLogin ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
          <button type="button" onClick={() => switchMode(isLogin ? "signup" : "login")}>{isLogin ? "Đăng ký ngay" : "Đăng nhập"}</button>
        </p>}
      </div>
    </main>
  );
}
