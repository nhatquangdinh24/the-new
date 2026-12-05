"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "../../lib/supabase";

type AuthReturnState =
  | "none"
  | "checking_signup"
  | "signup_done"
  | "checking_invite"
  | "checking_recovery"
  | "recovery_password"
  | "recovery_saving"
  | "recovery_done"
  | "password"
  | "saving"
  | "activating"
  | "activation_error"
  | "invite_done"
  | "error";

const INITIAL_LEADER_EMAIL = "nhatquangdinh24@gmail.com";

export default function InvitePasswordSetup({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthReturnState>("none");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Supabase's standard ConfirmationURL verifies the invite on Supabase Auth,
    // then redirects to Site URL with the session and type in the URL hash.
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const authType = query.get("type") ?? fragment.get("type");
    const callbackError =
      fragment.get("error_description") ??
      query.get("error_description") ??
      fragment.get("error") ??
      query.get("error");

    if (callbackError) {
      const errorCode = fragment.get("error_code") ?? query.get("error_code");
      setError(
        errorCode === "otp_expired"
          ? "Liên kết mời đã hết hạn hoặc đã được mở trước đó. Hãy yêu cầu gửi lời mời mới trong Supabase."
          : `Supabase chưa xác minh được lời mời: ${callbackError}`
      );
      setState("error");
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    const isInvite = authType === "invite";
    const isSignup = authType === "signup";
    const isRecovery = authType === "recovery";
    if (!isInvite && !isSignup && !isRecovery) return;

    let active = true;
    setState(isInvite ? "checking_invite" : isRecovery ? "checking_recovery" : "checking_signup");

    // The shared supabase-js browser client consumes the standard implicit-flow
    // access/refresh token hash before getSession() resolves.
    void (async () => {
      try {
        const supabase = createClient();
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;

        if (sessionError || !data.session) {
          setError(
            isInvite
              ? "Supabase chưa trả về phiên đã xác minh. Lời mời có thể hết hạn, đã bị mở trước đó hoặc mẫu email/đường dẫn xác minh chưa đúng. Hãy gửi lại lời mời sau khi kiểm tra mẫu Invite user."
              : "Supabase chưa trả về phiên xác nhận email. Liên kết có thể đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu gửi lại email xác nhận."
          );
          setState("error");
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }

        const user = data.session.user;
        if (!user.email_confirmed_at) {
          setError("Máy chủ Supabase chưa đánh dấu email là đã xác minh. Website không thể coi lời mời là đã chấp nhận. Hãy gửi lại lời mời sau khi kiểm tra liên kết ConfirmationURL mặc định.");
          setState("error");
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }

        setEmail(user.email ?? "");
        // Remove callback tokens from the address bar after Supabase has
        // persisted the session. Never leave access/refresh tokens in history.
        window.history.replaceState({}, document.title, window.location.pathname);

        if (isInvite) {
          setState("password");
          return;
        }
        if (isRecovery) {
          setState("recovery_password");
          return;
        }

        setState("signup_done");
      } catch (callbackFailure) {
        if (!active) return;
        setError(
          callbackFailure instanceof Error
            ? `Không thể hoàn tất xác minh trên trình duyệt: ${callbackFailure.message}`
            : "Không thể hoàn tất xác minh. Vui lòng mở lại liên kết trong email hoặc yêu cầu gửi lại email xác nhận."
        );
        setState("error");
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    })();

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

  async function saveRecoveryPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8 || password !== confirmPassword) {
      setError(password.length < 8 ? "Mật khẩu cần có ít nhất 8 ký tự." : "Hai mật khẩu chưa trùng khớp.");
      return;
    }
    setState("recovery_saving");
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError(`Không thể đổi mật khẩu: ${updateError.message}`);
      setState("recovery_password");
      return;
    }
    setPassword("");
    setConfirmPassword("");
    clearAuthUrl();
    setState("recovery_done");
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
      // Only the designated initial Leader receives privileged bootstrap.
      // Other invited accounts stay pending for normal administrator approval.
      await activateInitialLeader();
      return;
    }

    clearAuthUrl();
    setState("invite_done");
  }

  if (state === "none") return <>{children}</>;

  const isSignup = state === "checking_signup" || state === "signup_done";

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <Link href="/" className="auth-back">← Về trang chủ</Link>
        <h1>
          {state === "recovery_done"
            ? "Đã đổi mật khẩu"
            : state === "signup_done"
            ? "Xác nhận email thành công"
            : state === "invite_done"
              ? "Hoàn tất lời mời"
              : isSignup
                ? "Đang xác nhận email"
                : "Chấp nhận lời mời"}
        </h1>
        <p className="auth-intro">
          {email
            ? `Tài khoản: ${email}`
            : isSignup
              ? "Bạn đang hoàn tất xác nhận email đăng ký."
              : "Bạn đang hoàn tất lời mời tham gia THE SCRAMBLE."}
        </p>

        {(state === "checking_signup" || state === "checking_invite" || state === "checking_recovery") && (
          <p className="auth-progress">
            <LoaderCircle className="auth-spin" size={19} />
            {state === "checking_invite" ? "Đang xác minh lời mời..." : state === "checking_recovery" ? "Đang xác minh liên kết khôi phục..." : "Đang xác minh email..."}
          </p>
        )}

        {state === "recovery_password" && (
          <>
            <div className="auth-note"><ShieldCheck size={19} /> Liên kết khôi phục hợp lệ. Hãy đặt mật khẩu mới.</div>
            <form onSubmit={saveRecoveryPassword}>
              <label>Mật khẩu mới<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Ít nhất 8 ký tự" /></label>
              <label>Nhập lại mật khẩu<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Nhập lại mật khẩu" /></label>
              <button className="primary wide auth-action" type="submit">Lưu mật khẩu mới</button>
            </form>
          </>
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

        {(state === "saving" || state === "activating" || state === "recovery_saving") && (
          <p className="auth-progress">
            <LoaderCircle className="auth-spin" size={19} />
            {state === "recovery_saving" ? "Đang cập nhật mật khẩu..." : state === "saving" ? "Đang lưu mật khẩu..." : "Đang hoàn tất quyền Leader..."}
          </p>
        )}

        {state === "activation_error" && (
          <>
            <div className="auth-error"><CircleAlert size={19} /> {error}</div>
            <button className="primary wide auth-action" type="button" onClick={activateInitialLeader}>Thử kích hoạt lại</button>
          </>
        )}

        {(state === "signup_done" || state === "invite_done" || state === "recovery_done") && (
          <>
            <div className="auth-success">
              <CheckCircle2 size={20} />
              {state === "recovery_done"
                ? "Mật khẩu đã được cập nhật. Bạn có thể tiếp tục sử dụng website."
                : state === "signup_done"
                  ? "Email đã được xác minh. Tài khoản của bạn đã được tạo và đang chờ Leader phê duyệt."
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
