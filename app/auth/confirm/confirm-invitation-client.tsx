"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "../../../lib/supabase";

type Stage = "ready" | "verifying" | "password" | "saving" | "activating" | "activation_error" | "done" | "error";

const LEADER_FLOW_KEY = "the-scramble-initial-leader-step";

const INITIAL_LEADER_ID = "354f9507-cce1-49b1-9809-e380a05832ee";
const INITIAL_LEADER_EMAIL = "nhatquangdinh24@gmail.com";

export default function ConfirmInvitationClient() {
  const params = useSearchParams();
  const tokenHash = params.get("token_hash") ?? "";
  const rawType = params.get("type") ?? "invite";
  const otpType = useMemo(() => rawType === "email" ? "email" : rawType === "invite" ? "invite" : null, [rawType]);
  const [stage, setStage] = useState<Stage>("ready");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isInitialLeader, setIsInitialLeader] = useState(false);
  const [resumeChecked, setResumeChecked] = useState(false);

  async function activateInitialLeader() {
    setStage("activating");
    setError("");
    const supabase = createClient();
    const { data, error: activationError } = await supabase.functions.invoke("finalize-initial-leader");

    if (activationError) {
      setError(activationError.message || "Không thể kích hoạt quyền Leader.");
      setStage("activation_error");
      return;
    }
    if (!data?.success || data?.role !== "leader") {
      setError(data?.error || "Supabase chưa xác nhận việc kích hoạt quyền Leader.");
      setStage("activation_error");
      return;
    }

    window.sessionStorage.removeItem(LEADER_FLOW_KEY);
    setStage("done");
  }

  useEffect(() => {
    const savedStep = window.sessionStorage.getItem(LEADER_FLOW_KEY);
    if (savedStep === "password-needed") {
      setIsInitialLeader(true);
      setStage("password");
    } else if (savedStep === "activation-needed") {
      setIsInitialLeader(true);
      void activateInitialLeader();
    }
    setResumeChecked(true);
  }, []);

  async function acceptInvitation() {
    if (!tokenHash || !otpType) {
      setError("Liên kết xác nhận không hợp lệ hoặc đã thiếu thông tin. Vui lòng yêu cầu gửi lời mời mới.");
      setStage("error");
      return;
    }

    setStage("verifying");
    setError("");
    const supabase = createClient();
    const { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });

    if (verifyError) {
      setError(verifyError.message.includes("expired") || verifyError.message.includes("invalid")
        ? "Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu quản trị viên gửi lời mời mới sau khi hệ thống được cập nhật."
        : `Không thể xác nhận tài khoản: ${verifyError.message}`);
      setStage("error");
      return;
    }

    const verifiedUser = verifyData.user;
    const isLeader = verifiedUser?.id === INITIAL_LEADER_ID &&
      verifiedUser.email?.toLowerCase() === INITIAL_LEADER_EMAIL;
    setIsInitialLeader(isLeader);
    if (isLeader && otpType === "invite") {
      window.sessionStorage.setItem(LEADER_FLOW_KEY, "password-needed");
    }

    // Remove the one-time token from the visible URL after it has been redeemed.
    window.history.replaceState({}, document.title, "/auth/confirm?accepted=1");
    setStage(otpType === "invite" ? "password" : "done");
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) { setError("Mật khẩu cần có ít nhất 8 ký tự."); return; }
    if (password !== confirmPassword) { setError("Hai mật khẩu chưa trùng khớp."); return; }

    setStage("saving");
    setError("");
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(`Không thể thiết lập mật khẩu: ${updateError.message}`);
      setStage("password");
      return;
    }

    if (isInitialLeader) {
      window.sessionStorage.setItem(LEADER_FLOW_KEY, "activation-needed");
      await activateInitialLeader();
      return;
    }
    setStage("done");
  }

  const title = stage === "done"
    ? "Hoàn tất tài khoản"
    : stage === "activation_error"
      ? "Cần hoàn tất kích hoạt"
      : otpType === "email"
        ? "Xác nhận email"
        : "Xác nhận lời mời";

  const intro = stage === "done"
    ? isInitialLeader
      ? "Email đã xác nhận, mật khẩu đã lưu và quyền Leader đã được kích hoạt."
      : "Tài khoản đã được xác nhận và thiết lập mật khẩu."
    : stage === "activation_error"
      ? "Mật khẩu đã được lưu. Hệ thống chưa hoàn tất cấp quyền Leader; hãy thử lại bước kích hoạt."
      : otpType === "email"
        ? "Xác nhận địa chỉ email để hoàn tất đăng ký THE SCRAMBLE."
        : "Bạn đang được mời tham gia cộng đồng The Scrambled.";

  if (!resumeChecked) {
    return <main className="auth-page"><section className="auth-shell panel"><p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang kiểm tra trạng thái xác nhận...</p></section></main>;
  }

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <Link href="/" className="auth-back">← Về trang chủ</Link>
        <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84} priority />
        <h1>{title}</h1>
        <p className="auth-intro">{intro}</p>

        {stage === "ready" && (
          <>
            <div className="auth-note"><ShieldCheck size={19} /> Liên kết chỉ được xác minh khi bạn chủ động nhấn nút bên dưới.</div>
            <button className="primary wide auth-action" type="button" onClick={acceptInvitation} disabled={!tokenHash || !otpType}>
              {otpType === "email" ? "Xác nhận email" : "Chấp nhận lời mời"}
            </button>
            {(!tokenHash || !otpType) && <p className="auth-error">Liên kết chưa có token xác nhận hợp lệ.</p>}
          </>
        )}

        {stage === "verifying" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang xác nhận tài khoản...</p>}

        {stage === "password" && (
          <form onSubmit={savePassword}>
            <div className="auth-note"><CheckCircle2 size={19} /> Email đã được xác nhận. Hãy tạo mật khẩu cho tài khoản của bạn.</div>
            <label>Mật khẩu mới<input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Ít nhất 8 ký tự" /></label>
            <label>Nhập lại mật khẩu<input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Nhập lại mật khẩu" /></label>
            <label className="auth-checkbox"><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} /> Hiện mật khẩu</label>
            <button className="primary wide auth-action" type="submit">Lưu mật khẩu</button>
          </form>
        )}

        {stage === "saving" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang lưu mật khẩu an toàn...</p>}
        {stage === "activating" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang hoàn tất quyền Leader...</p>}
        {stage === "activation_error" && (
          <>
            <div className="auth-error"><CircleAlert size={19} /> {error}</div>
            <button className="primary wide auth-action" type="button" onClick={activateInitialLeader}>Thử kích hoạt lại</button>
          </>
        )}
        {stage === "done" && (
          <>
            <div className="auth-success"><CheckCircle2 size={20} /> {isInitialLeader ? "Tài khoản Leader đã sẵn sàng." : "Tài khoản đã sẵn sàng."}</div>
            <Link className="primary wide auth-action" href="/login">Đến trang đăng nhập</Link>
          </>
        )}
        {stage === "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
        {error && stage !== "error" && stage !== "activation_error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
      </section>
    </main>
  );
}
