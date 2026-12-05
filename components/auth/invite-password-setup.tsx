"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "../../lib/supabase";

type InviteState = "checking" | "none" | "password" | "saving" | "done" | "error";

export default function InvitePasswordSetup({ children }: { children: ReactNode }) {
  const [state, setState] = useState<InviteState>("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Supabase's standard Invite user template verifies the link first, then
    // redirects to Site URL with the invite session in the URL fragment.
    // The browser client detects that session; no custom TokenHash template is needed.
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const isInvite = query.get("type") === "invite" || fragment.get("type") === "invite";

    if (!isInvite) {
      setState("none");
      return;
    }

    let active = true;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError || !data.session) {
        setError("Không nhận được phiên mời hợp lệ. Liên kết có thể đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu gửi lời mời mới.");
        setState("error");
        return;
      }
      setEmail(data.session.user.email ?? "");
      setState("password");
    }).catch(() => {
      if (!active) return;
      setError("Không thể xác minh phiên mời. Vui lòng mở lại liên kết trong email hoặc yêu cầu gửi lời mời mới.");
      setState("error");
    });

    return () => { active = false; };
  }, []);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Mật khẩu cần có ít nhất 8 ký tự.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Hai mật khẩu chưa trùng khớp.");
      return;
    }

    setState("saving");
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError(`Không thể thiết lập mật khẩu: ${updateError.message}`);
      setState("password");
      return;
    }

    // Remove the one-time access tokens from the address bar after password setup.
    window.history.replaceState({}, document.title, window.location.pathname);
    setState("done");
  }

  if (state === "none") return <>{children}</>;

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <Link href="/" className="auth-back">← Về trang chủ</Link>
        <h1>{state === "done" ? "Hoàn tất lời mời" : "Chấp nhận lời mời"}</h1>
        <p className="auth-intro">
          {email ? `Tài khoản được mời: ${email}` : "Bạn đang hoàn tất lời mời tham gia THE SCRAMBLE."}
        </p>

        {state === "checking" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang xác minh lời mời...</p>}

        {state === "password" && (
          <>
            <div className="auth-note"><ShieldCheck size={19} /> Liên kết mời đã được Supabase xác minh. Hãy tạo mật khẩu cho tài khoản.</div>
            <form onSubmit={savePassword}>
              <label>Mật khẩu mới<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Ít nhất 8 ký tự" /></label>
              <label>Nhập lại mật khẩu<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Nhập lại mật khẩu" /></label>
              <button className="primary wide auth-action" type="submit">Lưu mật khẩu</button>
            </form>
          </>
        )}

        {state === "saving" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang lưu mật khẩu...</p>}
        {state === "done" && (
          <>
            <div className="auth-success"><CheckCircle2 size={20} /> Mật khẩu đã được thiết lập. Bạn có thể đăng nhập.</div>
            <Link className="primary wide auth-action" href="/login">Đến trang đăng nhập</Link>
          </>
        )}
        {state === "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
        {error && state !== "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
      </section>
    </main>
  );
}
