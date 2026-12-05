"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, CheckCircle2, CircleAlert, Crown, History,
  LoaderCircle, ShieldCheck, UserRound, XCircle,
} from "lucide-react";
import { createClient } from "../../lib/supabase";

type Candidate = {
  candidate_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  joined_at: string;
};

type ProfileSummary = {
  id: string;
  username: string;
  display_name: string;
};

type Handover = {
  id: string;
  from_profile_id: string;
  to_profile_id: string;
  status: "pending" | "completed" | "rejected" | "cancelled";
  message: string | null;
  requested_at: string;
  responded_at: string | null;
  completed_at: string | null;
};

const statusText: Record<Handover["status"], string> = {
  pending: "Đang chờ xác nhận",
  completed: "Đã bàn giao thành công",
  rejected: "Người kế nhiệm đã từ chối",
  cancelled: "Leader đã rút đề nghị",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function LeadershipPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profileStatus, setProfileStatus] = useState("");
  const [isLeader, setIsLeader] = useState(false);
  const [currentLeaderName, setCurrentLeaderName] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [requests, setRequests] = useState<Handover[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileSummary>>({});
  const [selectedCandidate, setSelectedCandidate] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      setUserId("");
      setLoading(false);
      return;
    }

    const currentUser = authData.user;
    setUserId(currentUser.id);
    setEmail(currentUser.email ?? "");

    const [profileResult, rolesResult, requestsResult] = await Promise.all([
      supabase.from("profiles").select("id,display_name,status").eq("id", currentUser.id).maybeSingle(),
      supabase.from("profile_roles").select("profile_id,role_id").eq("role_id", "leader"),
      supabase
        .from("leader_handover_requests")
        .select("id,from_profile_id,to_profile_id,status,message,requested_at,responded_at,completed_at")
        .order("requested_at", { ascending: false })
        .limit(40),
    ]);

    if (profileResult.error) setError(profileResult.error.message);
    setDisplayName(profileResult.data?.display_name ?? currentUser.email ?? "Thành viên");
    setProfileStatus(String(profileResult.data?.status ?? ""));

    const leaderRows = rolesResult.data ?? [];
    const currentRole = leaderRows.some(row => row.profile_id === currentUser.id);
    setIsLeader(currentRole);

    const handovers = (requestsResult.data ?? []) as Handover[];
    setRequests(handovers);
    if (requestsResult.error) setError(requestsResult.error.message);

    const leaderId = leaderRows[0]?.profile_id as string | undefined;
    const profileIds = Array.from(new Set([
      ...(leaderId ? [leaderId] : []),
      ...handovers.flatMap(row => [row.from_profile_id, row.to_profile_id]),
    ]));

    if (profileIds.length) {
      const { data: profileRows } = await supabase
        .from("profiles")
        .select("id,username,display_name")
        .in("id", profileIds);
      const profileMap: Record<string, ProfileSummary> = {};
      for (const profile of profileRows ?? []) profileMap[profile.id] = profile as ProfileSummary;
      setProfiles(profileMap);
      setCurrentLeaderName(leaderId ? profileMap[leaderId]?.display_name ?? "" : "");
    } else {
      setProfiles({});
      setCurrentLeaderName("");
    }

    if (currentRole) {
      const { data: eligible, error: candidateError } = await supabase.rpc("get_leader_successor_candidates");
      if (candidateError) setError(candidateError.message);
      setCandidates((eligible ?? []) as Candidate[]);
    } else {
      setCandidates([]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function createProposal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCandidate) return;
    setBusy(true);
    setError("");
    setNotice("");
    const { error: actionError } = await supabase.rpc("request_leader_handover", {
      p_successor_id: selectedCandidate,
      p_message: message.trim() || null,
    });
    if (actionError) {
      setError(actionError.message);
    } else {
      setNotice("Đã gửi đề nghị kế nhiệm. Quyền Leader chỉ chuyển sau khi người được chọn xác nhận.");
      setSelectedCandidate("");
      setMessage("");
      await loadData();
    }
    setBusy(false);
  }

  async function respond(requestId: string, accept: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    const { error: actionError } = await supabase.rpc("respond_to_leader_handover", {
      p_request_id: requestId,
      p_accept: accept,
    });
    if (actionError) {
      setError(actionError.message);
    } else {
      setNotice(accept
        ? "Bàn giao đã hoàn tất. Tài khoản của bạn hiện là Leader mới."
        : "Bạn đã từ chối đề nghị kế nhiệm.");
      await loadData();
    }
    setBusy(false);
  }

  async function cancel(requestId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    const { error: actionError } = await supabase.rpc("cancel_leader_handover", {
      p_request_id: requestId,
    });
    if (actionError) {
      setError(actionError.message);
    } else {
      setNotice("Đã rút đề nghị bàn giao.");
      await loadData();
    }
    setBusy(false);
  }

  const incoming = requests.filter(row => row.status === "pending" && row.to_profile_id === userId);
  const outgoing = requests.find(row => row.status === "pending" && row.from_profile_id === userId);
  const historyRows = requests.filter(row => row.status !== "pending");
  const isApproved = profileStatus === "approved";

  if (loading) {
    return (
      <main className="leadership-page">
        <section className="leadership-shell panel leadership-loading">
          <LoaderCircle className="auth-spin" size={22} /> Đang tải thông tin kế nhiệm...
        </section>
      </main>
    );
  }

  return (
    <main className="leadership-page">
      <div className="leadership-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17} /> Về trang chủ</Link>
        <header className="leadership-heading">
          <span className="leadership-kicker">THE SCRAMBLED · GOVERNANCE</span>
          <h1><Crown size={34} /> Quản trị Leader & kế nhiệm</h1>
          <p>Chuyển giao quyền điều hành có xác nhận, có kiểm tra điều kiện và lưu lại lịch sử.</p>
        </header>

        {!userId ? (
          <section className="panel leadership-panel">
            <ShieldCheck size={28} />
            <h2>Đăng nhập để tiếp tục</h2>
            <p>Khu vực kế nhiệm chỉ dành cho tài khoản thành viên đã đăng nhập.</p>
            <Link href="/login" className="primary auth-action">Đăng nhập</Link>
          </section>
        ) : (
          <>
            <section className="panel leadership-panel leadership-current">
              <div className="leadership-current-icon"><Crown size={24} /></div>
              <div>
                <span className="leadership-label">LEADER ĐANG NẮM QUYỀN</span>
                <h2>{currentLeaderName || "Chưa có Leader được kích hoạt"}</h2>
                <p>
                  {currentLeaderName
                    ? "Hệ thống chỉ cho phép một Leader tại một thời điểm."
                    : "Tài khoản Leader đầu tiên cần hoàn tất lời mời Supabase trước khi có thể khởi tạo bàn giao."}
                </p>
              </div>
            </section>

            {notice && <div className="auth-success"><CheckCircle2 size={18} />{notice}</div>}
            {error && <div className="auth-error"><CircleAlert size={18} />{error}</div>}

            {!isApproved && (
              <section className="panel leadership-panel">
                <h2>Tài khoản chưa được duyệt</h2>
                <p>Trạng thái hiện tại: <strong>{profileStatus || "chưa xác định"}</strong>. Chỉ thành viên đã được xác minh email và được duyệt hoạt động mới có thể trở thành Leader kế nhiệm.</p>
              </section>
            )}

            {incoming.map(request => (
              <section className="panel leadership-panel leadership-incoming" key={request.id}>
                <span className="leadership-label">LỜI ĐỀ NGHỊ GỬI ĐẾN BẠN</span>
                <h2>Bạn được đề cử làm Leader kế nhiệm</h2>
                <p>
                  Leader hiện tại <strong>{profiles[request.from_profile_id]?.display_name ?? "—"}</strong> đã chọn bạn tiếp nhận quyền điều hành.
                </p>
                {request.message && <blockquote className="leadership-message">{request.message}</blockquote>}
                <p className="muted">Gửi lúc {formatDate(request.requested_at)}. Khi chấp nhận, quyền Leader sẽ được chuyển ngay và Leader cũ sẽ không còn quyền này.</p>
                <div className="leadership-actions">
                  <button className="primary" disabled={busy || !isApproved} onClick={() => respond(request.id, true)}>
                    <CheckCircle2 size={17} /> Chấp nhận kế nhiệm
                  </button>
                  <button className="secondary" disabled={busy} onClick={() => respond(request.id, false)}>
                    <XCircle size={17} /> Từ chối
                  </button>
                </div>
              </section>
            ))}

            {isLeader && (
              <section className="panel leadership-panel">
                <div className="leadership-section-title">
                  <div><span className="leadership-label">LEADER HIỆN TẠI</span><h2>Đề cử người kế nhiệm</h2></div>
                  <span className="leadership-pill"><ShieldCheck size={15} /> Toàn quyền Leader</span>
                </div>
                {outgoing ? (
                  <div className="leadership-pending">
                    <span className="leadership-label">ĐANG CHỜ XÁC NHẬN</span>
                    <h3>{profiles[outgoing.to_profile_id]?.display_name ?? "Người kế nhiệm được chọn"}</h3>
                    <p>{outgoing.message || "Bạn chưa thêm lời nhắn cho người kế nhiệm."}</p>
                    <small>Đề nghị gửi lúc {formatDate(outgoing.requested_at)}. Quyền Leader chưa thay đổi.</small>
                    <button className="secondary" disabled={busy} onClick={() => cancel(outgoing.id)}>Rút đề nghị</button>
                  </div>
                ) : candidates.length === 0 ? (
                  <div className="leadership-empty">
                    <UserRound size={25} />
                    <h3>Chưa có người đủ điều kiện</h3>
                    <p>Người kế nhiệm cần có email đã xác minh, hồ sơ đã được duyệt và không phải Leader hiện tại. Khi thành viên đủ điều kiện, danh sách sẽ tự cập nhật.</p>
                  </div>
                ) : (
                  <form className="leadership-form" onSubmit={createProposal}>
                    <label>
                      Chọn thành viên kế nhiệm
                      <select value={selectedCandidate} onChange={event => setSelectedCandidate(event.target.value)} required>
                        <option value="">— Chọn thành viên —</option>
                        {candidates.map(candidate => (
                          <option key={candidate.candidate_id} value={candidate.candidate_id}>
                            {candidate.display_name} (@{candidate.username})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Lời nhắn bàn giao (không bắt buộc)
                      <textarea value={message} onChange={event => setMessage(event.target.value)} maxLength={500} rows={3} placeholder="Ghi chú hoặc lời nhắn dành cho người kế nhiệm..." />
                    </label>
                    <div className="leadership-warning">
                      <ShieldCheck size={18} />
                      Đề cử chưa làm thay đổi quyền. Người được chọn phải tự đăng nhập và xác nhận; khi họ chấp nhận, hệ thống chuyển quyền trong cùng một giao dịch.
                    </div>
                    <button className="primary auth-action" type="submit" disabled={busy || !selectedCandidate}>
                      {busy ? <><LoaderCircle className="auth-spin" size={17} /> Đang gửi...</> : "Gửi đề nghị kế nhiệm"}
                    </button>
                  </form>
                )}
              </section>
            )}

            {!isLeader && !incoming.length && isApproved && !currentLeaderName && (
              <section className="panel leadership-panel">
                <h2>Chưa thể khởi tạo bàn giao</h2>
                <p>Hệ thống chưa có Leader đang nắm quyền. Quyền Leader đầu tiên phải được kích hoạt qua lời mời ban đầu trong Supabase.</p>
              </section>
            )}

            {!isLeader && !incoming.length && isApproved && currentLeaderName && (
              <section className="panel leadership-panel">
                <h2>Khu vực dành cho người kế nhiệm</h2>
                <p>Bạn chưa có đề nghị bàn giao đang chờ xử lý. Chỉ Leader hiện tại mới có thể đề cử người kế nhiệm.</p>
              </section>
            )}

            <section className="panel leadership-panel">
              <div className="leadership-section-title">
                <div><span className="leadership-label">AUDIT TRAIL</span><h2><History size={22} /> Lịch sử bàn giao</h2></div>
                <span className="leadership-count">{historyRows.length} bản ghi</span>
              </div>
              {historyRows.length === 0 ? (
                <p className="muted">Chưa có lần bàn giao Leader nào được ghi nhận.</p>
              ) : (
                <div className="leadership-history">
                  {historyRows.map(row => (
                    <article className="leadership-history-row" key={row.id}>
                      <div className="leadership-history-icon"><History size={17} /></div>
                      <div className="leadership-history-content">
                        <strong>{profiles[row.from_profile_id]?.display_name ?? "Leader cũ"} <span>→</span> {profiles[row.to_profile_id]?.display_name ?? "Người kế nhiệm"}</strong>
                        <small>{formatDate(row.completed_at ?? row.responded_at ?? row.requested_at)}</small>
                      </div>
                      <span className={`leadership-status status-${row.status}`}>{statusText[row.status]}</span>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <p className="leadership-account">Đang đăng nhập: {displayName} · {email}</p>
          </>
        )}
      </div>
    </main>
  );
}
