"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, CheckCircle2, CircleAlert, Crown, LoaderCircle, Plus, Save, Trash2, UserRound, X } from "lucide-react";
import { createClient } from "../../lib/supabase";

type Role = { id: string; label: string; department: "player" | "media" | null; is_head: boolean };
type Profile = { id: string; username: string; display_name: string; avatar_url: string | null };
type Card = { id: string; profile_id: string; title: string; description: string; sort_order: number; image_path: string | null };
type CoreMember = Profile & { roleLabels: string[]; card: Card | null; photoUrl: string };

export default function OrganizationPage() {
  const supabase=useMemo(()=>createClient(),[]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [userId,setUserId]=useState("");
  const [canManage,setCanManage]=useState(false);
  const [members,setMembers]=useState<CoreMember[]>([]);
  const [allCore,setAllCore]=useState<(Profile & {roleLabels:string[]})[]>([]);
  const [editing,setEditing]=useState("");
  const [newProfileId,setNewProfileId]=useState("");
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [photo,setPhoto]=useState<File|null>(null);
  const [photoName,setPhotoName]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const resolvePhoto=useCallback(async(path:string|null)=>{
    if(!path)return "";
    if(path.startsWith("http"))return path;
    const {data}=await supabase.storage.from("club-media").createSignedUrl(path,43200);
    return data?.signedUrl??"";
  },[supabase]);

  const loadOrganization=useCallback(async(id:string)=>{
    setLoading(true);setError("");
    const [profilesResult,linksResult,rolesResult,cardsResult,myRolesResult]=await Promise.all([
      supabase.from("profiles").select("id,username,display_name,avatar_url").eq("status","approved").order("display_name"),
      supabase.from("profile_roles").select("profile_id,role_id"),
      supabase.from("roles").select("id,label,department,is_head"),
      supabase.from("organization_cards").select("id,profile_id,title,description,sort_order,image_path").order("sort_order").order("created_at"),
      supabase.from("profile_roles").select("role_id").eq("profile_id",id),
    ]);
    const failures=[profilesResult.error,linksResult.error,rolesResult.error,cardsResult.error,myRolesResult.error].filter(Boolean);
    if(failures.length)setError(failures[0]?.message??"Không thể tải cơ cấu tổ chức.");
    const roleCatalog=(rolesResult.data??[]) as Role[];
    const links=linksResult.data??[];
    const core=(profilesResult.data??[]).map(profile=>{
      const assigned=links.filter(link=>link.profile_id===profile.id).map(link=>link.role_id);
      const roleLabels=roleCatalog.filter(role=>assigned.includes(role.id)&&(role.id==="leader"||(role.department!==null&&role.is_head))).map(role=>role.label);
      return {...profile,roleLabels};
    }).filter(profile=>profile.roleLabels.length>0) as (Profile & {roleLabels:string[]})[];
    const cards=(cardsResult.data??[]) as Card[];
    const ownRoleIds=(myRolesResult.data??[]).map(row=>row.role_id);
    const ownRoleRows=roleCatalog.filter(role=>ownRoleIds.includes(role.id));
    setUserId(id);
    setCanManage(ownRoleIds.includes("leader")||ownRoleRows.some(role=>role.department==="media"&&role.is_head));
    setAllCore(core);
    const visible=await Promise.all(cards.map(async card=>{
      const profile=core.find(item=>item.id===card.profile_id);
      if(!profile)return null;
      return {...profile,card,photoUrl:await resolvePhoto(card.image_path||profile.avatar_url)};
    }));
    setMembers((visible.filter(Boolean) as CoreMember[]).sort((a,b)=>a.card.sort_order-b.card.sort_order||a.display_name.localeCompare(b.display_name,"vi")));
    setLoading(false);
  },[resolvePhoto,supabase]);

  useEffect(()=>{
    let active=true;
    void supabase.auth.getSession().then(async({data})=>{
      if(!active)return;
      const id=data.session?.user?.id;
      if(!id){setLoading(false);return;}
      await loadOrganization(id);
    });
    return()=>{active=false;};
  },[supabase,loadOrganization]);

  function beginCreate(){
    const available=allCore.filter(profile=>!members.some(member=>member.id===profile.id));
    setNewProfileId(available[0]?.id??"");
    setEditing("new");setTitle(available[0]?.roleLabels.join(" · ")??"");
    setDescription("");setPhoto(null);setPhotoName("");setError("");setNotice("");
  }
  function beginEdit(member:CoreMember){
    setEditing(member.id);setNewProfileId(member.id);setTitle(member.card.title);
    setDescription(member.card.description);setPhoto(null);setPhotoName("");setError("");setNotice("");
  }
  function cancelEdit(){setEditing("");setPhoto(null);setPhotoName("");}

  async function saveCard(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const profileId=editing==="new"?newProfileId:editing;
    if(!profileId||!title.trim())return;
    setBusy(true);setError("");setNotice("");
    const existing=members.find(member=>member.id===profileId)?.card??null;
    let imagePath=existing?.image_path??null;
    if(photo){
      if(photo.size>12*1024*1024){setError("Ảnh cần nhỏ hơn 12 MB.");setBusy(false);return;}
      const extension=photo.name.split(".").pop()?.toLowerCase()||"jpg";
      const path="organization/"+userId+"/"+crypto.randomUUID()+"."+extension;
      const {error:uploadError}=await supabase.storage.from("club-media").upload(path,photo,{
        contentType:photo.type||"application/octet-stream",cacheControl:"3600",upsert:false,
      });
      if(uploadError){setError("Không thể tải ảnh lên: "+uploadError.message);setBusy(false);return;}
      imagePath=path;
    }
    const sortOrder=existing?.sort_order??members.length+1;
    const {error:saveError}=await supabase.from("organization_cards").upsert({
      profile_id:profileId,title:title.trim(),description:description.trim(),sort_order:sortOrder,image_path:imagePath,
    },{onConflict:"profile_id"});
    if(saveError)setError(saveError.message);
    else{setNotice("Đã lưu hồ sơ nhân sự trong Cơ cấu tổ chức.");cancelEdit();await loadOrganization(userId);}
    setBusy(false);
  }

  async function deleteCard(member:CoreMember){
    if(!window.confirm("Xóa hồ sơ hiển thị của "+member.display_name+" khỏi Cơ cấu tổ chức? Tài khoản và thẻ chức vụ của thành viên sẽ không bị xóa."))return;
    setBusy(true);setError("");setNotice("");
    const {error:deleteError}=await supabase.from("organization_cards").delete().eq("id",member.card.id);
    if(deleteError)setError(deleteError.message);
    else{setNotice("Đã xóa hồ sơ khỏi Cơ cấu tổ chức. Tài khoản thành viên vẫn được giữ nguyên.");await loadOrganization(userId);}
    setBusy(false);
  }

  const available=allCore.filter(profile=>!members.some(member=>member.id===profile.id));
  const selectedProfile=allCore.find(profile=>profile.id===newProfileId);

  return (
    <main className="section-page organization-page">
      <div className="section-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Trang chủ</Link>
        <header className="section-heading">
          <span className="leadership-kicker">THE SCRAMBLED · ORGANIZATION</span>
          <h1>Cơ cấu tổ chức</h1>
          <p>Ban điều hành và các Head phụ trách những hoạt động của The Scrambled.</p>
        </header>
        {!userId?<section className="panel organization-empty"><UserRound size={32}/><h2>Đăng nhập để xem cơ cấu tổ chức</h2><p>Thông tin nhân sự cốt lõi được hiển thị cho thành viên CLB.</p><Link className="primary" href="/login">Đăng nhập</Link></section>:
        loading?<div className="panel section-loading"><LoaderCircle className="auth-spin"/> Đang tải nhân sự...</div>:
        <>
          {error&&<div className="auth-error"><CircleAlert size={18}/>{error}</div>}
          {notice&&<div className="auth-success"><CheckCircle2 size={18}/>{notice}</div>}
          <section className="organization-intro panel">
            <div><span className="leadership-label">LEADERSHIP & CORE TEAM</span><h2>Những người vận hành CLB</h2><p>Hồ sơ hiển thị tại đây được lựa chọn từ Leader và các thành viên đang giữ chức vụ Head.</p></div>
            <div className="organization-count"><strong>{members.length}</strong><span>hồ sơ đã công bố</span></div>
          </section>
          {canManage&&<div className="organization-manager-bar"><p><Crown size={17}/> Quyền quản lý hồ sơ thuộc Leader và các Head của ban Media.</p><button className="primary" onClick={beginCreate} disabled={busy||available.length===0}><Plus size={17}/> Thêm hồ sơ nhân sự</button></div>}
          {members.length===0&&!editing?<section className="panel organization-empty"><UserRound size={32}/><h2>Chưa có hồ sơ tổ chức</h2><p>{canManage?"Chọn “Thêm hồ sơ nhân sự” để đăng thông tin và hình ảnh cho Leader hoặc các Head.":"Ban điều hành chưa công bố hồ sơ nhân sự."}</p></section>:
            <div className="organization-grid">
              {members.map(member=><article className="panel organization-card" key={member.id}>
                <div className="organization-photo">{member.photoUrl?<img src={member.photoUrl} alt={member.display_name}/>:<UserRound size={48}/>}</div>
                <div className="organization-info"><span className="leadership-label">{member.card.title}</span><h2>{member.display_name}</h2><small>@{member.username}</small><div className="organization-role-chips">{member.roleLabels.map(label=><span key={label}>{label}</span>)}</div>{member.card.description&&<p>{member.card.description}</p>}</div>
                {canManage&&<div className="organization-card-actions"><button className="secondary" onClick={()=>beginEdit(member)}><Save size={15}/> Chỉnh sửa</button><button className="organization-delete" onClick={()=>void deleteCard(member)} disabled={busy}><Trash2 size={15}/> Xóa hồ sơ</button></div>}
              </article>)}
              {editing==="new"&&<article className="panel organization-editor-card"><h2>Thêm hồ sơ nhân sự</h2><form className="organization-form" onSubmit={saveCard}>
                <label>Thành viên cốt lõi<select value={newProfileId} onChange={event=>{setNewProfileId(event.target.value);const profile=allCore.find(item=>item.id===event.target.value);setTitle(profile?.roleLabels.join(" · ")??"");}} required>
                  {available.map(profile=><option key={profile.id} value={profile.id}>{profile.display_name} · @{profile.username} · {profile.roleLabels.join(", ")}</option>)}
                </select></label>
                <label>Chức danh hiển thị<input value={title} onChange={event=>setTitle(event.target.value)} maxLength={100} required/></label>
                <label>Giới thiệu / nhiệm vụ<textarea value={description} onChange={event=>setDescription(event.target.value)} rows={4} maxLength={1200} placeholder="Thông tin giới thiệu hoặc phạm vi phụ trách..."/></label>
                <label className="organization-photo-picker"><Camera size={17}/> Ảnh hồ sơ<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event=>{setPhoto(event.target.files?.[0]??null);setPhotoName(event.target.files?.[0]?.name??"");}}/><small>{photoName||"Chọn ảnh JPG, PNG, WebP hoặc GIF (tối đa 12 MB)"}</small></label>
                {selectedProfile&&<small className="muted">Hồ sơ sẽ gắn với tài khoản @{selectedProfile.username}; không tạo tài khoản mới.</small>}
                <div className="organization-form-actions"><button className="primary" type="submit" disabled={busy||!newProfileId||!title.trim()}><Save size={16}/> Lưu hồ sơ</button><button className="secondary" type="button" onClick={cancelEdit}>Hủy</button></div>
              </form></article>}
              {members.filter(member=>member.id===editing).map(member=><article className="panel organization-editor-card" key={"edit-"+member.id}><h2>Chỉnh sửa hồ sơ · {member.display_name}</h2><form className="organization-form" onSubmit={saveCard}>
                <label>Chức danh hiển thị<input value={title} onChange={event=>setTitle(event.target.value)} maxLength={100} required/></label>
                <label>Giới thiệu / nhiệm vụ<textarea value={description} onChange={event=>setDescription(event.target.value)} rows={4} maxLength={1200}/></label>
                <label className="organization-photo-picker"><Camera size={17}/> Thay ảnh hồ sơ<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event=>{setPhoto(event.target.files?.[0]??null);setPhotoName(event.target.files?.[0]?.name??"");}}/><small>{photoName||"Giữ ảnh hiện tại nếu không chọn ảnh mới"}</small></label>
                <div className="organization-form-actions"><button className="primary" type="submit" disabled={busy||!title.trim()}><Save size={16}/> Lưu thay đổi</button><button className="secondary" type="button" onClick={cancelEdit}><X size={16}/> Hủy</button></div>
              </form></article>)}
            </div>}
          {!canManage&&<p className="organization-access-note">Chỉ Leader và các Head ban Media được đăng, chỉnh sửa hoặc xóa hồ sơ hiển thị. Việc cấp thẻ, phân Gen và quản lý tài khoản nằm trong mục Tài khoản.</p>}
        </>}
      </div>
    </main>
  );
}
