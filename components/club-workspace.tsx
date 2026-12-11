"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, BookOpen, CheckCircle2, CircleAlert, Crown, File, Image as ImageIcon,
  LoaderCircle, MessageCircle, Paperclip, Plus, RefreshCw, Send, ShieldCheck, Trash2, RotateCcw, Pin, PinOff, Images,
} from "lucide-react";
import { createClient } from "../lib/supabase";

type Tab = "announcements" | "formulas" | "chat";
type Attachment = { path: string; name: string; mimeType: string; size: number; url?: string; downloadUrl?: string };
type Gen = { id: string; name: string; generation_number: number; is_archived: boolean };
type SolveMethod = { id: string; name: string };
type SolveStep = { id: string; method_id: string; name: string; sort_order: number };
type Announcement = { id: string; author_id: string | null; title: string; body: string; attachments: Attachment[]; audience: "public" | "members"; created_at: string };
type Comment = { id: string; announcement_id: string; author_id: string; body: string; attachments: Attachment[]; created_at: string; edited_at: string | null; parent_comment_id: string | null };
type Formula = { id: string; author_id: string; case_name: string; algorithm: string; notes: string; attachments: Attachment[]; created_at: string };
type ChatMessage = { id: string; author_id: string; gen_id: string; department: "player" | "media"; body: string; attachments: Attachment[]; recalled_at: string | null; created_at: string; is_pinned?: boolean };
type RoomMediaItem = { id: string; author_id: string; created_at: string; attachments: Attachment[] };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function AttachmentList({ items }: { items: Attachment[] }) {
  if (!items.length) return null;
  if (items.length === 1 && items[0].mimeType.startsWith("image/") && items[0].url) {
    const item = items[0];
    return <div className="club-attachments club-attachments-single-image">
      <figure className="club-attachment-hero">
        <a href={item.url} target="_blank" rel="noreferrer" aria-label={"Mở ảnh "+item.name}>
          <img src={item.url} alt={item.name}/>
        </a>
        <figcaption>
          <a className="club-attachment-download" href={item.downloadUrl || item.url} target="_blank" rel="noreferrer" download={item.name}>
            <File size={15}/> {item.name} · Mở / lưu ảnh ({Math.max(1, Math.round(item.size / 1024))} KB)
          </a>
        </figcaption>
      </figure>
    </div>;
  }
  return <div className="club-attachments">{items.map(item => (
    <a className="club-attachment" href={item.downloadUrl || item.url || "#"} key={item.path} target="_blank" rel="noreferrer" download={item.name}>
      {item.mimeType.startsWith("image/") && item.url
        ? <img src={item.url} alt={item.name}/>
        : item.mimeType.startsWith("video/") && item.url
          ? <video src={item.url} controls preload="metadata" aria-label={item.name}/>
          : <span className="club-attachment-file"><File size={22}/></span>}
      <span><strong>{item.name}</strong><small>{Math.max(1, Math.round(item.size / 1024))} KB · Mở/tải tệp</small></span>
    </a>
  ))}</div>;
}

export function ClubWorkspacePage({ initialTab }: { initialTab: Tab }) {
  const supabase = useMemo(() => createClient(), []);
  const tab = initialTab;
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("Thành viên");
  const [profileStatus, setProfileStatus] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<{ id: string; department: "player" | "media" | null }[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [gens, setGens] = useState<Gen[]>([]);
  const [methods, setMethods] = useState<SolveMethod[]>([]);
  const [steps, setSteps] = useState<SolveStep[]>([]);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessageIds, setPinnedMessageIds] = useState<string[]>([]);
  const [roomMedia, setRoomMedia] = useState<RoomMediaItem[]>([]);
  const [chatView, setChatView] = useState<"messages" | "media" | "pinned">("messages");
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [selectedStepId, setSelectedStepId] = useState("");
  const [selectedGenId, setSelectedGenId] = useState("");
  const [department, setDepartment] = useState<"player" | "media">("player");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeFiles, setNoticeFiles] = useState<File[]>([]);
  const [noticeAudience, setNoticeAudience] = useState<"public" | "members">("members");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentFiles, setCommentFiles] = useState<Record<string, File[]>>({});
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [formulaTitle, setFormulaTitle] = useState("");
  const [formulaAlgorithm, setFormulaAlgorithm] = useState("");
  const [formulaNotes, setFormulaNotes] = useState("");
  const [formulaFiles, setFormulaFiles] = useState<File[]>([]);
  const [chatBody, setChatBody] = useState("");
  const [chatFiles, setChatFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isLeader = roleIds.includes("leader");
  const isApproved = profileStatus === "approved" && !roleIds.includes("unclassified");
  const canPostAnnouncements = isApproved && (isLeader || roleIds.some(id => roles.some(role => role.id === id && role.department === "media")));
  const canManageFormulas = isLeader || roleIds.includes("solving-guide") || roleIds.includes("head-solving-guide");
  const canManageAllFormulas = isLeader || roleIds.includes("head-solving-guide");
  const sectionTitle = tab === "announcements" ? "Thông báo CLB" : tab === "formulas" ? "Kho công thức" : "Nhóm chat";
  const selectedStep = steps.find(step => step.id === selectedStepId);
  const selectedMethod = methods.find(method => method.id === selectedStep?.method_id);
  const selectedGen = gens.find(gen => gen.id === selectedGenId);

  const signAttachments = useCallback(async (input: unknown): Promise<Attachment[]> => {
    const rows = Array.isArray(input) ? input as Attachment[] : [];
    return Promise.all(rows.map(async item => {
      if (!item?.path) return item;
      if (item.path.startsWith("http")) return { ...item, url: item.path };
      const [{ data: viewData }, { data: downloadData }] = await Promise.all([
        supabase.storage.from("club-media").createSignedUrl(item.path, 60 * 60 * 12),
        supabase.storage.from("club-media").createSignedUrl(item.path, 60 * 60 * 12, { download: item.name }),
      ]);
      return { ...item, url: viewData?.signedUrl ?? "", downloadUrl: downloadData?.signedUrl ?? viewData?.signedUrl ?? "" };
    }));
  }, [supabase]);

  const uploadFiles = useCallback(async (files: File[]): Promise<Attachment[]> => {
    const uploaded: Attachment[] = [];
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) throw new Error("Mỗi tệp không được vượt quá 50 MB: " + file.name);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
      const path = "club/" + userId + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("club-media").upload(path, file, {
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw new Error("Không thể tải tệp " + file.name + ": " + uploadError.message);
      uploaded.push({ path, name: file.name, mimeType: file.type || "application/octet-stream", size: file.size });
    }
    return uploaded;
  }, [supabase, userId]);

  const loadIdentity = useCallback(async (user: { id: string; email?: string } | null) => {
    if (!user) {
      setUserId(""); setEmail(""); setUsername(""); setDisplayName("Thành viên"); setProfileStatus(""); setRoleIds([]);
      setAuthLoading(false); return;
    }
    setUserId(user.id); setEmail(user.email ?? "");
    const [profileResult, rolesResult, catalogResult] = await Promise.all([
      supabase.from("profiles").select("username,display_name,status").eq("id", user.id).maybeSingle(),
      supabase.from("profile_roles").select("role_id").eq("profile_id", user.id),
      supabase.from("roles").select("id,department"),
    ]);
    setUsername(profileResult.data?.username ?? "");
    setDisplayName(profileResult.data?.display_name ?? user.email ?? "Thành viên");
    setProfileStatus(String(profileResult.data?.status ?? ""));
    setRoleIds((rolesResult.data ?? []).map(row => row.role_id));
    setRoles((catalogResult.data ?? []) as { id: string; department: "player" | "media" | null }[]);
    if (profileResult.error) setError(profileResult.error.message);
    if (rolesResult.error) setError(rolesResult.error.message);
    setAuthLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) void loadIdentity(data.session?.user ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => { if (active) void loadIdentity(session?.user ?? null); });
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase, loadIdentity]);

  const loadAnnouncements = useCallback(async () => {
    const { data, error: noticeError } = await supabase.from("announcements")
      .select("id,author_id,title,body,attachments,audience,created_at")
      .order("created_at", { ascending: false }).limit(50);
    if (noticeError) {
      setError(noticeError.message);
      setAnnouncements([]);
      setComments([]);
      return;
    }

    const noticeRows = await Promise.all((data ?? []).map(async row => ({
      ...row, attachments: await signAttachments(row.attachments),
    }))) as Announcement[];
    setAnnouncements(noticeRows);

    if (userId && isApproved && noticeRows.length) {
      const { data: commentRows, error: commentError } = await supabase.from("announcement_comments")
        .select("id,announcement_id,author_id,body,attachments,created_at,edited_at,parent_comment_id")
        .in("announcement_id", noticeRows.map(row => row.id))
        .order("created_at", { ascending: true });
      if (commentError) setError(commentError.message);
      const signedComments = await Promise.all((commentRows ?? []).map(async row => ({
        ...row, attachments: await signAttachments(row.attachments),
      }))) as Comment[];
      setComments(signedComments);

      const authorIds = Array.from(new Set([
        ...noticeRows.map(row => row.author_id),
        ...signedComments.map(row => row.author_id),
      ].filter((id): id is string => Boolean(id))));
      if (authorIds.length) {
        const { data: profiles, error: profilesError } = await supabase.from("profiles")
          .select("id,display_name,username").in("id", authorIds);
        if (profilesError) setError(profilesError.message);
        setMemberNames(current => ({
          ...current,
          ...Object.fromEntries((profiles ?? []).map(profile => [
            profile.id, profile.display_name?.trim() || profile.username,
          ])),
        }));
      }
    } else {
      setComments([]);
      if (!isApproved) setMemberNames({});
    }
  }, [supabase, userId, isApproved, signAttachments]);

  const refreshWorkspace = useCallback(async () => {
    if (!userId || !isApproved) return;
    setDataLoading(true); setError("");
    const [methodResult, stepResult] = await Promise.all([
      supabase.from("solve_methods").select("id,name").order("sort_order", { ascending: true }),
      supabase.from("solve_steps").select("id,method_id,name,sort_order").order("sort_order", { ascending: true }),
    ]);
    if (methodResult.error) setError(methodResult.error.message);
    if (stepResult.error) setError(stepResult.error.message);
    setMethods((methodResult.data ?? []) as SolveMethod[]);
    const stepRows = (stepResult.data ?? []) as SolveStep[];
    setSteps(stepRows);
    setSelectedStepId(current => current || stepRows[0]?.id || "");

    const { data: genRows, error: genError } = await supabase.from("gens")
      .select("id,name,generation_number,is_archived").eq("is_archived", false).order("generation_number", { ascending: true });
    if (genError) setError(genError.message);
    const allGenRows = (genRows ?? []) as Gen[];
    let visibleGens = allGenRows;
    if (!isLeader) {
      const { data: links, error: linkError } = await supabase.from("profile_gens").select("gen_id").eq("profile_id", userId);
      if (linkError) setError(linkError.message);
      const ownGenIds = (links ?? []).map(row => row.gen_id);
      visibleGens = allGenRows.filter(gen => ownGenIds.includes(gen.id));
    }
    setGens(visibleGens);
    setSelectedGenId(current => visibleGens.some(gen => gen.id === current) ? current : (visibleGens[0]?.id ?? ""));
    setDataLoading(false);
  }, [supabase, userId, isApproved, isLeader]);


  useEffect(() => { if (tab === "announcements") void loadAnnouncements(); }, [tab, loadAnnouncements]);
  useEffect(() => { if (userId && isApproved) void refreshWorkspace(); }, [userId, isApproved, refreshWorkspace]);

  const loadFormulas = useCallback(async () => {
    if (!userId || !isApproved || !selectedStepId) { setFormulas([]); return; }
    const { data, error: queryError } = await supabase.from("algorithms")
      .select("id,author_id,case_name,algorithm,notes,attachments,created_at")
      .eq("step_id", selectedStepId).order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    const rows = await Promise.all((data ?? []).map(async row => ({ ...row, attachments: await signAttachments(row.attachments) })));
    setFormulas(rows as Formula[]);
  }, [supabase, userId, isApproved, selectedStepId, signAttachments]);

  useEffect(() => { if (tab === "formulas") void loadFormulas(); }, [tab, loadFormulas]);

  const loadMessages = useCallback(async () => {
    if (!userId || !isApproved || !selectedGenId) { setMessages([]); setPinnedMessageIds([]); setMemberNames({}); return; }
    const { data, error: queryError } = await supabase.from("chat_messages")
      .select("id,author_id,gen_id,department,body,attachments,recalled_at,created_at")
      .eq("gen_id", selectedGenId).eq("department", department)
      .order("created_at", { ascending: true }).limit(1000);
    if (queryError) { setError(queryError.message); setMessages([]); return; }

    const { data: pinRows, error: pinError } = await supabase.from("chat_message_pins")
      .select("message_id").eq("gen_id", selectedGenId).eq("department", department);
    if (pinError) setError(pinError.message);
    const pinIds = (pinRows ?? []).map(row => row.message_id as string);
    const loadedIds = new Set((data ?? []).map(row => row.id));
    const missingPinnedIds = pinIds.filter(id => !loadedIds.has(id));
    let olderPinnedRows: typeof data = [];
    if (missingPinnedIds.length) {
      const { data: extraRows, error: extraError } = await supabase.from("chat_messages")
        .select("id,author_id,gen_id,department,body,attachments,recalled_at,created_at")
        .in("id", missingPinnedIds);
      if (extraError) setError(extraError.message);
      olderPinnedRows = extraRows ?? [];
    }
    const allRows = [...(data ?? []), ...olderPinnedRows];
    const rows = await Promise.all(allRows.map(async row => ({
      ...row, attachments: row.recalled_at ? [] : await signAttachments(row.attachments),
      is_pinned: pinIds.includes(row.id),
    }))) as ChatMessage[];
    rows.sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime());
    setMessages(rows);
    setPinnedMessageIds(pinIds);
    const authorIds = Array.from(new Set(rows.map(row => row.author_id).filter(Boolean)));
    if (authorIds.length) {
      const { data: profiles } = await supabase.from("profiles").select("id,display_name,username").in("id", authorIds);
      const names: Record<string, string> = {};
      for (const profile of profiles ?? []) names[profile.id] = profile.display_name?.trim() || profile.username;
      setMemberNames(names);
    } else setMemberNames({});
  }, [supabase, userId, isApproved, selectedGenId, department, signAttachments]);

  const loadRoomMedia = useCallback(async () => {
    if (!userId || !isApproved || !selectedGenId) { setRoomMedia([]); return; }
    const found: RoomMediaItem[] = [];
    for (let offset=0; ; offset+=500) {
      const { data, error: mediaError } = await supabase.from("chat_messages")
        .select("id,author_id,attachments,created_at")
        .eq("gen_id", selectedGenId).eq("department", department)
        .is("recalled_at", null).neq("attachments", "[]")
        .order("created_at", { ascending: false }).range(offset, offset+499);
      if (mediaError) { setError(mediaError.message); break; }
      const batch=data??[];
      for (const row of batch) {
        const signed=await signAttachments(row.attachments);
        if (signed.length) found.push({...row,attachments:signed} as RoomMediaItem);
      }
      if (batch.length<500) break;
    }
    setRoomMedia(found);
    const authorIds=Array.from(new Set(found.map(row=>row.author_id).filter(Boolean)));
    if(authorIds.length){
      const {data:profiles}=await supabase.from("profiles").select("id,display_name,username").in("id",authorIds);
      setMemberNames(current=>({...current,...Object.fromEntries((profiles??[]).map(profile=>[profile.id,profile.display_name?.trim()||profile.username]))}));
    }
  },[supabase,userId,isApproved,selectedGenId,department,signAttachments]);

  useEffect(() => { if (tab === "chat") void loadMessages(); }, [tab, loadMessages]);
  useEffect(() => { if (tab === "chat" && chatView === "media") void loadRoomMedia(); }, [tab, chatView, loadRoomMedia]);
  useEffect(() => { setChatView("messages"); setRoomMedia([]); }, [selectedGenId, department]);
  useEffect(() => {
    if (tab !== "chat" || !selectedGenId || !isApproved) return;
    const channel = supabase.channel("club-chat-" + selectedGenId + "-" + department)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: "gen_id=eq." + selectedGenId }, () => { void loadMessages(); if(chatView==="media")void loadRoomMedia(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_message_pins", filter: "gen_id=eq." + selectedGenId }, () => { void loadMessages(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, tab, selectedGenId, department, isApproved, loadMessages, loadRoomMedia, chatView]);

  async function submitAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPostAnnouncements || !userId) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const attachments = await uploadFiles(noticeFiles);
      const { error: insertError } = await supabase.from("announcements").insert({
        author_id: userId, title: noticeTitle.trim(), body: noticeBody.trim(), attachments, audience: noticeAudience,
      });
      if (insertError) throw insertError;
      setNoticeTitle(""); setNoticeBody(""); setNoticeFiles([]); setNoticeAudience("members");
      setSuccess(noticeAudience === "public" ? "Thông báo công khai đã được đăng." : "Thông báo dành cho thành viên CLB đã được đăng.");
      await loadAnnouncements();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể đăng thông báo.");
    }
    setBusy(false);
  }

  async function deleteAnnouncement(item: Announcement) {
    if (!isLeader && !canPostAnnouncements) return;
    if (!window.confirm("Xóa thông báo này?")) return;
    setBusy(true); setError("");
    const { error: deleteError } = await supabase.from("announcements").delete().eq("id", item.id);
    if (deleteError) setError(deleteError.message);
    else {
      const paths = item.attachments.map(file => file.path).filter(path => !path.startsWith("http"));
      if (paths.length) await supabase.storage.from("club-media").remove(paths);
      setSuccess("Đã xóa thông báo.");
      await loadAnnouncements();
    }
    setBusy(false);
  }

  async function submitComment(event: FormEvent<HTMLFormElement>, announcementId: string) {
    event.preventDefault();
    if (!isApproved) return;
    setBusy(true); setError("");
    try {
      const attachments = await uploadFiles(commentFiles[announcementId] ?? []);
      const body = (commentDrafts[announcementId] ?? "").trim();
      if (!body && attachments.length === 0) throw new Error("Nhập nội dung hoặc đính kèm tệp trước khi gửi.");
      const { error: insertError } = await supabase.from("announcement_comments").insert({
        announcement_id: announcementId, author_id: userId, body, attachments, parent_comment_id: null,
      });
      if (insertError) throw insertError;
      setCommentDrafts(current => ({ ...current, [announcementId]: "" }));
      setCommentFiles(current => ({ ...current, [announcementId]: [] }));
      await loadAnnouncements();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể gửi bình luận.");
    }
    setBusy(false);
  }

  async function saveCommentEdit(comment: Comment) {
    if (comment.author_id !== userId || !editingCommentBody.trim()) return;
    setBusy(true); setError("");
    const { error: updateError } = await supabase.from("announcement_comments")
      .update({ body: editingCommentBody.trim() }).eq("id", comment.id).eq("author_id", userId);
    if (updateError) setError(updateError.message);
    else { setEditingCommentId(null); setEditingCommentBody(""); setSuccess("Đã cập nhật bình luận."); await loadAnnouncements(); }
    setBusy(false);
  }

  async function deleteComment(comment: Comment) {
    if (comment.author_id !== userId || !window.confirm("Xóa bình luận này?")) return;
    setBusy(true); setError("");
    const { error: deleteError } = await supabase.from("announcement_comments").delete().eq("id", comment.id).eq("author_id", userId);
    if (deleteError) setError(deleteError.message);
    else { setSuccess("Đã xóa bình luận."); await loadAnnouncements(); }
    setBusy(false);
  }

  async function replyToComment(event: FormEvent<HTMLFormElement>, announcementId: string, parent: Comment) {
    event.preventDefault();
    if (!isApproved || parent.author_id === userId) return;
    const body = (replyDrafts[parent.id] ?? "").trim();
    if (!body) return;
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("announcement_comments").insert({
      announcement_id: announcementId, author_id: userId, body, attachments: [], parent_comment_id: parent.id,
    });
    if (insertError) setError(insertError.message);
    else { setReplyDrafts(current => ({ ...current, [parent.id]: "" })); setSuccess("Đã gửi câu trả lời."); await loadAnnouncements(); }
    setBusy(false);
  }

  async function submitFormula(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageFormulas || !userId || !selectedStepId) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const attachments = await uploadFiles(formulaFiles);
      const { error: insertError } = await supabase.from("algorithms").insert({
        step_id: selectedStepId, author_id: userId, case_name: formulaTitle.trim(),
        algorithm: formulaAlgorithm.trim(), notes: formulaNotes.trim(), attachments,
      });
      if (insertError) throw insertError;
      setFormulaTitle(""); setFormulaAlgorithm(""); setFormulaNotes(""); setFormulaFiles([]);
      setSuccess("Công thức đã được lưu vào đúng bước giải.");
      await loadFormulas();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu công thức.");
    }
    setBusy(false);
  }

  async function deleteFormula(item: Formula) {
    const permitted = isLeader || roleIds.includes("head-solving-guide") || item.author_id === userId;
    if (!permitted) return;
    setBusy(true); setError("");
    const { error: deleteError } = await supabase.from("algorithms").delete().eq("id", item.id);
    if (deleteError) setError(deleteError.message);
    else {
      const paths = item.attachments.map(file => file.path).filter(path => !path.startsWith("http"));
      if (paths.length) await supabase.storage.from("club-media").remove(paths);
      setSuccess("Đã xóa công thức.");
      await loadFormulas();
    }
    setBusy(false);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isApproved || !selectedGenId) return;
    setBusy(true); setError("");
    try {
      const attachments = await uploadFiles(chatFiles);
      const body = chatBody.trim();
      if (!body && attachments.length === 0) throw new Error("Nhập tin nhắn hoặc đính kèm tệp trước khi gửi.");
      const { error: insertError } = await supabase.from("chat_messages").insert({
        author_id: userId, gen_id: selectedGenId, department, body, attachments,
      });
      if (insertError) throw insertError;
      setChatBody(""); setChatFiles([]);
      await loadMessages();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể gửi tin nhắn.");
    }
    setBusy(false);
  }

  async function recallMessage(message: ChatMessage) {
    const canRecall = isLeader || (message.author_id === userId && Date.now() - new Date(message.created_at).getTime() <= 24 * 60 * 60 * 1000);
    if (!canRecall) return;
    setBusy(true); setError("");
    const { error: recallError } = await supabase.rpc("recall_chat_message", { p_message_id: message.id });
    if (recallError) setError(recallError.message);
    else { setSuccess("Đã thu hồi tin nhắn."); await loadMessages(); if(chatView==="media")await loadRoomMedia(); }
    setBusy(false);
  }

  async function toggleMessagePin(message: ChatMessage) {
    if (!selectedGenId || message.recalled_at) return;
    setBusy(true); setError(""); setSuccess("");
    const pinned=pinnedMessageIds.includes(message.id);
    const result = pinned
      ? await supabase.from("chat_message_pins").delete().eq("message_id",message.id).eq("gen_id",selectedGenId).eq("department",department)
      : await supabase.from("chat_message_pins").insert({message_id:message.id,gen_id:selectedGenId,department,pinned_by:userId});
    if(result.error)setError(result.error.message);
    else {setSuccess(pinned?"Đã bỏ ghim tin nhắn.":"Đã ghim tin nhắn trong phòng này.");await loadMessages();}
    setBusy(false);
  }

  if (authLoading) return <main className="club-page"><section className="club-shell club-loading"><LoaderCircle className="auth-spin"/> Đang kiểm tra phiên đăng nhập...</section></main>;
  if (!userId && tab !== "announcements") return <main className="club-page"><section className="club-shell panel club-empty"><ShieldCheck size={38}/><h1>{sectionTitle}</h1><p>Bạn cần đăng nhập để truy cập khu vực này.</p><Link className="primary auth-action" href="/login">Đăng nhập</Link></section></main>;
  if (!isApproved && tab !== "announcements") return <main className="club-page"><section className="club-shell panel club-empty"><ShieldCheck size={38}/><h1>{sectionTitle}</h1><p>Tài khoản của bạn đang ở trạng thái {profileStatus || "chờ duyệt"} hoặc vẫn mang thẻ Chưa phân loại. Vui lòng chờ Leader phê duyệt và phân thẻ chức vụ.</p><Link className="secondary" href="/account">Mở Tài khoản</Link></section></main>;

  return (
    <main className="club-page">
      <div className="club-shell">
        <header className="club-header">
          <div><span className="leadership-kicker">THE SCRAMBLED · CLUB</span><h1>{tab === "announcements" ? "Thông báo CLB" : tab === "formulas" ? "Kho công thức" : "Nhóm chat"}</h1>{userId ? <p>Xin chào {displayName} · @{username}</p> : <p>Thông tin và hoạt động của cộng đồng The Scrambled.</p>}</div>
        </header>
        {error && <div className="auth-error"><CircleAlert size={18}/>{error}</div>}
        {success && <div className="auth-success"><CheckCircle2 size={18}/>{success}</div>}

        {tab === "announcements" && <section className="club-section">
          <div className="club-section-heading"><div><span className="leadership-kicker">CLUB NEWS</span><h2>Thông báo toàn CLB</h2><p>Thành viên xem và thảo luận; Media và Leader có thể đăng/xóa.</p></div><span className="club-count">{announcements.length} bài đăng</span></div>
          {canPostAnnouncements && <form className="club-form panel" onSubmit={submitAnnouncement}>
            <div className="club-form-heading"><Crown size={19}/><strong>Đăng thông báo</strong></div>
            <label>Tiêu đề<input value={noticeTitle} onChange={event => setNoticeTitle(event.target.value)} required maxLength={160} placeholder="Tiêu đề thông báo..."/></label>
            <label>Nội dung<textarea value={noticeBody} onChange={event => setNoticeBody(event.target.value)} rows={5} placeholder="Nhập nội dung..."/></label>
            <div className="announcement-audience-picker">
              <strong>Phạm vi hiển thị</strong>
              <div>
                <button type="button" className={noticeAudience === "public" ? "primary" : "secondary"} onClick={() => setNoticeAudience("public")} disabled={busy}>Đăng cho mọi người xem</button>
                <button type="button" className={noticeAudience === "members" ? "primary" : "secondary"} onClick={() => setNoticeAudience("members")} disabled={busy}>Đăng cho thành viên CLB xem</button>
              </div>
              <small>{noticeAudience === "public" ? "Bài đăng sẽ hiển thị cả với khách chưa tạo tài khoản hoặc chưa được cấp thẻ chức năng." : "Bài đăng chỉ hiển thị với thành viên CLB đã được duyệt."}</small>
            </div>
            <label className="club-file-label"><Paperclip size={16}/> Đính kèm hình ảnh / tệp<input type="file" multiple onChange={event => setNoticeFiles(Array.from(event.target.files ?? []))}/><small>{noticeFiles.length ? noticeFiles.map(file => file.name).join(", ") : "Ảnh, PDF, Word, Excel, PowerPoint, ZIP, âm thanh hoặc video · tối đa 50 MB/tệp"}</small></label>
            <button className="primary" type="submit" disabled={busy || !noticeTitle.trim() || (!noticeBody.trim() && noticeFiles.length===0)}>{busy ? <LoaderCircle className="auth-spin" size={17}/> : <Send size={17}/>} Đăng thông báo</button>
          </form>}
          <div className="club-feed">
            {announcements.length===0 ? <div className="club-empty panel"><Bell size={28}/><h3>Chưa có thông báo</h3><p>{canPostAnnouncements ? "Bạn có thể tạo thông báo đầu tiên ở khung phía trên." : "Thông báo của CLB sẽ xuất hiện tại đây."}</p></div> :
              announcements.map(item => <article className="club-post panel" key={item.id}>
                <div className="club-post-meta"><span>{item.author_id === userId ? displayName : (item.author_id ? memberNames[item.author_id] : null) || "The Scrambled · CLB Rubik NTH"}</span><time>{formatDate(item.created_at)}</time></div>
                <span className={"announcement-audience-badge " + (item.audience === "public" ? "public" : "members")}>{item.audience === "public" ? "Công khai · Mọi người" : "Thành viên CLB"}</span>
                <h3>{item.title}</h3>{item.body && <p>{item.body}</p>}<AttachmentList items={item.attachments}/>
                {canPostAnnouncements && <button className="club-delete" onClick={() => void deleteAnnouncement(item)} disabled={busy}><Trash2 size={15}/> Xóa thông báo</button>}
                {isApproved ? <div className="club-comments"><strong>Thảo luận ({comments.filter(comment=>comment.announcement_id===item.id).length})</strong>
                  {comments.filter(comment=>comment.announcement_id===item.id && !comment.parent_comment_id).map(comment=><div className="club-comment-thread" key={comment.id}>
                    <div className="club-comment"><div className="club-post-meta"><span>{comment.author_id===userId ? "Bạn" : (comment.author_id ? memberNames[comment.author_id] : null) || "Thành viên"}</span><time>{formatDate(comment.created_at)}{comment.edited_at && <small className="comment-edited"> · Đã chỉnh sửa gần nhất {formatDate(comment.edited_at)}</small>}</time></div>
                      {editingCommentId===comment.id ? <div className="club-comment-edit"><textarea rows={2} value={editingCommentBody} onChange={event=>setEditingCommentBody(event.target.value)}/><button className="secondary" onClick={()=>void saveCommentEdit(comment)} disabled={busy||!editingCommentBody.trim()}>Lưu</button><button className="secondary" onClick={()=>setEditingCommentId(null)}>Hủy</button></div> : <>{comment.body && <p>{comment.body}</p>}<AttachmentList items={comment.attachments}/></>}
                      {comment.author_id===userId && editingCommentId!==comment.id && <div className="club-message-actions"><button className="club-pin-action" onClick={()=>{setEditingCommentId(comment.id);setEditingCommentBody(comment.body);}}>Chỉnh sửa</button><button className="club-recall" onClick={()=>void deleteComment(comment)} disabled={busy}><Trash2 size={13}/> Xóa</button></div>}
                    </div>
                    {comments.filter(reply=>reply.parent_comment_id===comment.id).map(reply=><div className="club-comment club-comment-reply" key={reply.id}><div className="club-post-meta"><span>{reply.author_id===userId?"Bạn":memberNames[reply.author_id]||"Thành viên"} · <b>Trả lời</b></span><time>{formatDate(reply.created_at)}{reply.edited_at && <small className="comment-edited"> · Đã chỉnh sửa gần nhất {formatDate(reply.edited_at)}</small>}</time></div><p>{reply.body}</p>{reply.author_id===userId&&<div className="club-message-actions"><button className="club-pin-action" onClick={()=>{setEditingCommentId(reply.id);setEditingCommentBody(reply.body);}}>Chỉnh sửa</button><button className="club-recall" onClick={()=>void deleteComment(reply)} disabled={busy}><Trash2 size={13}/> Xóa</button></div>}{editingCommentId===reply.id&&<div className="club-comment-edit"><textarea rows={2} value={editingCommentBody} onChange={event=>setEditingCommentBody(event.target.value)}/><button className="secondary" onClick={()=>void saveCommentEdit(reply)} disabled={busy||!editingCommentBody.trim()}>Lưu</button><button className="secondary" onClick={()=>setEditingCommentId(null)}>Hủy</button></div>}</div>)}
                    {comment.author_id!==userId && <form className="club-comment-form club-reply-form" onSubmit={event=>void replyToComment(event,item.id,comment)}><textarea rows={2} value={replyDrafts[comment.id]??""} onChange={event=>setReplyDrafts(current=>({...current,[comment.id]:event.target.value}))} placeholder="Trả lời câu hỏi này..."/><button className="secondary" type="submit" disabled={busy||!(replyDrafts[comment.id]??"").trim()}><MessageCircle size={15}/> Trả lời</button></form>}
                  </div>)}
                  <form className="club-comment-form" onSubmit={event=>void submitComment(event,item.id)}>
                    <textarea rows={2} value={commentDrafts[item.id]??""} onChange={event=>setCommentDrafts(current=>({...current,[item.id]:event.target.value}))} placeholder="Đặt câu hỏi hoặc gửi ý kiến..."/>
                    <label className="club-file-label compact"><Paperclip size={15}/> Đính kèm<input type="file" multiple onChange={event=>setCommentFiles(current=>({...current,[item.id]:Array.from(event.target.files??[])}))}/></label>
                    <button className="secondary" type="submit" disabled={busy || (!(commentDrafts[item.id]??"").trim() && !(commentFiles[item.id]?.length))}><Send size={15}/> Gửi</button>
                  </form>
                </div> : <p className="announcement-comment-note">{userId ? "Bình luận sẽ mở khi tài khoản được Leader phê duyệt." : "Đăng nhập và được duyệt thành viên CLB để tham gia thảo luận."} {!userId && <Link href="/login">Đăng nhập</Link>}</p>}
              </article>)}
          </div>
        </section>}

        {tab === "formulas" && <section className="club-section">
          <div className="club-section-heading"><div><span className="leadership-kicker">SOLVING LIBRARY</span><h2>Kho công thức Rubik</h2><p>Chọn phương pháp và bước giải để xem công thức.</p></div><span className="club-count">{formulas.length} công thức</span></div>
          <div className="club-filter panel"><label>Phương pháp và bước giải<select value={selectedStepId} onChange={event=>setSelectedStepId(event.target.value)}>{methods.map(method=><optgroup label={method.name} key={method.id}>{steps.filter(step=>step.method_id===method.id).map(step=><option key={step.id} value={step.id}>{step.name}</option>)}</optgroup>)}</select></label><div className="club-current-step">{selectedMethod?.name??"Phương pháp"} · {selectedStep?.name??"Chọn bước giải"}</div></div>
          {canManageFormulas && <form className="club-form panel" onSubmit={submitFormula}>
            <div className="club-form-heading"><Crown size={19}/><strong>Thêm công thức</strong></div>
            <label>Tên trường hợp<input value={formulaTitle} onChange={event=>setFormulaTitle(event.target.value)} required maxLength={160} placeholder="Sune, Anti-Sune, T-perm..."/></label>
            <label>Chuỗi công thức<input value={formulaAlgorithm} onChange={event=>setFormulaAlgorithm(event.target.value)} required placeholder="R U R' U R U2 R'"/></label>
            <label>Kinh nghiệm và lưu ý<textarea value={formulaNotes} onChange={event=>setFormulaNotes(event.target.value)} rows={3} placeholder="Mẹo nhận diện, fingertrick, ghi chú..."/></label>
            <label className="club-file-label"><Paperclip size={16}/> Hình ảnh / video / tệp minh họa<input type="file" multiple onChange={event=>setFormulaFiles(Array.from(event.target.files??[]))}/><small>{formulaFiles.length ? formulaFiles.map(file=>file.name).join(", ") : "Có thể đính kèm ảnh, video MP4, tài liệu..."}</small></label>
            <button className="primary" type="submit" disabled={busy || !selectedStepId || !formulaTitle.trim() || !formulaAlgorithm.trim()}>{busy?<LoaderCircle className="auth-spin" size={17}/>:<Plus size={17}/>} Lưu công thức</button>
          </form>}
          <div className="club-feed">{formulas.length===0 ? <div className="club-empty panel"><BookOpen size={28}/><h3>Chưa có công thức ở bước này</h3><p>{canManageFormulas ? "Bạn có thể thêm công thức ở khung phía trên." : "Các công thức của ban hướng dẫn giải sẽ xuất hiện tại đây."}</p></div> :
            formulas.map(item=><article className="club-post panel" key={item.id}><div className="club-post-meta"><span>{item.author_id===userId ? "Bạn" : memberNames[item.author_id]||"Thành viên CLB"}</span><time>{formatDate(item.created_at)}</time></div><h3>{item.case_name}</h3><code className="club-algorithm">{item.algorithm}</code>{item.notes && <p>{item.notes}</p>}<AttachmentList items={item.attachments}/>{(isLeader || canManageAllFormulas || item.author_id===userId) && <button className="club-delete" onClick={()=>void deleteFormula(item)} disabled={busy}><Trash2 size={15}/> Xóa công thức</button>}</article>)}
          </div>
        </section>}

        {tab === "chat" && <section className="club-section">
          <div className="club-section-heading"><div><span className="leadership-kicker">GEN CHAT ROOMS</span><h2>Nhóm chat theo Gen</h2><p>Mỗi thành viên chỉ truy cập Gen và ban được phân công. Leader xem được toàn bộ.</p></div></div>
          {gens.length===0 ? <div className="club-empty panel"><MessageCircle size={28}/><h3>Bạn chưa được phân công Gen</h3><p>Leader cần gán ít nhất một Gen cho tài khoản của bạn trong tab Tài khoản.</p><Link className="secondary" href="/account">Mở Tài khoản</Link></div> :
          <div className="club-chat-layout">
            <aside className="club-chat-sidebar panel">
              <label>Chọn Gen<select value={selectedGenId} onChange={event=>setSelectedGenId(event.target.value)}>{gens.map(gen=><option key={gen.id} value={gen.id}>{gen.name} · Gen {gen.generation_number}</option>)}</select></label>
              <label>Phòng chat<select value={department} onChange={event=>setDepartment(event.target.value as "player"|"media")}><option value="player">Player · Ban chuyên môn</option><option value="media">Media · Ban truyền thông</option></select></label>
              <div className="club-room-note"><ShieldCheck size={17}/> {isLeader ? "Leader truy cập được mọi Gen và mọi ban." : "Bạn chỉ thấy tin nhắn thuộc Gen được gán và ban mà bạn có thẻ chức vụ."}</div>
            </aside>
            <div className="club-chat-main panel">
              <div className="club-chat-title"><div><strong>{selectedGen?.name??"Gen"} · {department==="player"?"Player":"Media"}</strong><small>{messages.length} tin nhắn · {pinnedMessageIds.length} tin ghim</small></div><button className="secondary club-icon-button" onClick={()=>{void loadMessages();if(chatView==="media")void loadRoomMedia();}} title="Tải lại"><RefreshCw size={16}/></button></div>
              <div className="club-chat-view-tabs">
                <button className={chatView==="messages"?"active":""} onClick={()=>setChatView("messages")}><MessageCircle size={15}/> Tin nhắn</button>
                <button className={chatView==="media"?"active":""} onClick={()=>setChatView("media")}><Images size={15}/> Ảnh &amp; tệp đã gửi</button>
                <button className={chatView==="pinned"?"active":""} onClick={()=>setChatView("pinned")}><Pin size={15}/> Tin đã ghim ({pinnedMessageIds.length})</button>
              </div>
              {chatView==="messages"&&<>
                <div className="club-chat-messages">
                  {messages.length===0 ? <div className="club-chat-empty">Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện.</div> : messages.map(message=><article className={(message.author_id===userId?"club-message own":"club-message")+(message.is_pinned?" pinned":"")} key={message.id}>
                    <div className="club-message-meta"><strong>{message.author_id===userId ? displayName : memberNames[message.author_id]||"Thành viên"}</strong><time>{formatDate(message.created_at)}</time>{message.is_pinned&&<span className="club-pinned-label"><Pin size={12}/> Đã ghim</span>}</div>
                    {message.recalled_at ? <p className="club-recalled">Tin nhắn đã thu hồi</p> : <>{message.body && <p>{message.body}</p>}<AttachmentList items={message.attachments}/><div className="club-message-actions"><button className="club-pin-action" onClick={()=>void toggleMessagePin(message)} disabled={busy}>{message.is_pinned?<PinOff size={13}/>:<Pin size={13}/>} {message.is_pinned?"Bỏ ghim":"Ghim tin nhắn"}</button>{(isLeader || (message.author_id===userId && Date.now()-new Date(message.created_at).getTime()<=86400000)) && <button className="club-recall" onClick={()=>void recallMessage(message)} disabled={busy}><RotateCcw size={13}/> Thu hồi</button>}</div></>}
                  </article>)}
                </div>
                <form className="club-chat-compose" onSubmit={sendMessage}>
                  <div className="club-chat-input-wrap">
                    <textarea value={chatBody} onChange={event=>{const value=event.target.value;setChatBody(value);const match=value.match(/@([^\s@]*)$/);setMentionQuery(match?match[1]:null);}} rows={2} placeholder="Nhập tin nhắn..."/>
                    {mentionQuery!==null && <div className="club-mention-menu">{Object.entries(memberNames).filter(([,name])=>name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0,7).map(([id,name])=><button type="button" key={id} onClick={()=>{setChatBody(value=>value.replace(/@([^\s@]*)$/, "@"+name+" "));setMentionQuery(null);}}><span className="club-mention-avatar">{name.slice(0,1).toUpperCase()}</span>{name}</button>)}</div>}
                  </div>
                  <label className="club-file-label compact"><Paperclip size={15}/> Đính kèm<input type="file" multiple onChange={event=>setChatFiles(Array.from(event.target.files??[]))}/><small>{chatFiles.map(file=>file.name).join(", ")}</small></label>
                  <button className="primary" type="submit" disabled={busy || (!chatBody.trim() && chatFiles.length===0)}><Send size={17}/> Gửi</button>
                </form>
              </>}
              {chatView==="media"&&<div className="club-room-media">
                <div className="club-room-media-heading"><strong>Kho ảnh, video và tệp của {selectedGen?.name??"phòng Gen"}</strong><span>{roomMedia.reduce((sum,row)=>sum+row.attachments.length,0)} tệp</span></div>
                {roomMedia.length===0?<div className="club-chat-empty">Phòng này chưa có ảnh, video hoặc tệp được gửi.</div>:roomMedia.map(row=><article className="club-room-media-group" key={row.id}>
                  <div className="club-room-media-meta"><strong>{row.author_id===userId?displayName:memberNames[row.author_id]||"Thành viên"}</strong><time>{formatDate(row.created_at)}</time></div>
                  <AttachmentList items={row.attachments}/>
                  <button className="club-view-message" onClick={()=>setChatView("messages")}>Trở lại tin nhắn</button>
                </article>)}
              </div>}
              {chatView==="pinned"&&<div className="club-chat-messages club-pinned-messages">
                {messages.filter(message=>pinnedMessageIds.includes(message.id)).length===0?<div className="club-chat-empty">Phòng chat chưa có tin nhắn được ghim.</div>:messages.filter(message=>pinnedMessageIds.includes(message.id)).map(message=><article className="club-message pinned" key={message.id}>
                  <div className="club-message-meta"><strong>{message.author_id===userId?displayName:memberNames[message.author_id]||"Thành viên"}</strong><time>{formatDate(message.created_at)}</time><span className="club-pinned-label"><Pin size={12}/> Đã ghim</span></div>
                  {message.recalled_at?<p className="club-recalled">Tin nhắn đã thu hồi</p>:<>{message.body&&<p>{message.body}</p>}<AttachmentList items={message.attachments}/><button className="club-pin-action" onClick={()=>void toggleMessagePin(message)} disabled={busy}><PinOff size={13}/> Bỏ ghim</button></>}
                </article>)}
              </div>}
            </div>
          </div>}
        </section>}
        <p className="club-footer-account">Đang đăng nhập bằng username · {isLeader ? "Leader" : "Thành viên"}</p>
      </div>
    </main>
  );
}

