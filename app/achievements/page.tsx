"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, BarChart3, Crown, History, LoaderCircle, Pause, Play, RefreshCw, Timer, Trophy, UserRound } from "lucide-react";
import { createClient } from "../../lib/supabase";

type Penalty = "none" | "plus2" | "dnf";
type Solve = {
  id: string; profile_id: string; time_ms: number | null; penalty: Penalty;
  note: string; scramble: string; solved_at: string;
};
type Ranking = {
  profile_id: string; username: string; display_name: string; gen_names: string | null;
  solve_count: number; personal_best_ms: number | null; best_ao5_ms: number | null;
  best_ao12_ms: number | null; current_ao5_ms: number | null; current_ao12_ms: number | null;
  last_solved_at: string;
};

const MOVES = ["R","L","U","D","F","B"];
const MODIFIERS = ["","'","2"];
function makeScramble() {
  const result: string[] = [];
  let previous = "";
  while (result.length < 20) {
    const face = MOVES[Math.floor(Math.random() * MOVES.length)];
    if (face === previous) continue;
    previous = face;
    result.push(face + MODIFIERS[Math.floor(Math.random() * MODIFIERS.length)]);
  }
  return result.join(" ");
}
function effectiveTime(solve: Pick<Solve,"time_ms"|"penalty">) {
  if (solve.penalty === "dnf" || solve.time_ms == null) return Number.POSITIVE_INFINITY;
  return solve.time_ms + (solve.penalty === "plus2" ? 2000 : 0);
}
function averageOf(solves: Solve[]) {
  if (solves.length !== 5 && solves.length !== 12) return null;
  const values = solves.map(effectiveTime).sort((a,b) => a-b);
  if (values.filter(value => !Number.isFinite(value)).length > 1) return null;
  const trimmed = values.slice(1,-1);
  if (trimmed.some(value => !Number.isFinite(value))) return null;
  return trimmed.reduce((sum,value) => sum+value,0) / trimmed.length;
}
function bestAverage(solves: Solve[], count: 5 | 12) {
  let best: number | null = null;
  for (let i=0;i<=solves.length-count;i++) {
    const value = averageOf(solves.slice(i,i+count));
    if (value !== null && (best === null || value < best)) best = value;
  }
  return best;
}
function formatTime(ms: number | null | undefined) {
  if (ms == null || !Number.isFinite(Number(ms))) return "—";
  const total = Math.max(0,Number(ms));
  const minutes = Math.floor(total/60000);
  const seconds = ((total%60000)/1000).toFixed(2).padStart(5,"0");
  return minutes ? minutes+":"+seconds : seconds+"s";
}
function formatClock(ms: number) {
  const safe=Math.max(0,ms);
  const minutes=Math.floor(safe/60000);
  const seconds=((safe%60000)/1000).toFixed(2).padStart(5,"0");
  return minutes ? minutes+":"+seconds : seconds;
}
function speedBand(ms: number | null | undefined) {
  if(ms==null)return "Chưa xếp hạng";
  const seconds=ms/1000;
  if(seconds<10)return "Sub 10";
  if(seconds<15)return "Sub 15";
  if(seconds<20)return "Sub 20";
  if(seconds<25)return "Sub 25";
  if(seconds<30)return "Sub 30";
  return "30s+";
}

export default function AchievementsPage() {
  const supabase=useMemo(()=>createClient(),[]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [userId,setUserId]=useState("");
  const [roleIds,setRoleIds]=useState<string[]>([]);
  const [solves,setSolves]=useState<Solve[]>([]);
  const [ranking,setRanking]=useState<Ranking[]>([]);
  const [allHistory,setAllHistory]=useState<(Solve & {memberName:string;username:string})[]>([]);
  const [tab,setTab]=useState<"overview"|"history"|"ranking"|"all">("overview");
  const [startedAt,setStartedAt]=useState<number|null>(null);
  const [elapsedMs,setElapsedMs]=useState(0);
  const [scramble,setScramble]=useState(makeScramble);
  const [penalty,setPenalty]=useState<Penalty>("none");
  const [note,setNote]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const allowed=roleIds.some(id=>["leader","speedcuber","head-speedcuber","solving-guide","head-solving-guide"].includes(id));
  const canSeeAll=roleIds.includes("leader")||roleIds.includes("head-speedcuber");
  const pb=solves.map(effectiveTime).filter(Number.isFinite).reduce<number|null>((best,value)=>best===null||value<best?value:best,null);
  const ao5=averageOf(solves.slice(0,5));
  const ao12=averageOf(solves.slice(0,12));
  const bestAo5=bestAverage(solves,5);
  const bestAo12=bestAverage(solves,12);
  const trend=solves.slice(0,12).reverse();

  const loadData=useCallback(async(id:string,roles:string[])=>{
    setLoading(true);setError("");
    if(!roles.some(role=>["leader","speedcuber","head-speedcuber","solving-guide","head-solving-guide"].includes(role))){
      setSolves([]);setRanking([]);setLoading(false);return;
    }
    const ownRows:Solve[]=[];
    for(let offset=0;offset<5000;offset+=500){
      const {data,error:queryError}=await supabase.from("solves")
        .select("id,profile_id,time_ms,penalty,note,scramble,solved_at")
        .eq("profile_id",id).order("solved_at",{ascending:false}).order("id",{ascending:false})
        .range(offset,offset+499);
      if(queryError){setError(queryError.message);break;}
      const batch=(data??[]) as Solve[];ownRows.push(...batch);
      if(batch.length<500)break;
    }
    setSolves(ownRows);
    const {data:board,error:boardError}=await supabase.rpc("get_achievement_leaderboard",{p_limit:200});
    if(boardError)setError(boardError.message);
    setRanking((board??[]) as Ranking[]);
    setLoading(false);
  },[supabase]);

  useEffect(()=>{
    let active=true;
    void supabase.auth.getSession().then(async({data})=>{
      if(!active)return;
      const user=data.session?.user;
      if(!user){setLoading(false);return;}
      setUserId(user.id);
      const {data:roles}=await supabase.from("profile_roles").select("role_id").eq("profile_id",user.id);
      if(!active)return;
      const ids=(roles??[]).map(row=>row.role_id);
      setRoleIds(ids);
      await loadData(user.id,ids);
    });
    return()=>{active=false;};
  },[supabase,loadData]);

  useEffect(()=>{
    if(startedAt===null)return;
    const interval=window.setInterval(()=>setElapsedMs(Date.now()-startedAt),20);
    return()=>window.clearInterval(interval);
  },[startedAt]);

  async function saveSolve(){
    if(!userId||startedAt!==null||elapsedMs<=0)return;
    setBusy(true);setError("");setNotice("");
    const {error:insertError}=await supabase.from("solves").insert({
      profile_id:userId,time_ms:Math.round(elapsedMs),penalty,note:note.trim(),
      scramble,solved_at:new Date().toISOString(),
    });
    if(insertError)setError(insertError.message);
    else{
      setNotice("Đã lưu lượt giải vào lịch sử cá nhân.");
      setElapsedMs(0);setPenalty("none");setNote("");setScramble(makeScramble());
      await loadData(userId,roleIds);
    }
    setBusy(false);
  }

  async function loadFullHistory(){
    if(!canSeeAll)return;
    setBusy(true);setError("");
    const rows:Solve[]=[];
    for(let offset=0;offset<5000;offset+=500){
      const {data,error:queryError}=await supabase.from("solves")
        .select("id,profile_id,time_ms,penalty,note,scramble,solved_at")
        .order("solved_at",{ascending:false}).range(offset,offset+499);
      if(queryError){setError(queryError.message);break;}
      const batch=(data??[]) as Solve[];rows.push(...batch);
      if(batch.length<500)break;
    }
    const ids=Array.from(new Set(rows.map(row=>row.profile_id)));
    const {data:profiles}=ids.length?await supabase.from("profiles").select("id,username,display_name").in("id",ids):{data:[]};
    const lookup=new Map((profiles??[]).map(profile=>[profile.id,{name:profile.display_name,username:profile.username}]));
    setAllHistory(rows.map(row=>({...row,memberName:lookup.get(row.profile_id)?.name??"Thành viên",username:lookup.get(row.profile_id)?.username??""})));
    setBusy(false);
  }

  const sortedRanking=[...ranking].sort((a,b)=>(a.current_ao5_ms??Infinity)-(b.current_ao5_ms??Infinity)||(a.personal_best_ms??Infinity)-(b.personal_best_ms??Infinity));
  const displayHistory=tab==="all"&&canSeeAll?allHistory:solves.map(row=>({...row,memberName:"Bạn",username:""}));

  return (
    <main className="section-page achievements-page">
      <div className="section-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Trang chủ</Link>
        <header className="section-heading">
          <span className="leadership-kicker">THE SCRAMBLED · PERFORMANCE</span>
          <h1>Thành tích &amp; Bảng xếp hạng</h1>
          <p>Ghi lại từng lượt giải, theo dõi PB, Ao5, Ao12 và thứ hạng Sub theo dữ liệu thực.</p>
        </header>
        {!userId ? <section className="panel achievements-empty"><Trophy size={32}/><h2>Đăng nhập để theo dõi thành tích</h2><p>Thành tích cá nhân và bảng xếp hạng dành cho thành viên đã được cấp quyền phù hợp.</p><Link className="primary" href="/login">Đăng nhập</Link></section> :
        !allowed ? <section className="panel achievements-empty"><Trophy size={32}/><h2>Chưa được cấp quyền xem thành tích</h2><p>Leader cần cấp thẻ Speedcuber hoặc vai trò chuyên môn phù hợp trong mục Tài khoản.</p><Link className="secondary" href="/account">Mở Tài khoản</Link></section> :
        <>
          {error&&<div className="auth-error">{error}</div>}
          {notice&&<div className="auth-success">{notice}</div>}
          <section className="panel timer-panel">
            <div className="timer-panel-head"><div><span className="leadership-label">PERSONAL TIMER</span><h2><Timer size={22}/> Đồng hồ luyện tập</h2></div><button className="secondary" onClick={()=>{setScramble(makeScramble());setElapsedMs(0);setPenalty("none");}} disabled={startedAt!==null}><RefreshCw size={15}/> Scramble mới</button></div>
            <div className="scramble-box"><small>3×3 SCRAMBLE</small><p>{scramble}</p></div>
            <div className="timer-digits">{formatClock(elapsedMs)}</div>
            <div className="timer-controls">
              {startedAt===null?<button className="primary timer-main-action" onClick={()=>{setElapsedMs(0);setStartedAt(Date.now());}}><Play size={19}/> Bắt đầu</button>:
                <button className="primary timer-main-action stop" onClick={()=>{setElapsedMs(Date.now()-startedAt);setStartedAt(null);}}><Pause size={19}/> Dừng lượt giải</button>}
              <button className="secondary" onClick={()=>{setStartedAt(null);setElapsedMs(0);}} disabled={startedAt!==null&&elapsedMs===0}>Đặt lại</button>
            </div>
            {startedAt===null&&elapsedMs>0&&<div className="save-solve-panel">
              <div className="penalty-selector" aria-label="Áp dụng phạt">
                <button className={penalty==="none"?"selected":""} onClick={()=>setPenalty("none")}>OK</button>
                <button className={penalty==="plus2"?"selected":""} onClick={()=>setPenalty("plus2")}>+2 giây</button>
                <button className={penalty==="dnf"?"selected":""} onClick={()=>setPenalty("dnf")}>DNF</button>
              </div>
              <input value={note} onChange={event=>setNote(event.target.value)} maxLength={240} placeholder="Ghi chú lượt giải (không bắt buộc)"/>
              <button className="primary" onClick={()=>void saveSolve()} disabled={busy}><Activity size={17}/> Lưu lượt giải</button>
            </div>}
          </section>

          <nav className="achievement-tabs">
            <button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")}><BarChart3 size={16}/> Tổng quan</button>
            <button className={tab==="history"?"active":""} onClick={()=>setTab("history")}><History size={16}/> Lịch sử của tôi</button>
            <button className={tab==="ranking"?"active":""} onClick={()=>setTab("ranking")}><Trophy size={16}/> Bảng xếp hạng</button>
            {canSeeAll&&<button className={tab==="all"?"active":""} onClick={()=>{setTab("all");if(allHistory.length===0)void loadFullHistory();}}><Crown size={16}/> Toàn bộ lịch sử</button>}
          </nav>

          {loading?<div className="panel section-loading"><LoaderCircle className="auth-spin"/> Đang tải dữ liệu thành tích...</div>:
          tab==="overview"?<div className="achievement-overview">
            <div className="achievement-stat-grid">
              <article className="panel achievement-stat"><small>PERSONAL BEST</small><strong>{formatTime(pb)}</strong><span>Lượt giải đơn nhanh nhất</span></article>
              <article className="panel achievement-stat"><small>AO5 HIỆN TẠI</small><strong>{formatTime(ao5)}</strong><span>{solves.length>=5?"5 lượt gần nhất":"Cần ít nhất 5 lượt giải"}</span></article>
              <article className="panel achievement-stat"><small>AO12 HIỆN TẠI</small><strong>{formatTime(ao12)}</strong><span>{solves.length>=12?"12 lượt gần nhất":"Cần ít nhất 12 lượt giải"}</span></article>
              <article className="panel achievement-stat"><small>TỔNG LƯỢT GIẢI</small><strong>{solves.length}</strong><span>Đã lưu trong tài khoản</span></article>
            </div>
            <div className="panel achievement-chart-panel">
              <div className="achievement-panel-title"><div><span className="leadership-label">RECENT PERFORMANCE</span><h2>Diễn biến 12 lượt gần nhất</h2></div><span className="muted">Thấp hơn là tốt hơn</span></div>
              {trend.length===0?<div className="achievement-chart-empty">Chưa có dữ liệu để vẽ biểu đồ. Hãy dùng đồng hồ phía trên và lưu lượt giải đầu tiên.</div>:
                <div className="achievement-chart" role="img" aria-label="Biểu đồ thời gian các lượt giải gần đây">
                  {trend.map((solve,index)=>{const value=effectiveTime(solve);const finite=Number.isFinite(value);const values=trend.map(effectiveTime).filter(Number.isFinite);const max=Math.max(...values,1);const height=finite?Math.max(8,100-value/max*88):8;return <div className="achievement-chart-column" key={solve.id}><div className={"achievement-chart-bar"+(solve.penalty==="dnf"?" dnf":"")} style={{height:height+"%"}}/><small>{formatTime(finite?value:null)}</small><span>{index+1}</span></div>;})}
                </div>}
            </div>
            <div className="panel achievement-best-panel"><div><h2>Kỷ lục trung bình</h2><p className="muted">Best Ao5/Ao12 từ các nhóm lượt giải liên tiếp đã lưu</p></div><div className="achievement-best-values"><span><small>Best Ao5</small><strong>{formatTime(bestAo5)}</strong></span><span><small>Best Ao12</small><strong>{formatTime(bestAo12)}</strong></span></div></div>
          </div>:
          tab==="history"||tab==="all"?<section className="panel achievement-history-panel">
            <div className="achievement-panel-title"><div><span className="leadership-label">{tab==="all"?"ADMIN HISTORY":"PERSONAL LOG"}</span><h2>{tab==="all"?"Lịch sử giải của toàn bộ thành viên":"Lịch sử lượt giải của tôi"}</h2></div><span className="club-count">{displayHistory.length} lượt</span></div>
            {displayHistory.length===0?<div className="achievement-chart-empty">Chưa có lượt giải nào được lưu.</div>:
              <div className="achievement-table-wrap"><table className="achievement-table"><thead><tr><th>Thời gian</th><th>Thành viên</th><th>Kết quả</th><th>Phạt</th><th>Ghi chú</th></tr></thead><tbody>{displayHistory.map(row=><tr key={row.id}><td>{new Date(row.solved_at).toLocaleString("vi-VN")}</td><td><strong>{row.memberName}</strong>{row.username&&<small>@{row.username}</small>}</td><td className="time-cell">{row.penalty==="dnf"?"DNF":formatTime(effectiveTime(row))}</td><td>{row.penalty==="plus2"?"+2":row.penalty==="dnf"?"DNF":"—"}</td><td>{row.note||"—"}</td></tr>)}</tbody></table></div>}
          </section>:
          <section className="panel achievement-ranking-panel">
            <div className="achievement-panel-title"><div><span className="leadership-label">COMMUNITY RANKING</span><h2>Bảng xếp hạng Speedcuber</h2><p className="muted">Xếp theo Ao5 hiện tại; PB đơn và Ao12 được hiển thị kèm để đối chiếu.</p></div><span className="club-count">{sortedRanking.length} thành viên</span></div>
            {sortedRanking.length===0?<div className="achievement-chart-empty">Chưa có lượt giải nào được ghi nhận. Bảng xếp hạng sẽ tự cập nhật khi thành viên lưu kết quả đầu tiên.</div>:
              <div className="achievement-table-wrap"><table className="achievement-table ranking-table"><thead><tr><th>#</th><th>Thành viên</th><th>Gen</th><th>Ao5 hiện tại</th><th>Ao12 hiện tại</th><th>PB</th><th>Mốc</th></tr></thead><tbody>{sortedRanking.map((row,index)=><tr key={row.profile_id}><td><span className={"rank-number rank-"+(index+1)}>{index+1}</span></td><td><strong>{row.display_name}</strong><small>@{row.username}</small></td><td>{row.gen_names||"—"}</td><td className="time-cell">{formatTime(row.current_ao5_ms)}</td><td>{formatTime(row.current_ao12_ms)}</td><td>{formatTime(row.personal_best_ms)}</td><td><span className="speed-band">{speedBand(row.current_ao5_ms)}</span></td></tr>)}</tbody></table></div>}
          </section>}
        </>}
      </div>
    </main>
  );
}
