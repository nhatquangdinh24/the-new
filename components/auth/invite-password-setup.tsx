"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "../../lib/supabase";

type AuthReturnState =
  | "none"
  | "confirming_signup"
  | "signup_done"
  | "checking_invite"
  | "password"
  | "saving"
  | "activating"
  | "activation_error"
  | "invite_done"
  | "error";

// The UI uses this email only to decide whether to request the special bootstrap
// step. The Edge Function independently validates the immutable user ID + email.
const INITIAL_LEADER_EMAIL = "nhatquangdinh24@gmail.com";

export default function InvitePasswordSetup({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthReturnState>("none");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Standard Supabase links return to Site URL with an auth type in the hash.
    // Read it before creating the browser client, which may consume the hash.
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const authType = query.get("type") ?? fragment.get("type");

    const isInvite = authType === "invite";
    const isSignupConfirmation = authType === "signup";

    if (!isInvite && !isSignupConfirmation) return;

    let active = true;
    const supabase = createClient();

    if (isSignupConfirmation) {
      setState("confirming_signup");
      void supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!active) return;

        if (sessionError || !data.session) {
          const description = fragment.get("error_description") ?? query.get("error_description");
          setError(
            description
              ? decodeURIComponent(description.replace(/\+/g, " "))
              : "Không nhận được phiên xác nhận email. Liên kết có thể đã hết hạn hoặc đã được sử dụng. Vui lòng đăng nhập hoặc yêu cầu gửi lại email xác nhận."
          );
          setState("error");
          return;
        }

        setEmail(data.session.user.email ?? "");
        window.history.replaceState({}, document.title, window.location.pathname);
        setState("signup_done");
      }).catch(() => {
        if (!active) return;
        setError("Không thể hoàn tất xác nhận email. Vui lòng mở lại liên kết trong email hoặc đăng nhập để thử lại.");
        setState("error");
      });
    } else {
      setState("checking_invite");
      void supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError || !data.session) {
          setError("Không nhận được phiên mời hợp lệ. Liên kết có thể đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu quản trị viên gửi lời mời mới.");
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
    }

    return () => { active = false; };
  }, []);

  function clearAuthUrl() {
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  async function activateInitialLeader() {
    setState("activating");
    setError("");

    const { data, error: activationError } = await createClient()
      .functions.invoke("finalize-initial-leader");

    if (activationError) {
      setError(`Mật khẩu đã được lưu, nhưng chưa kích hoạt được quyền Leader: ${activationError.message}. Hãy thử lại hoặc liên hệ quản trị viên.`);
      setState("activation_error");
      return;
    }
    if (!data?.success || data?.role !== "leader") {
      setError(data?.error || "Mật khẩu đã được lưu, nhưng Supabase chưa xác nhận việc kích hoạt quyền Leader.");
      setState("activation_error");
      return;
    }

    clearAuthUrl();
    setState("invite_done");
  }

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
    const { data, error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError(`Không thể thiết lập mật khẩu: ${updateError.message}`);
      setState("password");
      return;
    }

    const invitedEmail = (data.user?.email ?? email).toLowerCase();
    if (invitedEmail === INITIAL_LEADER_EMAIL) {
      // Only the designated initial Leader enters the privileged bootstrap step.
      // All other invited accounts remain pending for normal admin approval.
      await activateInitialLeader();
      return;
    }

    clearAuthUrl();
    setState("invite_done");
  }

  if (state === "none") return <>{children}</>;

  const isSignupReturn = state === "confirming_signup" || state === "signup_done";

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <Link href="/" className="auth-back">← Về trang chủ</Link>
        <h1>
          {state === "signup_done"
            ? "Xác nhận email thành công"
            : state === "confirming_signup"
              ? "Đang xác nhận email"
              : state === "invite_done"
                ? "Hoàn tất lời mời"
                : "Chấp nhận lời mời"}
        </h1>
        <p className="auth-intro">
          {email
            ? `Tài khoản: ${email}`
            : isSignupReturn
              ? "Bạn đang hoàn tất xác nhận email đăng ký."
              : "Bạn đang hoàn tất lời mời tham gia THE SCRAMBLE."}
        </p>

        {(state === "confirming_signup" || state === "checking_invite") && (
          <p className="auth-progress">
            <LoaderCircle className="auth-spin" size={19} />
            {state === "confirming_signup" ? "Đang xác minh email đăng ký..." : "Đang xác minh lời mời..."}
          </p>
        )}

        {state === "password" && (
          <>
            <div className="auth-note"><ShieldCheck size={19} /> Supabase đã xác minh lời mời. Hãy tạo mật khẩu cho tài khoản.</div>
            <form onSubmit={savePassword}>
              <label>Mật khẩu mới<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Ít nhất 8 ký tự" /></label>
              <label>Nhập lại mật khẩu<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Nhập lại mật khẩu" /></label>
              <button className="primary wide auth-action" type="submit">Lưu mật khẩu</button>
            </form>
          </>
        )}

        {(state === "saving" || state === "activating") && (
          <p className="auth-progress">
            <LoaderCircle className="auth-spin" size={19} />
            {state === "saving" ? "Đang lưu mật khẩu..." : "Đang hoàn tất quyền Leader..."}
          </p>
        )}

        {state === "activation_error" && (
          <>
            <div className="auth-error"><CircleAlert size={19} /> {error}</div>
            <button className="primary wide auth-action" type="button" onClick={activateInitialLeader}>Thử kích hoạt lại</button>
          </>
        )}

        {(state === "signup_done" || state === "invite_done") && (
          <>
            <div className="auth-success">
              <CheckCircle2 size={20} />
              {state === "signup_done"
                ? "Email đã được xác minh. Tài khoản của bạn đã sẵn sàng; trạng thái thành viên sẽ chờ quản trị viên phê duyệt."
                : "Mật khẩu đã được thiết lập. Phiên đăng nhập đã sẵn sàng."}
            </div>
            <Link className="primary wide auth-action" href="/">Vào website</Link>
          </>
        )}

        {state === "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
        {error && state !== "error" && state !== "activation_error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
      </section>
    </main>
  );
}
