"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Bell, BookOpen, CheckCircle2, CircleAlert, Crown, LoaderCircle,
  LogOut, MessageCircle, Plus, RefreshCw, Send, ShieldCheck, Trash2,
} from "lucide-react";
import { createClient } from "../../lib/supabase";

type Tab = "announcements" | "formulas" | "chat";
type ProfileUser = { id: string; email?: string };
type Announcement = { id: string; author_id: string; title: string; body: string; created_at: string };
type Gen = { id: string; name: string; generation_number: number };
type SolveMethod = { id: string; name: string };
type SolveStep = { id: string; method_id: string; name: string; sort_order: number };
type Formula = { id: string; author_id: string; case_name: string; algorithm: string; notes: string; created_at: string };
type ChatMessage = { id: string; author_id: string; gen_id: string; department: "player" | "media"; body: string; created_at: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function ClubWorkspacePage() {
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("announcements");
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("Thành viên");
  const [profileStatus, setProfileStatus] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [gens, setGens] = useState<Gen[]>([]);
  const [methods, setMethods] = useState<SolveMethod[]>([]);
  const [steps, setSteps] = useState<SolveStep[]>([]);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [selectedStepId, setSelectedStepId] = useState("");
  const [selectedGenId, setSelectedGenId] = useState("");
  const [department, setDepartment] = useState<"player" | "media">("player");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [formulaTitle, setFormulaTitle] = useState("");
  const [formulaAlgorithm, setFormulaAlgorithm] = useState("");
  const [formulaNotes, setFormulaNotes] = useState("");
  const [genName, setGenName] = useState("");
  const [genNumber, setGenNumber] = useState("1");
  const [chatBody, setChatBody] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isLeader = roleIds.includes("leader");
  const canManageFormulas = isLeader || roleIds.includes("solving-guide") || roleIds.includes("head-solving-guide");
  const selectedStep = steps.find(step => step.id === selectedStepId);
  const selectedMethod = methods.find(method => method.id === selectedStep?.method_id);
  const selectedGen = gens.find(gen => gen.id === selectedGenId);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested === "formulas" || requested === "chat" || requested === "announcements") {
      setTab(requested);
    }
  }, []);

  const loadIdentity = useCallback(async (user: ProfileUser | null) => {
    if (!user) {
      setUserId("");
      setEmail("");
      setDisplayName("Thành viên");
      setProfileStatus("");
      setRoleIds([]);
      setAuthLoading(false);
      return;
    }

    setUserId(user.id);
    setEmail(user.email ?? "");
    const [profileResult, rolesResult] = await Promise.all([
      supabase.from("profiles").select("display_name,status").eq("id", user.id).maybeSingle(),
      supabase.from("profile_roles").select("role_id").eq("profile_id", user.id),
    ]);

    setDisplayName(profileResult.data?.display_name || user.email || "Thành viên");
    setProfileStatus(String(profileResult.data?.status ?? ""));
    setRoleIds((rolesResult.data ?? []).map((row: { role_id: string }) => row.role_id));
    if (profileResult.error) setError(profileResult.error.message);
    if (rolesResult.error) setError(rolesResult.error.message);
    setAuthLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) void loadIdentity(data.session?.user ?? null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => {
        if (active) void loadIdentity(session?.user ?? null);
      });
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [supabase, loadIdentity]);

  const refreshWorkspace = useCallback(async () => {
    if (!userId) return;
    setDataLoading(true);
    setError("");
    const [noticeResult, genResult, methodResult, stepResult] = await Promise.all([
      supabase.from("announcements").select("id,author_id,title,body,created_at").order("created_at", { ascending: false }).limit(50),
      supabase.from("gens").select("id,name,generation_number").order("generation_number", { ascending: true }),
      supabase.from("solve_methods").select("id,name").order("sort_order", { ascending: true }),
      supabase.from("solve_steps").select("id,method_id,name,sort_order").order("sort_order", { ascending: true }),
    ]);

    if (noticeResult.error) setError(noticeResult.error.message);
    if (genResult.error) setError(genResult.error.message);
    if (methodResult.error) setError(methodResult.error.message);
    if (stepResult.error) setError(stepResult.error.message);

    setAnnouncements((noticeResult.data ?? []) as Announcement[]);
    const genRows = (genResult.data ?? []) as Gen[];
    setGens(genRows);
    setActiveGenFallback(genRows);
    setMethods((methodResult.data ?? []) as SolveMethod[]);
    const stepRows = (stepResult.data ?? []) as SolveStep[];
    setSteps(stepRows);
    setSelectedStepId(current => current || stepRows[0]?.id || "");
    setGenNumber(String(Math.max(0, ...genRows.map(gen => gen.generation_number)) + 1));
    setDataLoading(false);
  }, [supabase, userId]);

  function setActiveGenFallback(rows: Gen[]) {
    setSelectedGenId(current => current && rows.some(gen => gen.id === current) ? current : (rows[0]?.id ?? ""));
  }

  useEffect(() => {
    if (userId) void refreshWorkspace();
  }, [userId, refreshWorkspace]);

  const loadFormulas = useCallback(async () => {
    if (!userId || !selectedStepId) {
      setFormulas([]);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("algorithms")
      .select("id,author_id,case_name,algorithm,notes,created_at")
      .eq("step_id", selectedStepId)
      .order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    setFormulas((data ?? []) as Formula[]);
  }, [supabase, userId, selectedStepId]);

  useEffect(() => {
    if (tab === "formulas") void loadFormulas();
  }, [tab, loadFormulas]);

  const loadMessages = useCallback(async () => {
    if (!userId || !selectedGenId) {
      setMessages([]);
      setMemberNames({});
      return;
    }
    const { data, error: queryError } = await supabase
      .from("chat_messages")
      .select("id,author_id,gen_id,department,body,created_at")
      .eq("gen_id", selectedGenId)
      .eq("department", department)
      .is("recalled_at", null)
      .order("created_at", { ascending: true })
      .limit(150);

    if (queryError) {
      setError(queryError.message);
      setMessages([]);
      return;
    }

    const rows = (data ?? []) as ChatMessage[];
    setMessages(rows);
    const authorIds = Array.from(new Set(rows.map(row => row.author_id)));
    if (authorIds.length) {
      const { data: profiles } = await supabase.from("profiles").select("id,display_name").in("id", authorIds);
      const names: Record<string, string> = {};
      for (const profile of profiles ?? []) names[profile.id] = profile.display_name;
      setMemberNames(names);
    } else {
      setMemberNames({});
    }
  }, [supabase, userId, selectedGenId, department]);

  useEffect(() => {
    if (tab === "chat") void loadMessages();
  }, [tab, loadMessages]);

  async function submitAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLeader || !userId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    const { error: insertError } = await supabase.from("announcements").insert({
      author_id: userId,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
    });
    if (insertError) setError(insertError.message);
    else {
      setNoticeTitle("");
      setNoticeBody("");
      setSuccess("Thông báo đã được đăng.");
      await refreshWorkspace();
    }
    setBusy(false);
  }

  async function deleteAnnouncement(id: string) {
    if (!isLeader) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await supabase.from("announcements").delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else {
      setSuccess("Đã xóa thông báo.");
      await refreshWorkspace();
    }
    setBusy(false);
  }

  async function submitFormula(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageFormulas || !userId || !selectedStepId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    const { error: insertError } = await supabase.from("algorithms").insert({
      step_id: selectedStepId,
      author_id: userId,
      case_name: formulaTitle.trim(),
      algorithm: formulaAlgorithm.trim(),
      notes: formulaNotes.trim(),
    });
    if (insertError) setError(insertError.message);
    else {
      setFormulaTitle("");
      setFormulaAlgorithm("");
      setFormulaNotes("");
      setSuccess("Công thức đã được lưu vào đúng bước giải.");
      await loadFormulas();
    }
    setBusy(false);
  }

  async function deleteFormula(id: string) {
    if (!canManageFormulas) return;
    setBusy(true);
    const { error: deleteError } = await supabase.from("algorithms").delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else {
      setSuccess("Đã xóa công thức.");
      await loadFormulas();
    }
    setBusy(false);
  }

  async function createGeneration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLeader) return;
    setBusy(true);
    setError("");
    setSuccess("");
    const { data, error: insertError } = await supabase
      .from("gens")
      .insert({ name: genName.trim(), generation_number: Number(genNumber) })
      .select("id,name,generation_number")
      .single();
    if (insertError) setError(insertError.message);
    else {
      setGenName("");
      setSuccess("Đã tạo Gen và mở hai phòng chat theo ban.");
      await refreshWorkspace();
      if (data?.id) setSelectedGenId(data.id);
    }
    setBusy(false);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !selectedGenId || !chatBody.trim()) return;
    setBusy(true);
    setError("");
    const { error: insertError } = await supabase.from("chat_messages").insert({
      author_id: userId,
      gen_id: selectedGenId,
      department,
      body: chatBody.trim(),
      attachments: [],
    });
    if (insertError) setError(insertError.message);
    else {
      setChatBody("");
      await loadMessages();
    }
    setBusy(false);
  }

  async function signOut() {
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else {
      setSuccess("Bạn đã đăng xuất.");
      await loadIdentity(null);
    }
    setBusy(false);
  }

  if (authLoading) {
    return <main className="club-page"><section className="club-shell club-loading"><LoaderCircle className="auth-spin" /> Đang kiểm tra phiên đăng nhập...</section></main>;
  }

  if (!userId) {
    return (
      <main className="club-page">
        <section className="club-shell panel club-empty">
          <Link href="/" className="auth-back"><ArrowLeft size={17} /> Về trang chủ</Link>
          <ShieldCheck size={38} />
          <h1>Không gian điều hành CLB</h1>
          <p>Bạn cần đăng nhập để xem thông báo nội bộ, kho công thức và các phòng chat theo Gen.</p>
          <Link className="primary auth-action" href="/login">Đăng nhập</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="club-page">
      <div className="club-shell">
        <header className="club-header">
          <div>
            <Link href="/" className="auth-back"><ArrowLeft size={17} /> Trang chủ</Link>
            <span className="leadership-kicker">THE SCRAMBLED · MEMBER WORKSPACE</span>
            <h1>Không gian CLB</h1>
            <p>Thông báo chính thức, kho công thức Rubik và phòng chat theo Gen.</p>
          </div>
          <div className="club-account">
            <span className="club-account-icon">{isLeader ? <Crown size={18} /> : <ShieldCheck size={18} />}</span>
            <span><strong>{displayName}</strong><small>{isLeader ? "Leader · Toàn quyền" : profileStatus === "approved" ? "Thành viên đã duyệt" : "Đang chờ duyệt"}</small></span>
            <button className="secondary club-logout" onClick={signOut} disabled={busy}><LogOut size={16} /> Đăng xuất</button>
          </div>
        </header>

        {profileStatus !== "approved" && (
          <div className="auth-note"><ShieldCheck size={18} /> Hồ sơ của bạn hiện ở trạng thái {profileStatus || "chưa xác định"}. Một số chức năng nội bộ sẽ chưa khả dụng.</div>
        )}
        {error && <div className="auth-error"><CircleAlert size={18} />{error}</div>}
        {success && <div className="auth-success"><CheckCircle2 size={18} />{success}</div>}

        <nav className="club-tabs" aria-label="Khu vực CLB">
          <button className={tab === "announcements" ? "active" : ""} onClick={() => setTab("announcements")}><Bell size={17} /> Thông báo</button>
          <button className={tab === "formulas" ? "active" : ""} onClick={() => setTab("formulas")}><BookOpen size={17} /> Công thức</button>
          <button className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}><MessageCircle size={17} /> Nhóm chat</button>
          <button className="club-refresh" onClick={() => tab === "chat" ? void loadMessages() : tab === "formulas" ? void loadFormulas() : void refreshWorkspace()} disabled={dataLoading}><RefreshCw size={15} /> Làm mới</button>
        </nav>

        {tab === "announcements" && (
          <section className="club-section">
            <div className="club-section-heading"><div><span className="leadership-label">CLUB NEWS</span><h2>Thông báo CLB</h2><p>Các thông báo được lưu trực tiếp trên Supabase.</p></div><span className="club-count">{announcements.length} thông báo</span></div>
            {isLeader && (
              <form className="club-form panel" onSubmit={submitAnnouncement}>
                <div className="club-form-heading"><Crown size={19} /><strong>Đăng thông báo với quyền Leader</strong></div>
                <label>Tiêu đề<input value={noticeTitle} onChange={event => setNoticeTitle(event.target.value)} required maxLength={160} placeholder="Ví dụ: Lịch sinh hoạt CLB tuần này" /></label>
                <label>Nội dung<textarea value={noticeBody} onChange={event => setNoticeBody(event.target.value)} required rows={5} placeholder="Nhập nội dung thông báo..." /></label>
                <button className="primary" type="submit" disabled={busy || !noticeTitle.trim() || !noticeBody.trim()}>{busy ? <LoaderCircle className="auth-spin" size={17} /> : <Send size={17} />} Đăng thông báo</button>
              </form>
            )}
            <div className="club-feed">
              {announcements.length === 0 ? <div className="club-empty panel"><Bell size={28} /><h3>Chưa có thông báo nào</h3><p>{isLeader ? "Bạn có thể đăng thông báo đầu tiên bằng khung soạn thảo phía trên." : "Thông báo của CLB sẽ xuất hiện tại đây."}</p></div> :
                announcements.map(item => (
                  <article className="club-post panel" key={item.id}>
                    <div className="club-post-meta"><span>{item.author_id === userId ? displayName : "Ban quản trị CLB"}</span><time>{formatDate(item.created_at)}</time></div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                    {isLeader && <button className="club-delete" onClick={() => void deleteAnnouncement(item.id)} disabled={busy}><Trash2 size={15} /> Xóa thông báo</button>}
                  </article>
                ))
              }
            </div>
          </section>
        )}

        {tab === "formulas" && (
          <section className="club-section">
            <div className="club-section-heading"><div><span className="leadership-label">SOLVING LIBRARY</span><h2>Kho công thức Rubik</h2><p>Chọn phương pháp và bước giải để xem hoặc đăng công thức.</p></div><span className="club-count">{formulas.length} công thức</span></div>
            <div className="club-filter panel">
              <label>Phương pháp và bước giải
                <select value={selectedStepId} onChange={event => setSelectedStepId(event.target.value)}>
                  {methods.map(method => (
                    <optgroup label={method.name} key={method.id}>
                      {steps.filter(step => step.method_id === method.id).map(step => <option key={step.id} value={step.id}>{step.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <div className="club-current-step">{selectedMethod?.name ?? "Phương pháp"} · {selectedStep?.name ?? "Chọn bước giải"}</div>
            </div>
            {canManageFormulas && (
              <form className="club-form panel" onSubmit={submitFormula}>
                <div className="club-form-heading"><Crown size={19} /><strong>Đăng công thức {isLeader ? "với quyền Leader" : "được phân quyền"}</strong></div>
                <label>Tên trường hợp<input value={formulaTitle} onChange={event => setFormulaTitle(event.target.value)} required maxLength={160} placeholder="Ví dụ: Sune, Anti-Sune, T-perm..." /></label>
                <label>Thuật toán<input value={formulaAlgorithm} onChange={event => setFormulaAlgorithm(event.target.value)} required placeholder="R U R' U R U2 R'" /></label>
                <label>Ghi chú<textarea value={formulaNotes} onChange={event => setFormulaNotes(event.target.value)} rows={3} placeholder="Mẹo nhận diện, fingertrick hoặc lưu ý..." /></label>
                <button className="primary" type="submit" disabled={busy || !selectedStepId || !formulaTitle.trim() || !formulaAlgorithm.trim()}>{busy ? <LoaderCircle className="auth-spin" size={17} /> : <Plus size={17} />} Lưu công thức</button>
              </form>
            )}
            <div className="club-feed">
              {formulas.length === 0 ? <div className="club-empty panel"><BookOpen size={28} /><h3>Chưa có công thức ở bước này</h3><p>{canManageFormulas ? "Bạn có thể đăng công thức đầu tiên ở khung phía trên." : "Các công thức được ban chuyên môn đăng sẽ hiển thị tại đây."}</p></div> :
                formulas.map(item => (
                  <article className="club-post panel" key={item.id}>
                    <div className="club-post-meta"><span>{item.author_id === userId ? displayName : "Thành viên CLB"}</span><time>{formatDate(item.created_at)}</time></div>
                    <h3>{item.case_name}</h3>
                    <code className="club-algorithm">{item.algorithm}</code>
                    {item.notes && <p>{item.notes}</p>}
                    {canManageFormulas && <button className="club-delete" onClick={() => void deleteFormula(item.id)} disabled={busy}><Trash2 size={15} /> Xóa công thức</button>}
                  </article>
                ))
              }
            </div>
          </section>
        )}

        {tab === "chat" && (
          <section className="club-section">
            <div className="club-section-heading"><div><span className="leadership-label">GEN CHAT ROOMS</span><h2>Nhóm chat theo Gen</h2><p>Mỗi Gen có phòng Ban chuyên môn và Ban truyền thông. Leader có quyền truy cập toàn CLB.</p></div></div>

            {isLeader && (
              <form className="club-form panel club-gen-form" onSubmit={createGeneration}>
                <div className="club-form-heading"><Crown size={19} /><strong>Tạo Gen / nhóm chat</strong></div>
                <div className="club-inline-fields">
                  <label>Tên Gen<input value={genName} onChange={event => setGenName(event.target.value)} required placeholder="Ví dụ: Gen 1" /></label>
                  <label>Số thứ tự<input type="number" min="1" step="1" value={genNumber} onChange={event => setGenNumber(event.target.value)} required /></label>
                </div>
                <button className="primary" type="submit" disabled={busy || !genName.trim() || Number(genNumber) < 1}>{busy ? <LoaderCircle className="auth-spin" size={17} /> : <Plus size={17} />} Tạo Gen</button>
              </form>
            )}

            {gens.length === 0 ? (
              <div className="club-empty panel"><MessageCircle size={28} /><h3>Chưa có Gen nào được tạo</h3><p>{isLeader ? "Tạo Gen ở khung phía trên. Hệ thống sẽ dùng Gen đó làm không gian cho hai phòng chat theo ban." : "Phòng chat sẽ xuất hiện sau khi Leader thiết lập các Gen."}</p></div>
            ) : (
              <div className="club-chat-layout">
                <aside className="club-chat-sidebar panel">
                  <label>Chọn Gen<select value={selectedGenId} onChange={event => setSelectedGenId(event.target.value)}>{gens.map(gen => <option key={gen.id} value={gen.id}>{gen.name} · Gen {gen.generation_number}</option>)}</select></label>
                  <label>Phòng chat<select value={department} onChange={event => setDepartment(event.target.value as "player" | "media")}><option value="player">Ban chuyên môn</option><option value="media">Ban truyền thông</option></select></label>
                  <div className="club-room-note"><ShieldCheck size={17} /> {isLeader ? "Leader có thể xem và gửi tin nhắn trong mọi phòng chat." : "Bạn chỉ có thể truy cập phòng thuộc Gen và ban được phân công."}</div>
                </aside>
                <div className="club-chat-main panel">
                  <div className="club-chat-title"><div><strong>{selectedGen?.name ?? "Gen"} · {department === "player" ? "Ban chuyên môn" : "Ban truyền thông"}</strong><small>{messages.length} tin nhắn đang tải</small></div><button className="secondary club-icon-button" onClick={() => void loadMessages()} title="Tải lại tin nhắn"><RefreshCw size={16} /></button></div>
                  <div className="club-chat-messages">
                    {messages.length === 0 ? <div className="club-chat-empty">Chưa có tin nhắn trong phòng này. Hãy bắt đầu cuộc trò chuyện.</div> :
                      messages.map(message => (
                        <article className={message.author_id === userId ? "club-message own" : "club-message"} key={message.id}>
                          <div><strong>{message.author_id === userId ? displayName : memberNames[message.author_id] || "Thành viên"}</strong><time>{formatDate(message.created_at)}</time></div>
                          <p>{message.body}</p>
                        </article>
                      ))
                    }
                  </div>
                  <form className="club-chat-compose" onSubmit={sendMessage}>
                    <textarea value={chatBody} onChange={event => setChatBody(event.target.value)} rows={2} placeholder="Nhập tin nhắn..." required />
                    <button className="primary" type="submit" disabled={busy || !chatBody.trim()}><Send size={17} /> Gửi</button>
                  </form>
                </div>
              </div>
            )}
          </section>
        )}
        <p className="club-footer-account">Đang đăng nhập: {email} · {isLeader ? "Leader" : "Thành viên"}</p>
      </div>
    </main>
  );
}
