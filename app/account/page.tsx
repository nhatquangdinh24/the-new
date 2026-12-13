"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Camera, CheckCircle2, CircleAlert, Crown, LoaderCircle,
  LogOut, Plus, Save, ShieldCheck, Trash2, UserRound, X, KeyRound, Users, Layers3, Bell, CheckCheck,
} from "lucide-react";
import { createClient } from "../../lib/supabase";

type Role = { id: string; label: string; department: "player" | "media" | null; is_head: boolean };
type Gen = { id: string; name: string; generation_number: number; is_archived: boolean };
type Member = {
  id: string; username: string; display_name: string; status: "pending" | "approved" | "suspended";
  avatar_url: string | null; created_at: string; roleIds: string[]; genIds: string[];
};
type Handover = {
  id: string; from_profile_id: string; to_profile_id: string;
  status: "pending" | "completed" | "rejected" | "cancelled"; message: string | null;
  requested_at: string; responded_at: string | null; completed_at: string | null;
};
type Notice = { id:string; kind:string; title:string; body:string; created_at:string; read_at:string|null; target_type:string|null; target_id:string|null };
type AuthSession = {
  session_id: string; created_at: string; refreshed_at: string | null;
  user_agent: string | null; ip_address: string | null; is_current: boolean;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
export default function AccountPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [status, setStatus] = useState("");
  const [myRoleIds, setMyRoleIds] = useState<string[]>([]);
  const [myGens, setMyGens] = useState<Gen[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [allGens, setAllGens] = useState<Gen[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [handoverRequests, setHandoverRequests] = useState<Handover[]>([]);
  const [candidates, setCandidates] = useState<{ candidate_id: string; username: string; display_name: string }[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [roleToAdd, setRoleToAdd] = useState("");
  const [genToAdd, setGenToAdd] = useState("");
  const [newGenNumber, setNewGenNumber] = useState("1");
  const [editingGenId, setEditingGenId] = useState("");
  const [editGenNumber, setEditGenNumber] = useState("");
  const [successorId, setSuccessorId] = useState("");
  const [handoverMessage, setHandoverMessage] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authSessions, setAuthSessions] = useState<AuthSession[]>([]);
  const [activityRows, setActivityRows] = useState<Notice[]>([]);
  const [activityBusy, setActivityBusy] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isLeader = myRoleIds.includes("leader");
  const selectedMember = members.find(member => member.id === selectedMemberId);
  const outgoing = handoverRequests.find(row => row.status === "pending" && row.from_profile_id === userId);
  const incoming = handoverRequests.filter(row => row.status === "pending" && row.to_profile_id === userId);
  const handoverHistory = handoverRequests.filter(row => row.status !== "pending");

  async function recordActivity(action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
    const { error: logError } = await supabase.from("activity_logs").insert({
      actor_id: userId,
      action,
      target_type: targetType,
      target_id: targetId,
      details: { ...details, actor_username: username },
    });
    if (logError) setError("Không ghi được nhật ký thao tác: " + logError.message);
  }

  const resolveAvatar = useCallback(async (path: string | null) => {
    if (!path) return "";
    if (path.startsWith("http")) return path;
    const { data } = await supabase.storage.from("club-media").createSignedUrl(path, 43200);
    return data?.signedUrl ?? "";
  }, [supabase]);

  const loadAccount = useCallback(async (id: string, userEmail: string) => {
    setLoading(true);
    setError("");
    setUserId(id);
    setEmail(userEmail);
    const [profileResult, rolesResult, genLinksResult, roleCatalogResult, gensResult, sessionsResult] = await Promise.all([
      supabase.from("profiles").select("id,username,display_name,avatar_url,status,created_at").eq("id", id).maybeSingle(),
      supabase.from("profile_roles").select("role_id").eq("profile_id", id),
      supabase.from("profile_gens").select("gen_id").eq("profile_id", id),
      supabase.from("roles").select("id,label,department,is_head").order("label"),
      supabase.from("gens").select("id,name,generation_number,is_archived").order("generation_number"),
      supabase.rpc("get_my_auth_sessions"),
    ]);
    if (sessionsResult.error) setError("Không tải được danh sách phiên đăng nhập: " + sessionsResult.error.message);
    else setAuthSessions((sessionsResult.data ?? []) as AuthSession[]);
    const { data: notices, error: noticesError } = await supabase.from("member_notifications").select("id,kind,title,body,created_at,read_at,target_type,target_id").is("deleted_at",null).order("created_at",{ascending:false}).limit(150);
    if (noticesError) setError("Không tải được hoạt động: " + noticesError.message);
    else setActivityRows((notices ?? []) as Notice[]);

    if (profileResult.error) setError(profileResult.error.message);
    if (rolesResult.error) setError(rolesResult.error.message);
    if (genLinksResult.error) setError(genLinksResult.error.message);
    const profile = profileResult.data;
    setUsername(profile?.username ?? "");
    setDisplayName(profile?.display_name?.trim() || profile?.username || "");
    setAvatarPath(profile?.avatar_url ?? null);
    setAvatarUrl(await resolveAvatar(profile?.avatar_url ?? null));
    setStatus(String(profile?.status ?? ""));
    const ownRoles = (rolesResult.data ?? []).map(row => row.role_id);
    setMyRoleIds(ownRoles);
    setRoles((roleCatalogResult.data ?? []) as Role[]);
    const genRows = (gensResult.data ?? []) as Gen[];
    setAllGens(genRows);
    const ownGenIds = (genLinksResult.data ?? []).map(row => row.gen_id);
    setMyGens(genRows.filter(gen => ownGenIds.includes(gen.id)));

    if (ownRoles.includes("leader")) {
      const [profilesResult, allRoleLinksResult, allGenLinksResult, requestsResult, candidateResult] = await Promise.all([
        supabase.from("profiles").select("id,username,display_name,avatar_url,status,created_at").order("created_at", { ascending: false }),
        supabase.from("profile_roles").select("profile_id,role_id"),
        supabase.from("profile_gens").select("profile_id,gen_id"),
        supabase.from("leader_handover_requests").select("id,from_profile_id,to_profile_id,status,message,requested_at,responded_at,completed_at").order("requested_at", { ascending: false }).limit(60),
        supabase.rpc("get_leader_successor_candidates"),
      ]);
      if (profilesResult.error) setError(profilesResult.error.message);
      if (allRoleLinksResult.error) setError(allRoleLinksResult.error.message);
      if (allGenLinksResult.error) setError(allGenLinksResult.error.message);
      if (requestsResult.error) setError(requestsResult.error.message);
      if (candidateResult.error) setError(candidateResult.error.message);
      const roleLinks = allRoleLinksResult.data ?? [];
      const genLinks = allGenLinksResult.data ?? [];
      const memberRows = (profilesResult.data ?? []).map(row => ({
        ...row,
        status: String(row.status) as Member["status"],
        roleIds: roleLinks.filter(link => link.profile_id === row.id).map(link => link.role_id),
        genIds: genLinks.filter(link => link.profile_id === row.id).map(link => link.gen_id),
      })) as Member[];
      setMembers(memberRows);
      setHandoverRequests((requestsResult.data ?? []) as Handover[]);
      setCandidates((candidateResult.data ?? []) as { candidate_id: string; username: string; display_name: string }[]);
      const names: Record<string, string> = {};
      for (const row of memberRows) names[row.id] = row.display_name || row.username;
      setProfileNames(names);
      setSuccessorId(current => current || (candidateResult.data?.[0]?.candidate_id ?? ""));
    } else {
      setMembers([]);
      setCandidates([]);
      const { data: participantRequests, error: participantRequestError } = await supabase
        .from("leader_handover_requests")
        .select("id,from_profile_id,to_profile_id,status,message,requested_at,responded_at,completed_at")
        .or(`from_profile_id.eq.${id},to_profile_id.eq.${id}`)
        .order("requested_at", { ascending: false })
        .limit(30);
      if (participantRequestError) setError(participantRequestError.message);
      const ownRequests = (participantRequests ?? []) as Handover[];
      setHandoverRequests(ownRequests);
      const counterpartIds = Array.from(new Set(ownRequests.map(row =>
        row.from_profile_id === id ? row.to_profile_id : row.from_profile_id
      )));
      if (counterpartIds.length) {
        const { data: counterpartProfiles } = await supabase
          .from("profiles")
          .select("id,username,display_name")
          .in("id", counterpartIds);
        const names: Record<string, string> = {};
        for (const profile of counterpartProfiles ?? []) names[profile.id] = profile.display_name || profile.username;
        setProfileNames(names);
      } else {
        setProfileNames({});
      }
    }
    setLoading(false);
  }, [resolveAvatar, supabase]);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreviewUrl(""); return; }
    const previewUrl = URL.createObjectURL(avatarFile);
    setAvatarPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [avatarFile]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.user) void loadAccount(data.session.user.id, data.session.user.email ?? "");
      else { setUserId(""); setLoading(false); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => {
        if (!active) return;
        if (session?.user) void loadAccount(session.user.id, session.user.email ?? "");
        else { setUserId(""); setLoading(false); }
      });
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [loadAccount, supabase]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
      setError("Username dài 3–24 ký tự, chỉ gồm chữ thường, số và dấu gạch dưới.");
      setBusy(false); return;
    }

    let nextAvatarPath = removeAvatar ? null : avatarPath;
    let uploadedAvatarPath: string | null = null;
    if (avatarFile) {
      if (!avatarFile.type.startsWith("image/")) {
        setError("Ảnh đại diện phải là tệp hình ảnh hợp lệ.");
        setBusy(false); return;
      }
      if (avatarFile.size > 50 * 1024 * 1024) {
        setError("Ảnh đại diện không được vượt quá 50 MB.");
        setBusy(false); return;
      }
      const extension = avatarFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = "avatars/" + userId + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("club-media").upload(path, avatarFile, {
        contentType: avatarFile.type || "application/octet-stream", cacheControl: "3600", upsert: false,
      });
      if (uploadError) {
        setError("Không thể tải ảnh đại diện lên kho lưu trữ: " + uploadError.message);
        setBusy(false); return;
      }
      uploadedAvatarPath = path;
      nextAvatarPath = path;
    }

    // updated_at is intentionally omitted: the authenticated role has only
    // column-level permission for the editable profile fields.
    const { data: updatedProfile, error: updateError } = await supabase.from("profiles").update({
      username: normalizedUsername,
      display_name: displayName.trim() || normalizedUsername,
      avatar_url: nextAvatarPath,
    }).eq("id", userId).select("id").maybeSingle();

    if (updateError || !updatedProfile) {
      if (uploadedAvatarPath) await supabase.storage.from("club-media").remove([uploadedAvatarPath]);
      const message = updateError?.message || "Không tìm thấy hồ sơ để cập nhật.";
      setError(message.includes("profiles_username_lower_unique") || updateError?.code === "23505"
        ? "Username này đã được người khác sử dụng."
        : "Không thể lưu hồ sơ: " + message);
    } else {
      if (avatarPath && avatarPath !== nextAvatarPath && avatarPath.startsWith("avatars/" + userId + "/")) {
        await supabase.storage.from("club-media").remove([avatarPath]);
      }
      setAvatarPath(nextAvatarPath);
      setAvatarUrl(await resolveAvatar(nextAvatarPath));
      setAvatarFile(null);
      setRemoveAvatar(false);
      window.dispatchEvent(new Event("profile-updated"));
      await supabase.from("activity_logs").insert({ actor_id: userId, action: "profile_updated", target_type: "profile", target_id: userId, details: { username: normalizedUsername } });
      setNotice("Thông tin tài khoản và ảnh đại diện đã được cập nhật.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setError(newPassword.length < 8 ? "Mật khẩu mới cần có ít nhất 8 ký tự." : "Hai mật khẩu mới chưa trùng khớp.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) setError(updateError.message);
    else { setNewPassword(""); setConfirmPassword(""); await recordActivity("password_changed", "profile", userId); setNotice("Đã đổi mật khẩu thành công."); }
    setBusy(false);
  }

  async function signOutOneSession(session: AuthSession) {
    if (busy || session.is_current) return;
    if (!window.confirm("Đăng xuất phiên trên thiết bị này? Thiết bị hiện tại của đệ sẽ không bị ảnh hưởng.")) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: revokeError } = await supabase.rpc("revoke_my_auth_session", { p_session_id: session.session_id });
    if (revokeError) setError("Không thể đăng xuất thiết bị này: " + revokeError.message);
    else if (!data) setError("Phiên này không còn tồn tại hoặc không thuộc tài khoản của đệ.");
    else {
      setAuthSessions(current => current.filter(item => item.session_id !== session.session_id));
      setNotice("Đã thu hồi phiên đăng nhập của thiết bị được chọn.");
    }
    setBusy(false);
  }

  async function signOutOtherSessions() {
    if (busy || !window.confirm("Đăng xuất tất cả thiết bị và trình duyệt khác? Thiết bị hiện tại vẫn được giữ đăng nhập.")) return;
    setBusy(true); setError(""); setNotice("");
    const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
    if (signOutError) setError("Không thể đăng xuất các thiết bị khác: " + signOutError.message);
    else {
      const { data, error: sessionsError } = await supabase.rpc("get_my_auth_sessions");
      if (sessionsError) setError("Đã gửi yêu cầu đăng xuất, nhưng chưa tải lại được danh sách: " + sessionsError.message);
      else setAuthSessions((data ?? []) as AuthSession[]);
      setNotice("Đã yêu cầu đăng xuất tất cả phiên khác. Các thiết bị đó sẽ mất khả năng làm mới phiên đăng nhập.");
    }
    setBusy(false);
  }

  async function addRole(member: Member) {
    if (!roleToAdd || roleToAdd === "unclassified") return;
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("profile_roles").upsert({ profile_id: member.id, role_id: roleToAdd, assigned_by: userId }, { onConflict: "profile_id,role_id" });
    if (insertError) setError(insertError.message);
    else {
      await supabase.from("profile_roles").delete().eq("profile_id", member.id).eq("role_id", "unclassified");
      const role = roles.find(item => item.id === roleToAdd);
      await recordActivity("member_role_assigned", "profile", member.id, { member_username: member.username, role_id: roleToAdd, role_label: role?.label ?? roleToAdd });
      setNotice("Đã cấp thẻ chức vụ.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function removeRole(member: Member, roleId: string) {
    if (roleId === "leader" || member.id === userId) return;
    setBusy(true);
    const { error: deleteError } = await supabase.from("profile_roles").delete().eq("profile_id", member.id).eq("role_id", roleId);
    if (deleteError) setError(deleteError.message);
    else {
      const remaining = member.roleIds.filter(id => id !== roleId && id !== "unclassified");
      if (remaining.length === 0) {
        await supabase.from("profile_roles").upsert({ profile_id: member.id, role_id: "unclassified", assigned_by: userId }, { onConflict: "profile_id,role_id" });
        await supabase.from("profiles").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", member.id);
      }
      const role = roles.find(item => item.id === roleId);
      await recordActivity("member_role_removed", "profile", member.id, { member_username: member.username, role_id: roleId, role_label: role?.label ?? roleId });
      setNotice("Đã thu hồi thẻ chức vụ.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function approveMember(member: Member) {
    if (!isLeader || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data: approved, error: approveError } = await supabase.rpc("approve_member", {
        p_member_id: member.id,
      });
      if (approveError) {
        setError("Phê duyệt thất bại: " + approveError.message);
        return;
      }
      if (approved !== true) {
        setError("Không tìm thấy tài khoản cần phê duyệt hoặc tài khoản đã thay đổi.");
        return;
      }
      await recordActivity("member_approved", "profile", member.id, { member_username: member.username });
      setNotice("Đã phê duyệt @" + member.username + ". Thành viên có thể truy cập các chức năng dành cho tài khoản đã duyệt.");
      await loadAccount(userId, email);
    } catch (failure) {
      setError("Không thể hoàn tất phê duyệt: " + (failure instanceof Error ? failure.message : String(failure)));
    } finally {
      setBusy(false);
    }
  }

  async function suspendMember(member: Member) {
    if (member.id === userId) return;
    setBusy(true);
    const nextStatus = member.status === "suspended" ? "pending" : "suspended";
    const { error: updateError } = await supabase.from("profiles").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", member.id);
    if (updateError) setError(updateError.message);
    else {
      await recordActivity(nextStatus === "suspended" ? "member_suspended" : "member_reactivated", "profile", member.id, { member_username: member.username });
      setNotice(nextStatus === "suspended" ? "Đã tạm khóa tài khoản." : "Đã mở khóa; hồ sơ trở lại trạng thái chờ duyệt.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function deleteMember(member: Member) {
    if (member.id === userId || member.roleIds.includes("leader")) return;
    if (!window.confirm("Xóa vĩnh viễn tài khoản @" + member.username + "? Hồ sơ đăng nhập sẽ bị xóa; email được giải phóng để người này có thể đăng ký lại sau này. Bài đăng, công thức và tin nhắn cũ vẫn được giữ lại nhưng không còn gắn với tài khoản. Thao tác không thể hoàn tác.")) return;
    setBusy(true); setError("");
    const { data, error: deleteError } = await supabase.functions.invoke("leader-admin", { body: { action: "delete-user", userId: member.id } });
    if (deleteError || !data?.success) setError(data?.error || deleteError?.message || "Không thể xóa tài khoản.");
    else { setNotice("Đã xóa tài khoản @" + member.username + "."); await loadAccount(userId, email); }
    setBusy(false);
  }

  async function addGen(member: Member) {
    if (!genToAdd) return;
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("profile_gens").upsert({ profile_id: member.id, gen_id: genToAdd }, { onConflict: "profile_id,gen_id" });
    if (insertError) setError(insertError.message);
    else {
      const gen = allGens.find(item => item.id === genToAdd);
      await recordActivity("member_gen_assigned", "profile", member.id, { member_username: member.username, gen_id: genToAdd, gen_name: gen?.name ?? "Gen" });
      setNotice("Đã phân Gen cho thành viên."); await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function removeGen(member: Member, genId: string) {
    setBusy(true);
    const { error: deleteError } = await supabase.from("profile_gens").delete().eq("profile_id", member.id).eq("gen_id", genId);
    if (deleteError) setError(deleteError.message);
    else {
      const gen = allGens.find(item => item.id === genId);
      await recordActivity("member_gen_removed", "profile", member.id, { member_username: member.username, gen_id: genId, gen_name: gen?.name ?? "Gen" });
      setNotice("Đã thu hồi phân công Gen."); await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function createGen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const generationNumber = Number(newGenNumber);
    if (!isLeader || !Number.isInteger(generationNumber) || generationNumber < 1 || generationNumber > 999) return;
    setBusy(true); setError(""); setNotice("");
    const genName = "Gen " + generationNumber;
    const { data: createdGen, error: createError } = await supabase.from("gens")
      .insert({ name: genName, generation_number: generationNumber, is_archived: false }).select("id").single();
    if (createError) setError(createError.message.includes("gens_generation_number_key") ? "Số Gen này đã tồn tại." : createError.message);
    else {
      await recordActivity("gen_created", "gen", createdGen.id, { gen_name: genName, generation_number: generationNumber });
      setNewGenNumber(""); setNotice("Đã tạo " + genName + ". Bạn có thể phân Gen cho thành viên.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  function beginEditGen(gen: Gen) {
    setEditingGenId(gen.id);
    setEditGenNumber(String(gen.generation_number));
    setError(""); setNotice("");
  }

  async function saveGenEdit(gen: Gen) {
    const generationNumber = Number(editGenNumber);
    if (!Number.isInteger(generationNumber) || generationNumber < 1 || generationNumber > 999) {
      setError("Số Gen phải là số nguyên từ 1 đến 999."); return;
    }
    setBusy(true); setError(""); setNotice("");
    const { data, error: updateError } = await supabase.rpc("update_gen", { p_gen_id: gen.id, p_generation_number: generationNumber });
    if (updateError) setError(updateError.message.includes("gens_generation_number_key") ? "Số Gen này đã được sử dụng." : updateError.message);
    else if (data !== true) setError("Không tìm thấy Gen cần chỉnh sửa.");
    else {
      await recordActivity("gen_renumbered", "gen", gen.id, { old_number: gen.generation_number, generation_number: generationNumber, gen_name: "Gen " + generationNumber });
      setEditingGenId(""); setNotice("Đã cập nhật thành Gen " + generationNumber + ". Các thành viên và lịch sử chat vẫn được giữ nguyên.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function archiveGen(gen: Gen) {
    if (!window.confirm("Ngưng hoạt động " + gen.name + "? Gen sẽ tạm ẩn khỏi danh sách và phòng chat của thành viên. Dữ liệu, phân công và tin nhắn vẫn được giữ lại; Leader có thể bật lại bất cứ lúc nào.")) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: archiveError } = await supabase.rpc("archive_gen", { p_gen_id: gen.id });
    if (archiveError) setError(archiveError.message);
    else if (data !== true) setError("Gen này đã được lưu trữ hoặc không còn tồn tại.");
    else {
      await recordActivity("gen_archived", "gen", gen.id, { gen_name: gen.name, generation_number: gen.generation_number });
      setNotice(gen.name + " đã ngưng hoạt động. Bạn có thể bật lại ở đây.");
      setEditingGenId(""); await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function restoreGen(gen: Gen) {
    setBusy(true); setError(""); setNotice("");
    const { data, error: restoreError } = await supabase.rpc("restore_gen", { p_gen_id: gen.id });
    if (restoreError) setError(restoreError.message);
    else if (data !== true) setError("Không thể khôi phục Gen này.");
    else {
      await recordActivity("gen_restored", "gen", gen.id, { gen_name: gen.name, generation_number: gen.generation_number });
      setNotice(gen.name + " đã được khôi phục.");
      await loadAccount(userId, email);
    }
    setBusy(false);
  }

  async function deleteGen(gen: Gen) {
    if (!isLeader) return;
    if (!window.confirm(
      "Xóa vĩnh viễn " + gen.name + "? Toàn bộ tin nhắn và tin ghim trong phòng Gen này, cùng phân công thành viên, sẽ bị xóa. Thao tác này không thể khôi phục."
    )) return;

    setBusy(true); setError(""); setNotice("");
    try {
      const storedPaths: string[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data: messageRows, error: messagesError } = await supabase
          .from("chat_messages")
          .select("attachments")
          .eq("gen_id", gen.id)
          .range(offset, offset + 499);
        if (messagesError) throw messagesError;
        for (const row of messageRows ?? []) {
          if (Array.isArray(row.attachments)) {
            for (const attachment of row.attachments as { path?: string }[]) {
              if (attachment.path && !attachment.path.startsWith("http")) storedPaths.push(attachment.path);
            }
          }
        }
        if ((messageRows ?? []).length < 500) break;
      }

      const { data: deleted, error: deleteError } = await supabase.rpc("delete_gen", { p_gen_id: gen.id });
      if (deleteError) throw deleteError;
      if (deleted !== true) throw new Error("Không tìm thấy Gen cần xóa.");

      const uniquePaths = Array.from(new Set(storedPaths));
      let cleanupWarning = "";
      if (uniquePaths.length) {
        const { error: storageError } = await supabase.storage.from("club-media").remove(uniquePaths);
        if (storageError) cleanupWarning = " Một số tệp chat cũ chưa dọn được khỏi kho lưu trữ.";
      }

      await recordActivity("gen_deleted", "gen", gen.id, {
        gen_name: gen.name,
        generation_number: gen.generation_number,
        chat_files_removed: uniquePaths.length,
      });
      setEditingGenId(current => current === gen.id ? "" : current);
      setNotice("Đã xóa hẳn " + gen.name + ". Tin nhắn, tin ghim và phân công thuộc Gen này đã được xóa." + cleanupWarning);
      await loadAccount(userId, email);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể xóa Gen.");
    } finally {
      setBusy(false);
    }
  }

  async function createHandover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!successorId) return;
    setBusy(true); setError(""); setNotice("");
    const { error: requestError } = await supabase.rpc("request_leader_handover", { p_successor_id: successorId, p_message: handoverMessage.trim() || null });
    if (requestError) setError(requestError.message);
    else { setHandoverMessage(""); setSuccessorId(""); setNotice("Đã gửi đề nghị nhượng quyền. Leader hiện tại vẫn giữ quyền cho tới khi người kế nhiệm chấp nhận."); await loadAccount(userId, email); }
    setBusy(false);
  }

  async function respondHandover(requestId: string, accept: boolean) {
    setBusy(true); setError("");
    const { error: respondError } = await supabase.rpc("respond_to_leader_handover", { p_request_id: requestId, p_accept: accept });
    if (respondError) setError(respondError.message);
    else { setNotice(accept ? "Đã hoàn tất nhượng quyền Leader." : "Đã từ chối đề nghị nhượng quyền."); await loadAccount(userId, email); }
    setBusy(false);
  }

  async function cancelHandover(requestId: string) {
    setBusy(true); setError("");
    const { error: cancelError } = await supabase.rpc("cancel_leader_handover", { p_request_id: requestId });
    if (cancelError) setError(cancelError.message);
    else { setNotice("Đã rút đề nghị nhượng quyền."); await loadAccount(userId, email); }
    setBusy(false);
  }

  const filteredMembers = members.filter(member => {
    const term = memberSearch.trim().toLowerCase();
    return !term || member.username.toLowerCase().includes(term) || member.display_name.toLowerCase().includes(term);
  });

  if (loading) return <main className="account-page"><section className="account-shell panel account-loading"><LoaderCircle className="auth-spin" /> Đang tải tài khoản...</section></main>;
  if (!userId) return <main className="account-page"><section className="account-shell panel account-empty"><ShieldCheck size={38}/><h1>Tài khoản</h1><p>Bạn cần đăng nhập để xem hồ sơ cá nhân.</p><Link className="primary auth-action" href="/login">Đăng nhập</Link></section></main>;

  return (
    <main className="account-page">
      <div className="account-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Trang chủ</Link>
        <header className="account-heading">
          <div><span className="leadership-kicker">THE SCRAMBLED · ACCOUNT</span><h1>Tài khoản</h1><p>Hồ sơ cá nhân, thẻ chức vụ và các thiết lập bảo mật.</p></div>
        </header>
        {error && <div className="auth-error"><CircleAlert size={18}/>{error}</div>}
        {notice && <div className="auth-success"><CheckCircle2 size={18}/>{notice}</div>}

        <section className="panel account-panel">
          <div className="account-profile-top">
            <div className="account-avatar">
              {avatarPreviewUrl || avatarUrl ? <img src={avatarPreviewUrl || avatarUrl} alt="Ảnh đại diện"/> : <UserRound size={36}/>}
              <label className="account-avatar-edit" title="Đổi ảnh đại diện"><Camera size={15}/><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { setAvatarFile(event.target.files?.[0] ?? null); setRemoveAvatar(false); }}/></label>
              {(avatarPath || avatarUrl || avatarPreviewUrl) && !removeAvatar && <button type="button" className="account-avatar-remove" title="Xóa ảnh đại diện" aria-label="Xóa ảnh đại diện" onClick={() => { setAvatarFile(null); setRemoveAvatar(true); setAvatarUrl(""); }}><Trash2 size={14}/></button>}
            </div>
            <div className="account-profile-copy">
              <h2>{displayName || username}</h2><p>@{username} · {status === "approved" ? "Đã được duyệt" : status === "suspended" ? "Đang bị tạm khóa" : "Chờ Leader phê duyệt"}</p>
              <div className="account-role-chips">
                {myRoleIds.map(roleId => <span className={roleId === "leader" ? "account-role-chip leader" : "account-role-chip"} key={roleId}>{roles.find(role => role.id === roleId)?.label ?? roleId}</span>)}
                {myGens.map(gen => <span className="account-role-chip gen" key={gen.id}>{gen.name} · Gen {gen.generation_number}{gen.is_archived?" · Đã lưu trữ":""}</span>)}
              </div>
            </div>
          </div>
          {status !== "approved" && <div className="auth-note"><ShieldCheck size={18}/> Tài khoản chưa được duyệt. Khu vực Thông báo và Nhóm chat sẽ mở sau khi Leader phê duyệt và phân thẻ chức vụ/Gen phù hợp.</div>}
          <form className="account-form" onSubmit={saveProfile}>
            <div className="account-form-grid">
              <label>Tên hiển thị<input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={80} required/></label>
              <label>Username đăng nhập<input value={username} onChange={event => setUsername(event.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required/><small>Chỉ dùng chữ không dấu, số và dấu gạch dưới.</small></label>
              <label>Email đăng ký<input value={email} disabled readOnly/><small>Email chỉ dùng xác minh và khôi phục mật khẩu.</small></label>
              <label>Ảnh đại diện<input value={avatarFile?.name ?? "Chưa chọn ảnh mới"} disabled readOnly/><small>{removeAvatar ? "Ảnh đại diện sẽ được xóa khi bạn nhấn Lưu thông tin cá nhân." : avatarFile ? "Ảnh đã được chọn và xem trước. Nhấn Lưu thông tin cá nhân để áp dụng." : "Chọn biểu tượng máy ảnh để thay ảnh hoặc nút xóa để gỡ ảnh hiện tại."}</small></label>
            </div>
            <button className="primary" type="submit" disabled={busy}><Save size={17}/> Lưu thông tin cá nhân</button>
          </form>
        </section>


        <section className="panel account-panel account-activity-panel">
          <div className="account-section-heading">
            <div><span className="leadership-label">PERSONAL ACTIVITY</span><h2><Bell size={21}/> Hoạt động của tôi</h2><p>Thông báo về tài khoản, thẻ chức vụ, thảo luận và thành tích được tập trung ngay trong trang Tài khoản.</p></div>
            <button type="button" className="secondary" onClick={() => void loadAccount(userId,email)} disabled={loading || busy}>Làm mới</button>
          </div>
          {activityRows.some(row=>!row.read_at) && <button type="button" className="secondary" onClick={async()=>{setActivityBusy("all");const now=new Date().toISOString();const {error}=await supabase.from("member_notifications").update({read_at:now}).is("read_at",null);if(error)setError("Không thể đánh dấu đã đọc: "+error.message);else setActivityRows(rows=>rows.map(row=>({...row,read_at:row.read_at??now})));setActivityBusy("");}} disabled={!!activityBusy}><CheckCheck size={16}/> Đánh dấu tất cả đã đọc ({activityRows.filter(row=>!row.read_at).length})</button>}
          {activityRows.length===0 ? <div className="activity-empty"><Bell size={26}/><p>Chưa có hoạt động nào.</p></div> :
            <div className="activity-list">{activityRows.map(row=><article className={"activity-item "+(!row.read_at?"unread":"")} key={row.id}><span className="activity-dot"/><div className="activity-copy"><strong>{row.title}</strong><p>{row.body}</p><time>{formatDate(row.created_at)}</time>{row.target_type==="announcement"&&row.target_id&&<Link href="/announcements">Mở thảo luận</Link>}</div><div className="activity-actions">{!row.read_at&&<button type="button" className="secondary" onClick={async()=>{setActivityBusy(row.id);const now=new Date().toISOString();const {error}=await supabase.from("member_notifications").update({read_at:now}).eq("id",row.id);if(error)setError(error.message);else setActivityRows(rows=>rows.map(item=>item.id===row.id?{...item,read_at:now}:item));setActivityBusy("");}} disabled={!!activityBusy}>Đã đọc</button>}<button type="button" className="activity-delete" title="Xóa hoạt động" onClick={async()=>{setActivityBusy(row.id);const {data:deleted,error}=await supabase.rpc("delete_my_member_notification",{p_notification_id:row.id});if(error)setError("Không thể xóa thông báo: "+error.message);else if(deleted!==true)setError("Thông báo không tồn tại hoặc không thuộc tài khoản này.");else setActivityRows(rows=>rows.filter(item=>item.id!==row.id));setActivityBusy("");}} disabled={!!activityBusy}><Trash2 size={16}/></button></div></article>)}</div>}
        </section>

        <section className="panel account-panel">
          <div className="account-section-heading"><div><span className="leadership-label">SECURITY</span><h2><KeyRound size={21}/> Đổi mật khẩu</h2></div></div>
          <form className="account-form" onSubmit={changePassword}>
            <div className="account-form-grid">
              <label>Mật khẩu mới<input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} placeholder="Ít nhất 8 ký tự" required/></label>
              <label>Nhập lại mật khẩu<input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={8} placeholder="Nhập lại mật khẩu mới" required/></label>
            </div>
            <button className="primary" type="submit" disabled={busy}>Cập nhật mật khẩu</button>
          </form>
        </section>

        <section className="panel account-panel">
          <div className="account-section-heading">
            <div><span className="leadership-label">SECURITY</span><h2><ShieldCheck size={21}/> Thiết bị đang đăng nhập</h2><p>Danh sách thiết bị đã đăng nhập vào tài khoản này. Mọi thành viên đều có thể tự quản lý phiên của mình.</p></div>
            <button type="button" className="secondary" onClick={() => void loadAccount(userId, email)} disabled={loading || busy}>Làm mới</button>
          </div>
          {authSessions.length === 0
            ? <p className="muted">Không tìm thấy phiên đăng nhập nào. Hãy thử làm mới danh sách.</p>
            : <div className="account-session-list">{authSessions.map(session => {
                const legacyEdgeSession = (session.user_agent ?? "").startsWith("Deno/");
                return <article className="account-session-item" key={session.session_id}>
                  <div className="account-session-icon"><ShieldCheck size={20}/></div>
                  <div className="account-session-info">
                    <div className="account-session-title"><strong>{legacyEdgeSession ? "Phiên cũ — chưa lưu thông tin thiết bị" : session.user_agent || "Thiết bị / trình duyệt không xác định"}</strong>{session.is_current && <span className="account-session-current">Thiết bị hiện tại</span>}</div>
                    <small>IP: {legacyEdgeSession ? "Không có IP thiết bị (phiên được tạo qua máy chủ đăng nhập cũ)" : session.ip_address || "Không có dữ liệu"} · Đăng nhập: {formatDate(session.created_at)}</small>
                    <small>Hoạt động gần nhất: {session.refreshed_at ? formatDate(session.refreshed_at) : "Chưa ghi nhận"}</small>
                  {!session.is_current && <button type="button" className="account-session-revoke" onClick={() => void signOutOneSession(session)} disabled={busy}><LogOut size={14}/> Đăng xuất thiết bị này</button>}
                  </div>
                </article>;
              })}</div>}
          <div className="account-session-actions">
            <button type="button" className="account-danger" onClick={() => void signOutOtherSessions()} disabled={busy || authSessions.filter(session => !session.is_current).length === 0}>
              <LogOut size={16}/> Đăng xuất tất cả thiết bị khác
            </button>
            <small>Thiết bị khác có thể còn sử dụng access token hiện tại cho đến khi token hết hạn. Danh sách phản ánh các phiên Supabase còn lưu, không đảm bảo thiết bị đang mở trang ngay lúc này.</small>
          </div>
        </section>

        

        {incoming.map(request => <section className="panel account-panel account-incoming" key={request.id}>
          <span className="leadership-label">LEADER SUCCESSION</span><h2><Crown size={22}/> Bạn được đề cử làm Leader kế nhiệm</h2>
          <p>Người đề cử: <strong>{profileNames[request.from_profile_id] ?? "Leader hiện tại"}</strong></p>
          {request.message && <blockquote>{request.message}</blockquote>}
          <div className="account-actions">
            <button className="primary" disabled={busy} onClick={() => void respondHandover(request.id, true)}><CheckCircle2 size={16}/> Chấp nhận nhượng quyền</button>
            <button className="secondary" disabled={busy} onClick={() => void respondHandover(request.id, false)}><X size={16}/> Từ chối</button>
          </div>
        </section>)}

        {isLeader && <>
          <section className="panel account-panel">
            <div className="account-section-heading"><div><span className="leadership-kicker">LEADER WORKSPACE</span><h2><Users size={22}/> Quản lý thành viên</h2><p>Duyệt tài khoản, phân thẻ chức vụ, gán Gen và quản lý trạng thái thành viên.</p></div><span className="club-count">{members.length} tài khoản</span></div>
            <label className="account-search">Tìm thành viên<input value={memberSearch} onChange={event => setMemberSearch(event.target.value)} placeholder="Nhập username hoặc tên hiển thị..."/></label>
            <div className="account-member-list">
              {filteredMembers.map(member => <article className="account-member" key={member.id}>
                <div className="account-member-main">
                  <div className="account-member-avatar"><UserRound size={20}/></div>
                  <div className="account-member-info"><strong>{member.display_name} <small>@{member.username}</small></strong><span className={"account-status status-" + member.status}>{member.status === "approved" ? "Đã duyệt" : member.status === "suspended" ? "Đã khóa" : "Chờ duyệt"}</span><div className="account-role-chips">{member.roleIds.map(id => <span key={id} className={id === "leader" ? "account-role-chip leader" : "account-role-chip"}>{roles.find(role => role.id === id)?.label ?? id}</span>)}</div><div className="account-role-chips">{member.genIds.map(id=>{const gen=allGens.find(item=>item.id===id);return gen?<span className="account-role-chip gen" key={id}>{gen.name} · Gen {gen.generation_number}{gen.is_archived?" · Đã lưu trữ":""}</span>:null;})}</div></div>
                  <button className="secondary account-manage-toggle" onClick={() => setSelectedMemberId(current => current === member.id ? "" : member.id)}>{selectedMemberId === member.id ? "Thu gọn" : "Quản lý"}</button>
                </div>
                {selectedMemberId === member.id && <div className="account-member-editor">
                  <div className="account-editor-row"><strong>Thẻ chức vụ</strong><div className="account-role-chips">{member.roleIds.map(id => <span className="account-role-chip" key={id}>{roles.find(role => role.id === id)?.label ?? id}{id !== "leader" && member.id !== userId && <button title="Thu hồi thẻ" onClick={() => void removeRole(member,id)} disabled={busy}><X size={12}/></button>}</span>)}</div></div>
                  <div className="account-inline-tools"><select value={roleToAdd} onChange={event => setRoleToAdd(event.target.value)}><option value="">Chọn thẻ để cấp...</option>{roles.filter(role => role.id !== "unclassified" && !member.roleIds.includes(role.id)).map(role => <option key={role.id} value={role.id}>{role.label}{role.department ? " · " + role.department : ""}</option>)}</select><button className="secondary" onClick={() => void addRole(member)} disabled={busy || !roleToAdd}><Plus size={15}/> Cấp thẻ</button></div>
                  <div className="account-editor-row"><strong>Gen được phân công</strong><div className="account-role-chips">{member.genIds.map(id => { const gen = allGens.find(item => item.id === id); return <span className="account-role-chip" key={id}>{gen?.name ?? "Gen"} · Gen {gen?.generation_number ?? ""}{gen?.is_archived?" · Đã lưu trữ":""}{member.id !== userId && <button title="Thu hồi Gen" onClick={() => void removeGen(member,id)} disabled={busy}><X size={12}/></button>}</span>; })}</div></div>
                  <div className="account-inline-tools"><select value={genToAdd} onChange={event => setGenToAdd(event.target.value)}><option value="">Chọn Gen để phân công...</option>{allGens.filter(gen => !gen.is_archived && !member.genIds.includes(gen.id)).map(gen => <option key={gen.id} value={gen.id}>{gen.name} · Gen {gen.generation_number}</option>)}</select><button className="secondary" onClick={() => void addGen(member)} disabled={busy || !genToAdd}><Plus size={15}/> Gán Gen</button></div>
                  <div className="account-actions">
                    {member.status !== "approved" && <button type="button" className="primary" onClick={() => void approveMember(member)} disabled={busy}><CheckCircle2 size={15}/> Phê duyệt tài khoản</button>}
                    {member.id !== userId && <button className="secondary" onClick={() => void suspendMember(member)} disabled={busy}>{member.status === "suspended" ? "Mở khóa" : "Tạm khóa"}</button>}
                    {member.id !== userId && !member.roleIds.includes("leader") && <button className="account-danger" onClick={() => void deleteMember(member)} disabled={busy}><Trash2 size={15}/> Xóa tài khoản</button>}
                  </div>
                </div>}
              </article>)}
              {filteredMembers.length === 0 && <p className="muted">Không tìm thấy thành viên phù hợp.</p>}
            </div>
          </section>

          <section className="panel account-panel">
            <div className="account-section-heading"><div><span className="leadership-kicker">GEN MANAGEMENT</span><h2><Layers3 size={21}/> Quản lý Gen</h2><p>Một thành viên có thể được gán vào nhiều Gen.</p></div><span className="club-count">{allGens.length} Gen</span></div>
            <form className="account-inline-tools account-create-gen" onSubmit={createGen}>
              <label className="account-gen-number-field">Số Gen<input type="number" min="1" max="999" step="1" inputMode="numeric" value={newGenNumber} onChange={event => setNewGenNumber(event.target.value)} placeholder="Ví dụ: 5" required/></label>
              <button className="primary" type="submit" disabled={busy || !newGenNumber}><Plus size={16}/> Tạo Gen</button>
            </form>
            <div className="account-gen-list">{allGens.map(gen => <article className={"account-gen-card"+(gen.is_archived?" archived":"")} key={gen.id}>
              {editingGenId===gen.id ? <div className="account-gen-edit">
                <label>Số Gen<input type="number" min="1" max="999" step="1" value={editGenNumber} onChange={event=>setEditGenNumber(event.target.value)}/></label>
                <div><button className="primary" type="button" onClick={()=>void saveGenEdit(gen)} disabled={busy}>Lưu</button><button className="secondary" type="button" onClick={()=>setEditingGenId("")} disabled={busy}>Hủy</button></div>
              </div> : <>
                <div className="account-gen-card-title"><strong>{gen.name}</strong><span>{gen.is_archived?"Đã lưu trữ":"Đang hoạt động"}</span></div>
                <small>{members.filter(member=>member.genIds.includes(gen.id)).length} thành viên · {gen.is_archived?"Phòng chat đang ẩn":"Phòng chat khả dụng theo quyền được cấp"}</small>
                <div className="account-gen-card-actions">
                  <button className="secondary" type="button" onClick={()=>beginEditGen(gen)} disabled={busy}>Chỉnh sửa số Gen</button>
                  {gen.is_archived
                    ? <button className="primary" type="button" onClick={()=>void restoreGen(gen)} disabled={busy}>Khôi phục</button>
                    : <button className="account-danger" type="button" onClick={()=>void archiveGen(gen)} disabled={busy}>Ngưng hoạt động</button>}
                  <button className="account-danger" type="button" onClick={()=>void deleteGen(gen)} disabled={busy}><Trash2 size={14}/> Xóa hẳn Gen</button>
                </div>
              </>}
            </article>)}</div>
          </section>

          <section className="panel account-panel">
            <div className="account-section-heading"><div><span className="leadership-kicker">LEADER SUCCESSION</span><h2><Crown size={22}/> Nhượng quyền Leader</h2><p>Quyền Leader chỉ chuyển khi người kế nhiệm tự đăng nhập và xác nhận.</p></div></div>
            {outgoing ? <div className="account-handover-pending"><strong>Đang chờ: {profileNames[outgoing.to_profile_id] ?? "Người kế nhiệm"}</strong><p>{outgoing.message || "Không có lời nhắn."}</p><small>Gửi lúc {formatDate(outgoing.requested_at)}</small><button className="secondary" onClick={() => void cancelHandover(outgoing.id)} disabled={busy}>Rút đề nghị</button></div> :
              candidates.length === 0 ? <p className="muted">Chưa có thành viên đã duyệt đủ điều kiện làm người kế nhiệm.</p> :
              <form className="account-form" onSubmit={createHandover}>
                <label>Chọn người kế nhiệm<select value={successorId} onChange={event => setSuccessorId(event.target.value)} required><option value="">Chọn thành viên...</option>{candidates.map(item => <option key={item.candidate_id} value={item.candidate_id}>{item.display_name} (@{item.username})</option>)}</select></label>
                <label>Lời nhắn bàn giao<textarea rows={3} maxLength={500} value={handoverMessage} onChange={event => setHandoverMessage(event.target.value)} placeholder="Lời nhắn dành cho Leader tiếp theo..."/></label>
                <button className="primary" type="submit" disabled={busy || !successorId}>Gửi đề nghị nhượng quyền</button>
              </form>}
            {handoverHistory.length > 0 && <div className="account-handover-history">{handoverHistory.map(row => <div key={row.id}><strong>{profileNames[row.from_profile_id] ?? "Leader cũ"} → {profileNames[row.to_profile_id] ?? "Người kế nhiệm"}</strong><span>{row.status === "completed" ? "Đã bàn giao" : row.status === "rejected" ? "Đã từ chối" : "Đã hủy"}</span><time>{formatDate(row.completed_at ?? row.responded_at ?? row.requested_at)}</time></div>)}</div>}
          </section>
        </>}
        <p className="account-email-note">Email đăng ký (không dùng làm tên đăng nhập): {email}</p>
      </div>
    </main>
  );
}
