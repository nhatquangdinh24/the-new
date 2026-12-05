import { Suspense } from "react";
import ConfirmInvitationClient from "./confirm-invitation-client";

export default function ConfirmInvitationPage() {
  return (
    <Suspense fallback={<main className="auth-page"><div className="auth-shell panel">Đang tải trang xác nhận...</div></main>}>
      <ConfirmInvitationClient />
    </Suspense>
  );
}
