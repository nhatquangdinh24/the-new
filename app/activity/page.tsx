"use client";

import { useCallback,useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { Bell,CheckCheck,Trash2,LoaderCircle,ArrowUpRight } from "lucide-react";
import { createClient } from "../../lib/supabase";

type Notice={id:string;kind:string;title:string;body:string;created_at:string;read_at:string|null;target_type:string|null;target_id:string|null};
function dateLabel(value:string){return new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}
export default function ActivityPage(){
 const supabase=useMemo(()=>createClient(),[]);
 const [rows,setRows]=useState<Notice[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);
  const {data:session}=await supabase.auth.getSession();
  if(!session.session){setRows([]);setLoading(false);return;}
  const {data,error}=await supabase.from("member_notifications").select("id,kind,title,body,created_at,read_at,target_type,target_id").is("deleted_at",null).order("created_at",{ascending:false}).limit(150);
  if(error)setError(error.message);else setRows((data??[]) as Notice[]);
  setLoading(false);
 },[supabase]);
 useEffect(()=>{void load();},[load]);
 async function markRead(row:Notice){setBusy(row.id);const {error}=await supabase.from("member_notifications").update({read_at:row.read_at??new Date().toISOString()}).eq("id",row.id);if(error)setError(error.message);else setRows(current=>current.map(item=>item.id===row.id?{...item,read_at:item.read_at??new Date().toISOString()}:item));setBusy("");}
 async function remove(row:Notice){setBusy(row.id);const {error}=await supabase.from("member_notifications").update({deleted_at:new Date().toISOString()}).eq("id",row.id);if(error)setError(error.message);else setRows(current=>current.filter(item=>item.id!==row.id));setBusy("");}
 async function markAll(){setBusy("all");const {error}=await supabase.from("member_notifications").update({read_at:new Date().toISOString()}).is("read_at",null);if(error)setError(error.message);else setRows(current=>current.map(item=>({...item,read_at:item.read_at??new Date().toISOString()})));setBusy("");}
 const unread=rows.filter(row=>!row.read_at).length;
 return <main className="activity-page"><section className="activity-shell"><header className="activity-heading"><div><span className="leadership-label">YOUR UPDATES</span><h1><Bell size={25}/> Hoạt động</h1><p>Các cập nhật về tài khoản, thảo luận và thành tích của bạn.</p></div><button className="secondary" onClick={()=>void markAll()} disabled={!unread||busy==="all"}><CheckCheck size={16}/> Đánh dấu đã đọc</button></header>
 {error&&<p className="activity-error">{error}</p>}
 {loading?<div className="activity-empty"><LoaderCircle className="auth-spin"/> Đang tải hoạt động...</div>:rows.length===0?<div className="activity-empty"><Bell size={30}/><h3>Chưa có hoạt động mới</h3><p>Khi có cập nhật liên quan đến tài khoản, thông báo sẽ xuất hiện ở đây.</p></div>:
 <div className="activity-list">{rows.map(row=><article className={"activity-item "+(!row.read_at?"unread":"")} key={row.id}><span className="activity-dot"/><div className="activity-copy"><strong>{row.title}</strong><p>{row.body}</p><time>{dateLabel(row.created_at)}</time>{row.target_type==="announcement"&&row.target_id&&<Link href="/announcements">Mở thảo luận <ArrowUpRight size={14}/></Link>}</div><div className="activity-actions">{!row.read_at&&<button className="secondary" onClick={()=>void markRead(row)} disabled={busy===row.id}>Đã đọc</button>}<button className="activity-delete" title="Xóa hoạt động" onClick={()=>void remove(row)} disabled={busy===row.id}><Trash2 size={16}/></button></div></article>)}</div>}
 </section></main>;
}
