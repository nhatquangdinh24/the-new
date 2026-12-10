"use client";

import { ReactNode, useEffect } from "react";
import { createClient } from "../../lib/supabase";

function readSessionId(accessToken: string): string | null {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return (JSON.parse(decoded) as { session_id?: string }).session_id ?? null;
  } catch {
    return null;
  }
}

export default function SessionGuard({ children }: { children: ReactNode }) {
  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let checking = false;

    const validate = async () => {
      if (stopped || checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const session = sessionData.session;
        if (!session) return;
        const sessionId = readSessionId(session.access_token);
        if (!sessionId) return;

        const { data, error } = await supabase.rpc("get_my_auth_sessions");
        if (stopped || error || !data) return;
        const stillActive = (data as { session_id: string }[]).some(row => row.session_id === sessionId);
        if (!stillActive) {
          // The server has revoked this session. Clear the local persisted
          // session so this browser returns to the signed-out state.
          await supabase.auth.signOut({ scope: "local" });
          window.location.replace("/login?reason=session_revoked");
        }
      } finally {
        checking = false;
      }
    };

    void validate();
    const interval = window.setInterval(() => void validate(), 15000);
    const onFocus = () => void validate();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void validate();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <>{children}</>;
}
