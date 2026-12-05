"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { createClient } from "../../../lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Đang hoàn tất đăng nhập...");

  useEffect(() => {
    let active = true;
    const finish = async () => {
      const supabase = createClient();
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (active) setMessage(`Không thể hoàn tất đăng nhập: ${error.message}`);
          return;
        }
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) router.replace("/");
      else if (active) setMessage("Chưa nhận được phiên đăng nhập. Vui lòng quay lại trang đăng nhập.");
    };
    void finish();
    return () => { active = false; };
  }, [router]);

  return (
    <main className="auth-page">
      <div className="auth-shell panel">
        <LoaderCircle className="auth-spin" size={24} />
        <h1>Đang đăng nhập</h1>
        <p className="auth-intro">{message}</p>
        <a href="/login">Về trang đăng nhập</a>
      </div>
    </main>
  );
}
