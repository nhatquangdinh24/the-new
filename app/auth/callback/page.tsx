"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { createClient } from "../../../lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Đang hoàn tất xác thực...");

  useEffect(() => {
    let active = true;

    const finish = async () => {
      // Invite links from Supabase's default template carry type=invite in
      // the URL fragment. The app-wide InvitePasswordSetup handles that flow.
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const query = new URLSearchParams(window.location.search);
      if (fragment.get("type") === "invite" || query.get("type") === "invite") return;

      const supabase = createClient();
      const code = query.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (active) setMessage(`Không thể hoàn tất xác thực: ${error.message}`);
          return;
        }
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) {
        if (active) setMessage(`Không thể đọc phiên đăng nhập: ${error.message}`);
        return;
      }
      if (data.session) router.replace("/");
      else if (active) setMessage("Không nhận được phiên xác thực. Vui lòng quay lại trang đăng nhập.");
    };

    void finish();
    return () => { active = false; };
  }, [router]);

  return (
    <main className="auth-page">
      <div className="auth-shell panel">
        <LoaderCircle className="auth-spin" size={24} />
        <h1>Đang xác thực</h1>
        <p className="auth-intro">{message}</p>
        <a href="/login">Về trang đăng nhập</a>
      </div>
    </main>
  );
}
