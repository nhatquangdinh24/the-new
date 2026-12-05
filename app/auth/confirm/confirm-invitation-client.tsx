"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "../../../lib/supabase";

type Stage = "ready" | "verifying" | "password" | "saving" | "done" | "error";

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

  async function acceptInvitation() {
    if (!tokenHash || !otpType) {
      setError("Liên kết xác nhận không hợp lệ hoặc đã thiếu thông tin. Vui lòng yêu cầu gửi lời mời mới.");
      setStage("error");
      return;
    }

    setStage("verifying");
    setError("");
    const supabase = createClient();
    const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });

    if (verifyError) {
      setError(verifyError.message.includes("expired") || verifyError.message.includes("invalid")
        ? "Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu quản trị viên gửi lời mời mới sau khi hệ thống được cập nhật."
        : `Không thể xác nhận tài khoản: ${verifyError.message}`);
      setStage("error");
      return;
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
    setStage("done");
  }

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <Link href="/" className="auth-back">← Về trang chủ</Link>
        <Image src="/club-logo.webp" alt="The Scrambled" width={84} height={84} priority />
        <h1>{stage === "done" ? "Hoàn tất tài khoản" : otpType === "email" ? "Xác nhận email" : "Xác nhận lời mời"}</h1>
        <p className="auth-intro">
          {stage === "done" ? "Tài khoản đã được xác nhận và hoàn tất." : otpType === "email" ? "Xác nhận địa chỉ email để hoàn tất đăng ký THE SCRAMBLE." : "Bạn đang được mời tham gia cộng đồng The Scrambled."}
        </p>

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
            <div className="auth-note"><CheckCircle2 size={19} /> Email đã được xác nhận. Hãy tạo mật khẩu cho tài khoản Leader.</div>
            <label>Mật khẩu mới<input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Ít nhất 8 ký tự" /></label>
            <label>Nhập lại mật khẩu<input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} required placeholder="Nhập lại mật khẩu" /></label>
            <label className="auth-checkbox"><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} /> Hiện mật khẩu</label>
            <button className="primary wide auth-action" type="submit">Lưu mật khẩu</button>
          </form>
        )}

        {stage === "saving" && <p className="auth-progress"><LoaderCircle className="auth-spin" size={19} /> Đang lưu mật khẩu an toàn...</p>}
        {stage === "done" && <><div className="auth-success"><CheckCircle2 size={20} /> Tài khoản đã xác nhận thành công.</div><Link className="primary wide auth-action" href="/login">Đến trang đăng nhập</Link></>}
        {stage === "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
        {error && stage !== "error" && <div className="auth-error"><CircleAlert size={19} /> {error}</div>}
      </section>
    </main>
  );
}
