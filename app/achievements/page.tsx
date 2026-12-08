"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowLeft, BarChart3, CheckCircle2, Clock3, Crown, History, Trash2,
  LoaderCircle, Pause, Play, RefreshCw, Settings2, Timer, Trophy,
} from "lucide-react";
import { createClient } from "../../lib/supabase";

type Penalty = "none" | "plus2" | "dnf";
type PuzzleType = "3x3" | "2x2" | "4x4" | "5x5" | "6x6" | "7x7" | "Pyraminx" | "Megaminx" | "Skewb" | "Square-1" | "Clock";
type TimerMode = "ready" | "inspection" | "running" | "stopped";
type Solve = {
  id: string; profile_id: string; time_ms: number | null; penalty: Penalty;
  note: string; scramble: string; puzzle_type: PuzzleType; solved_at: string;
};
type Ranking = {
  profile_id: string; username: string; display_name: string; gen_names: string | null;
  solve_count: number; average_solve_ms: number | null; personal_best_ms: number | null; best_ao5_ms: number | null;
  best_ao12_ms: number | null; current_ao5_ms: number | null; current_ao12_ms: number | null;
  last_solved_at: string;
};
type HistoryRow = Solve & { memberName: string; username: string };
type SolveDetail = Solve & { memberName?: string; username?: string };
type SolvePoint = { solve: Solve; index: number; x: number; y: number; value: number };

const puzzleTypes: { id: PuzzleType; label: string }[] = [
  { id: "3x3", label: "3×3 Rubik" },
  { id: "2x2", label: "2×2 Rubik" },
  { id: "4x4", label: "4×4 Rubik" },
  { id: "5x5", label: "5×5 Rubik" },
  { id: "6x6", label: "6×6 Rubik" },
  { id: "7x7", label: "7×7 Rubik" },
  { id: "Pyraminx", label: "Pyraminx" },
  { id: "Megaminx", label: "Megaminx" },
  { id: "Skewb", label: "Skewb" },
  { id: "Square-1", label: "Square-1" },
  { id: "Clock", label: "Clock" },
];

function randomItem<T>(items: T[]) { return items[Math.floor(Math.random() * items.length)]; }
function makeScramble(type: PuzzleType): string {
  if (type === "2x2" || type === "3x3" || ["4x4","5x5","6x6","7x7"].includes(type)) {
    const size = Number(type[0]);
    const faces = type === "2x2" ? ["R","U","F"] : ["R","L","U","D","F","B"];
    const layers = type === "3x3" || type === "2x2" ? [""] : size === 4 ? ["","w"] : ["","w","3w"];
    const result: string[] = [];
    let previousAxis = "";
    const axes: Record<string,string> = {R:"x",L:"x",U:"y",D:"y",F:"z",B:"z"};
    const length = type === "2x2" ? 11 : type === "3x3" ? 20 : size === 4 ? 40 : size === 5 ? 60 : size === 6 ? 80 : 100;
    while (result.length < length) {
      const face = randomItem(faces);
      const axis = axes[face];
      if (axis === previousAxis) continue;
      previousAxis = axis;
      const layer = randomItem(layers);
      const move = layer === "3w" ? "3" + face + "w" : face + layer;
      result.push(move + randomItem(["","'","2"]));
    }
    return result.join(" ");
  }
  if (type === "Pyraminx") {
    const result: string[] = [];
    let previous = "";
    while (result.length < 10) {
      const face = randomItem(["U","L","R","B"]);
      if (face === previous) continue;
      previous = face;
      result.push(face + randomItem(["","'"]));
    }
    const tips = ["u","l","r","b"].filter(() => Math.random() > .45).map(face => face + randomItem(["","'"]));
    return result.concat(tips).join(" ");
  }
  if (type === "Megaminx") {
    const result: string[] = [];
    for (let row = 0; row < 7; row++) {
      for (let i = 0; i < 5; i++) result.push(randomItem(["R++","R--"]) + " " + randomItem(["D++","D--"]));
      result.push("U" + randomItem(["","'"]));
    }
    return result.join(" ");
  }
  if (type === "Skewb") {
    const result: string[] = [];
    let previous = "";
    while (result.length < 11) {
      const face = randomItem(["R","L","U","B"]);
      if (face === previous) continue;
      previous = face;
      result.push(face + randomItem(["","'"]));
    }
    return result.join(" ");
  }
  if (type === "Square-1") {
    const result: string[] = [];
    for (let i = 0; i < 12; i++) {
      const a = Math.floor(Math.random() * 12) - 5;
      const b = Math.floor(Math.random() * 12) - 5;
      result.push("(" + a + "," + b + ")", "/");
    }
    return result.join(" ");
  }
  const turns = ["UR","DR","DL","UL","U","R","D","L","ALL"];
  const result = Array.from({length:14}, () => randomItem(turns) + randomItem(["+","-","2"]));
  result.splice(7, 0, "y2");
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
function speedBandClass(ms: number | null | undefined) {
  if(ms==null)return "sub-unranked";
  const seconds=ms/1000;
  if(seconds<10)return "sub-10";
  if(seconds<15)return "sub-15";
  if(seconds<20)return "sub-20";
  if(seconds<25)return "sub-25";
  if(seconds<30)return "sub-30";
  return "sub-30-plus";
}
function speedBandColor(ms:number|null|undefined){
  if(ms==null)return "#aab6c8";
  const seconds=ms/1000;
  if(seconds<10)return "#ef476f";
  if(seconds<15)return "#79a5ff";
  if(seconds<20)return "#69c77b";
  if(seconds<25)return "#f39a32";
  if(seconds<30)return "#e6d34f";
  return "#f4f5f7";
}
function puzzleLabel(type: PuzzleType) { return puzzleTypes.find(item => item.id === type)?.label ?? type; }

export default function AchievementsPage() {
  const supabase=useMemo(()=>createClient(),[]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [userId,setUserId]=useState("");
  const [roleIds,setRoleIds]=useState<string[]>([]);
  const [isApprovedMember,setIsApprovedMember]=useState(false);
  const [solves,setSolves]=useState<Solve[]>([]);
  const [ranking,setRanking]=useState<Ranking[]>([]);
  const [recentHistory,setRecentHistory]=useState<HistoryRow[]>([]);
  const [allHistory,setAllHistory]=useState<HistoryRow[]>([]);
  const [selectedAllMemberId,setSelectedAllMemberId]=useState<string|null>(null);
  const [selectedSolve,setSelectedSolve]=useState<SolveDetail|null>(null);
  const [selectedSolveIds,setSelectedSolveIds]=useState<string[]>([]);
  const [hoveredChartPoint,setHoveredChartPoint]=useState<string|null>(null);
  const [chartContainerWidth,setChartContainerWidth]=useState(0);
  const chartContainerRef=useRef<HTMLDivElement|null>(null);
  const [tab,setTab]=useState<"overview"|"history"|"ranking"|"all">("overview");
  const [historyType,setHistoryType]=useState<PuzzleType>("3x3");
  const [puzzleType,setPuzzleType]=useState<PuzzleType>("3x3");
  const [scramble,setScramble]=useState(() => makeScramble("3x3"));
  const [timerMode,setTimerMode]=useState<TimerMode>("ready");
  const [startedAt,setStartedAt]=useState<number|null>(null);
  const [inspectionStartedAt,setInspectionStartedAt]=useState<number|null>(null);
  const [elapsedMs,setElapsedMs]=useState(0);
  const [inspectionElapsedMs,setInspectionElapsedMs]=useState(0);
  const [penalty,setPenalty]=useState<Penalty>("none");
  const [inspectionEnabled,setInspectionEnabled]=useState(false);
  const [inspectionAutoPenalty,setInspectionAutoPenalty]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [lastSavedSolve,setLastSavedSolve]=useState<Solve|null>(null);
  const [penaltyBusy,setPenaltyBusy]=useState(false);
  const saveLockRef=useRef(false);
  const spaceKeyDownRef=useRef(false);
  const spaceStoppedSolveRef=useRef(false);
  const holdTimeoutRef=useRef<number|null>(null);
  const holdArmedRef=useRef(false);
  const pointerHoldRef=useRef(false);
  const [holdVisual,setHoldVisual]=useState<"idle"|"holding"|"armed">("idle");

  useEffect(()=>{
    const element=chartContainerRef.current;
    if(!element)return;
    const observer=new ResizeObserver(entries=>{
      const width=Math.floor(entries[0]?.contentRect.width??element.clientWidth);
      if(width>0)setChartContainerWidth(width);
    });
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);

  const allowed=isApprovedMember;
  const canViewPersonal=["speedcuber","solving-guide","head-speedcuber","head-solving-guide","leader"].some(role=>roleIds.includes(role));
  const canSeeAll=roleIds.includes("leader")||roleIds.includes("head-speedcuber");
  const canManageAll=canSeeAll;
  const threeByThreeSolves=useMemo(()=>solves.filter(solve=>solve.puzzle_type==="3x3"),[solves]);
  const historySolves=solves.filter(solve=>solve.puzzle_type===historyType);
  const pb=threeByThreeSolves.map(effectiveTime).filter(Number.isFinite).reduce<number|null>((best,value)=>best===null||value<best?value:best,null);
  const ao5=averageOf(threeByThreeSolves.slice(0,5));
  const ao12=averageOf(threeByThreeSolves.slice(0,12));
  const bestAo5=bestAverage(threeByThreeSolves,5);
  const bestAo12=bestAverage(threeByThreeSolves,12);
  const chartSolves=threeByThreeSolves.slice(0,10).reverse();
  const latestSolve=solves[0]??null;
  const chartWidth=Math.max(320,chartContainerWidth||900);
  const chartLeftMargin=chartWidth<500?48:68;
  const chartRightMargin=chartWidth<500?22:42;
  const chartMinValue=chartSolves.reduce((value,solve)=>Number.isFinite(effectiveTime(solve))?Math.min(value,effectiveTime(solve)):value,Number.POSITIVE_INFINITY);
  const chartMaxValue=chartSolves.reduce((value,solve)=>Number.isFinite(effectiveTime(solve))?Math.max(value,effectiveTime(solve)):value,0);
  const chartRawRange=Number.isFinite(chartMinValue)?Math.max(1000,chartMaxValue-chartMinValue):4000;
  const chartTargetStep=chartRawRange/4;
  const chartTickStep=[500,1000,2000,2500,5000,10000,15000,20000,30000,60000].find(step=>step>=chartTargetStep)??60000;
  const chartLower=Number.isFinite(chartMinValue)?Math.max(0,Math.floor(chartMinValue/chartTickStep)*chartTickStep):0;
  const chartUpper=Math.max(chartLower+chartTickStep,Math.ceil(chartMaxValue/chartTickStep)*chartTickStep);
  const chartPlotTop=54;
  const chartPlotBottom=300;
  const chartTicks=Array.from({length:Math.min(8,Math.floor((chartUpper-chartLower)/chartTickStep)+1)},(_,index)=>chartLower+index*chartTickStep);
  const chartPoints=chartSolves.map((solve,index)=>{
    const value=effectiveTime(solve);
    const x=chartSolves.length<=1?chartWidth/2:chartLeftMargin+index*(chartWidth-chartLeftMargin-chartRightMargin)/(chartSolves.length-1);
    const y=solve.penalty==="dnf"?chartPlotTop-8:chartPlotBottom-((value-chartLower)/(chartUpper-chartLower))*(chartPlotBottom-chartPlotTop);
    return {solve,index,x,y,value};
  });
  const chartLineSegments:SolvePoint[][]=[];
  const chartDnfBridges:{from:SolvePoint;to:SolvePoint}[]=[];
  let activeChartSegment:SolvePoint[]=[];
  let previousValidChartPoint:SolvePoint|null=null;
  let crossedDnf=false;
  for(const point of chartPoints){
    if(point.solve.penalty==="dnf"){
      if(activeChartSegment.length>1)chartLineSegments.push(activeChartSegment);
      activeChartSegment=[];
      if(previousValidChartPoint)crossedDnf=true;
      continue;
    }
    if(crossedDnf&&previousValidChartPoint){
      chartDnfBridges.push({from:previousValidChartPoint,to:point});
      crossedDnf=false;
    }
    activeChartSegment.push(point);
    previousValidChartPoint=point;
  }
  if(activeChartSegment.length>1)chartLineSegments.push(activeChartSegment);
  const sortedRanking=[...ranking].sort((a,b)=>(a.current_ao5_ms??Infinity)-(b.current_ao5_ms??Infinity)||(a.best_ao5_ms??Infinity)-(b.best_ao5_ms??Infinity)||(a.personal_best_ms??Infinity)-(b.personal_best_ms??Infinity));
  const allMembers=useMemo(()=>{
    const grouped=new Map<string,{profileId:string;memberName:string;username:string;rows:HistoryRow[]}>();
    for(const row of allHistory){
      const existing=grouped.get(row.profile_id);
      if(existing)existing.rows.push(row);
      else grouped.set(row.profile_id,{profileId:row.profile_id,memberName:row.memberName,username:row.username,rows:[row]});
    }
    return Array.from(grouped.values()).sort((a,b)=>
      a.memberName.localeCompare(b.memberName,"vi",{sensitivity:"base"})||
      a.username.localeCompare(b.username,"vi",{sensitivity:"base"})
    );
  },[allHistory]);
  const selectedAllMember=allMembers.find(member=>member.profileId===selectedAllMemberId)??null;
  const selectedAllMemberRows=selectedAllMember?.rows??[];
  const selectedAllMemberThreeByThree=selectedAllMemberRows.filter(row=>row.puzzle_type==="3x3");
  const selectedAllMemberPb=selectedAllMemberThreeByThree.map(effectiveTime).filter(Number.isFinite).reduce<number|null>((best,value)=>best===null||value<best?value:Math.min(best,value),null);
  const selectedAllMemberAo5=averageOf(selectedAllMemberThreeByThree.slice(0,5));
  const selectedAllMemberBestAo5=bestAverage(selectedAllMemberThreeByThree,5);
  const inspectionRemaining=Math.max(0,15000-inspectionElapsedMs);
  const inspectionPenalty=inspectionElapsedMs>=17000?"dnf":inspectionElapsedMs>=15000?"plus2":"none";

  const loadData=useCallback(async(id:string,allowPersonalHistory:boolean)=>{
    setLoading(true);setError("");
    let ownRows:Solve[]=[];
    if(allowPersonalHistory){
      const {data:historyRows,error:historyError}=await supabase.rpc("get_my_solve_history");
      if(historyError){
        setError("Không tải được lịch sử cá nhân: "+historyError.message);
        const {data:legacyRows,error:legacyError}=await supabase.from("solves")
          .select("id,profile_id,time_ms,penalty,note,scramble,puzzle_type,solved_at")
          .eq("profile_id",id).order("solved_at",{ascending:false}).order("id",{ascending:false});
        if(legacyError)setError("Không tải được lịch sử cá nhân: "+legacyError.message);
        ownRows=(legacyRows??[]) as Solve[];
      }else{
        ownRows=(historyRows??[]) as Solve[];
      }
    }
    setSolves(ownRows);
    const {data:board,error:boardError}=await supabase.rpc("get_achievement_leaderboard",{p_limit:200});
    if(boardError)setError(boardError.message);
    setRanking((board??[]) as Ranking[]);
    const {data:recentRows,error:recentError}=await supabase.from("solves")
      .select("id,profile_id,time_ms,penalty,note,scramble,puzzle_type,solved_at")
      .order("solved_at",{ascending:false}).order("id",{ascending:false}).limit(1000);
    if(recentError){
      setError("Không tải được 5 lượt gần nhất của thành viên: "+recentError.message);
      setRecentHistory([]);
    }else{
      const recentIds=Array.from(new Set((recentRows??[]).map(row=>row.profile_id)));
      const {data:recentProfiles}=recentIds.length
        ?await supabase.from("profiles").select("id,username,display_name").in("id",recentIds)
        :{data:[]};
      const recentLookup=new Map((recentProfiles??[]).map(profile=>[profile.id,{name:profile.display_name,username:profile.username}]));
      const counts=new Map<string,number>();
      const visibleRecent:HistoryRow[]=[];
      for(const row of (recentRows??[]) as Solve[]){
        const count=counts.get(row.profile_id)??0;
        if(count>=5)continue;
        counts.set(row.profile_id,count+1);
        const member=recentLookup.get(row.profile_id);
        visibleRecent.push({...row,memberName:member?.name??"Thành viên",username:member?.username??""});
      }
      setRecentHistory(visibleRecent);
    }
    const {data:prefs,error:prefsError}=await supabase.from("solve_preferences")
      .select("inspection_enabled,inspection_auto_penalty").eq("profile_id",id).maybeSingle();
    if(prefsError)setError(prefsError.message);
    setInspectionEnabled(prefs?.inspection_enabled??false);
    setInspectionAutoPenalty(prefs?.inspection_auto_penalty??true);
    setLoading(false);
  },[supabase]);

  useEffect(()=>{
    let active=true;
    void supabase.auth.getSession().then(async({data})=>{
      if(!active)return;
      const user=data.session?.user;
      if(!user){setLoading(false);return;}
      setUserId(user.id);
      const [{data:roles},{data:profile}] = await Promise.all([
        supabase.from("profile_roles").select("role_id").eq("profile_id",user.id),
        supabase.from("profiles").select("status").eq("id",user.id).maybeSingle(),
      ]);
      if(!active)return;
      const ids=(roles??[]).map(row=>row.role_id);
      setRoleIds(ids);
      const approved=profile?.status==="approved";
      const personal=["speedcuber","solving-guide","head-speedcuber","head-solving-guide","leader"].some(role=>ids.includes(role));
      setIsApprovedMember(approved);
      if(!approved){
        setSolves([]);setRanking([]);setLoading(false);
        return;
      }
      if(!personal)setTab("ranking");
      await loadData(user.id,personal);
    });
    return()=>{active=false;};
  },[supabase,loadData]);

  useEffect(()=>{
    if(timerMode!=="running"||startedAt===null)return;
    const interval=window.setInterval(()=>setElapsedMs(Date.now()-startedAt),20);
    return()=>window.clearInterval(interval);
  },[timerMode,startedAt]);

  useEffect(()=>{
    if(timerMode!=="inspection"||inspectionStartedAt===null)return;
    const tick=()=>{
      const elapsed=Date.now()-inspectionStartedAt;
      setInspectionElapsedMs(elapsed);
      if(inspectionAutoPenalty){
        if(elapsed>=17000)setPenalty("dnf");
        else if(elapsed>=15000)setPenalty("plus2");
      }
    };
    tick();
    const interval=window.setInterval(tick,40);
    return()=>window.clearInterval(interval);
  },[timerMode,inspectionStartedAt,inspectionAutoPenalty]);

  function resetTimer(){
    setTimerMode("ready");setStartedAt(null);setInspectionStartedAt(null);
    setElapsedMs(0);setInspectionElapsedMs(0);setPenalty("none");
  }
  function startInspection(){
    setLastSavedSolve(null);
    resetTimer();
    setTimerMode("inspection");setInspectionStartedAt(Date.now());
  }
  function startSolving(){
    let nextPenalty:Penalty="none";
    if(timerMode==="inspection"&&inspectionStartedAt!==null&&inspectionAutoPenalty){
      const duration=Date.now()-inspectionStartedAt;
      nextPenalty=duration>=17000?"dnf":duration>=15000?"plus2":"none";
      setInspectionElapsedMs(duration);
    }
    setPenalty(nextPenalty);
    setInspectionStartedAt(null);
    setLastSavedSolve(null);
    setTimerMode("running");setStartedAt(Date.now());
  }
  function stopSolving(){
    if(startedAt===null||saveLockRef.current)return;
    const finalTimeMs=Math.max(1,Date.now()-startedAt);
    setElapsedMs(finalTimeMs);
    setStartedAt(null);
    setTimerMode("stopped");
    void saveSolve(finalTimeMs,penalty);
  }
  async function savePreference(nextInspection:boolean,nextAutoPenalty:boolean){
    setInspectionEnabled(nextInspection);setInspectionAutoPenalty(nextAutoPenalty);
    if(!userId)return;
    const {error:saveError}=await supabase.from("solve_preferences").upsert({
      profile_id:userId,inspection_enabled:nextInspection,inspection_auto_penalty:nextAutoPenalty,updated_at:new Date().toISOString(),
    },{onConflict:"profile_id"});
    if(saveError)setError(saveError.message);
  }
  async function saveSolve(timeMs:number,solvePenalty:Penalty){
    if(!userId||timeMs<=0||saveLockRef.current)return;
    saveLockRef.current=true;setBusy(true);setError("");setNotice("");
    try{
      const {data:savedResult,error:insertError}=await supabase.rpc("save_solve",{
        p_time_ms:Math.round(timeMs),p_penalty:solvePenalty,p_note:"",
        p_scramble:scramble,p_puzzle_type:puzzleType,
      });
      const savedSolve=(Array.isArray(savedResult)?savedResult[0]:savedResult) as Solve|null;
      if(insertError){
        setError("Không thể tự lưu lượt giải: "+insertError.message+" Bạn có thể bấm Thử lưu lại.");
      }else if(!savedSolve?.id){
        setError("Máy chủ chưa trả về mã lượt giải. Kết quả vẫn được giữ trên màn hình để thử lưu lại.");
      }else{
        setLastSavedSolve(savedSolve);
        setNotice("Đã tự động ghi nhận lượt "+puzzleLabel(puzzleType)+". Chọn OK, +2 hoặc DNF bên dưới để áp dụng cho chính lượt vừa giải.");
        setHistoryType(puzzleType);
        await loadData(userId,canViewPersonal);
        resetTimer();setScramble(makeScramble(puzzleType));
      }
    }catch(saveError){
      setError("Không thể tự lưu lượt giải: "+(saveError instanceof Error?saveError.message:"Lỗi kết nối")+" Bạn có thể bấm Thử lưu lại.");
    }finally{
      setBusy(false);
      saveLockRef.current=false;
    }
  }

  async function updateLastSolvePenalty(nextPenalty:Penalty){
    const previousSolve=lastSavedSolve;
    if(!previousSolve||penaltyBusy||previousSolve.penalty===nextPenalty)return;
    const revisedSolve={...previousSolve,penalty:nextPenalty};
    // Reflect the selected penalty immediately; revert it if the database rejects the update.
    setLastSavedSolve(revisedSolve);
    setSolves(current=>current.map(row=>row.id===revisedSolve.id?revisedSolve:row));
    setPenaltyBusy(true);setError("");setNotice("");
    try{
      const {data:updated,error:updateError}=await supabase.rpc("set_solve_penalty_v2",{
        p_solve_id:previousSolve.id,
        p_penalty:nextPenalty,
      });
      if(updateError)throw updateError;
      if(updated!==nextPenalty)throw new Error("Máy chủ không xác nhận đúng mức phạt đã chọn (nhận được: "+String(updated)+").");
      setNotice(nextPenalty==="none"?"Đã cập nhật lượt giải về OK.":nextPenalty==="plus2"?"Đã áp dụng +2 giây cho lượt vừa giải.":"Đã đánh dấu lượt vừa giải là DNF.");
      const {data:board,error:boardError}=await supabase.rpc("get_achievement_leaderboard",{p_limit:200});
      if(!boardError)setRanking((board??[]) as Ranking[]);
    }catch(updateError){
      setLastSavedSolve(previousSolve);
      setSolves(current=>current.map(row=>row.id===previousSolve.id?previousSolve:row));
      setError("Không cập nhật được mức phạt: "+(updateError instanceof Error?updateError.message:"Lỗi kết nối"));
      setNotice("");
    }finally{
      setPenaltyBusy(false);
    }
  }

  async function loadFullHistory(){
    if(!canSeeAll)return;
    setBusy(true);setError("");
    const rows:Solve[]=[];
    for(let offset=0;;offset+=500){
      const {data,error:queryError}=await supabase.from("solves")
        .select("id,profile_id,time_ms,penalty,note,scramble,puzzle_type,solved_at")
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

  async function changePuzzleType(next: PuzzleType){
    setPuzzleType(next);setScramble(makeScramble(next));resetTimer();
  }

  async function deleteSolve(solve: SolveDetail){
    const canDelete=solve.profile_id===userId||canManageAll;
    if(!canDelete)return;
    const label=puzzleLabel(solve.puzzle_type);
    if(!window.confirm("Xóa thành tích "+label+" này? Kết quả sẽ bị xóa khỏi lịch sử và được tính lại trên biểu đồ/bảng xếp hạng. Thao tác này không thể hoàn tác."))return;
    setBusy(true);setError("");setNotice("");
    const {data:deleted,error:deleteError}=await supabase.rpc("delete_solve",{p_solve_id:solve.id});
    if(deleteError)setError("Không thể xóa thành tích: "+deleteError.message);
    else if(deleted!==true)setError("Không tìm thấy lượt giải cần xóa.");
    else{
      setSelectedSolve(null);
      setNotice("Đã xóa thành tích. Lịch sử, biểu đồ và bảng xếp hạng đã được cập nhật.");
      await loadData(userId,canViewPersonal);
      if(tab==="all")await loadFullHistory();
    }
    setBusy(false);
  }

  async function deleteSelectedSolves(rows:Solve[]){
    const selected=rows.filter(row=>selectedSolveIds.includes(row.id));
    if(!selected.length||busy)return;
    if(selected.some(row=>row.profile_id!==userId&&!canManageAll)){
      setError("Bạn không có quyền xóa một hoặc nhiều lượt đã chọn.");
      return;
    }
    if(!window.confirm("Xóa vĩnh viễn "+selected.length+" lượt giải đã chọn? Lịch sử, biểu đồ và bảng xếp hạng sẽ được tính lại. Thao tác này không thể hoàn tác."))return;
    setBusy(true);setError("");setNotice("");
    let deletedCount=0;
    let failure="";
    for(const row of selected){
      const {data:deleted,error:deleteError}=await supabase.rpc("delete_solve",{p_solve_id:row.id});
      if(deleteError||deleted!==true){
        failure=deleteError?.message??"Máy chủ không xác nhận xóa một lượt giải.";
        break;
      }
      deletedCount++;
    }
    setSelectedSolveIds([]);
    if(failure)setError("Đã xóa "+deletedCount+"/"+selected.length+" lượt. Lỗi: "+failure);
    else setNotice("Đã xóa thành công "+deletedCount+" lượt giải.");
    await loadData(userId,canViewPersonal);
    if(tab==="all")await loadFullHistory();
    setBusy(false);
  }

  function toggleSolveSelection(id:string){
    setSelectedSolveIds(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
  }

  function beginTimerHold(){
    if(holdTimeoutRef.current!==null)window.clearTimeout(holdTimeoutRef.current);
    holdArmedRef.current=false;
    setHoldVisual("holding");
    holdTimeoutRef.current=window.setTimeout(()=>{
      holdArmedRef.current=true;
      setHoldVisual("armed");
    },1000);
  }
  function cancelTimerHold(){
    if(holdTimeoutRef.current!==null)window.clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current=null;
    holdArmedRef.current=false;
    setHoldVisual("idle");
  }
  function finishTimerHold(){
    if(holdTimeoutRef.current!==null)window.clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current=null;
    const armed=holdArmedRef.current;
    holdArmedRef.current=false;
    setHoldVisual("idle");
    if(!armed||!allowed||!userId||loading||busy||penaltyBusy)return;
    if(timerMode==="ready"){
      if(inspectionEnabled)startInspection();
      else startSolving();
    }else if(timerMode==="inspection"){
      startSolving();
    }
  }
  function handleTimerPointerDown(event:ReactPointerEvent<HTMLDivElement>){
    if(event.pointerType!=="touch"&&event.pointerType!=="pen")return;
    if(!allowed||!userId||loading||busy||penaltyBusy)return;
    event.preventDefault();
    pointerHoldRef.current=true;
    if(timerMode==="running"){stopSolving();return;}
    if(timerMode==="ready"||timerMode==="inspection")beginTimerHold();
  }
  function handleTimerPointerUp(event:ReactPointerEvent<HTMLDivElement>){
    if(!pointerHoldRef.current)return;
    event.preventDefault();
    pointerHoldRef.current=false;
    if(timerMode==="running")return;
    finishTimerHold();
  }
  useEffect(()=>{
    const isEditableTarget=(target:EventTarget|null)=>{
      return target instanceof HTMLElement
        && !!target.closest("input,textarea,select,[contenteditable='true'],[role='textbox']");
    };
    const isTimerExcludedArea=(target:EventTarget|null)=>{
      return target instanceof HTMLElement && !!target.closest(
        ".achievement-tabs,.timer-last-solve-actions,.timer-settings,.history-puzzle-tabs,"+
        ".solve-detail-modal,.all-history-member-grid,.all-history-member-detail,"+
        ".achievement-recent-list,.achievement-table"
      );
    };
    const handleSpaceDown=(event:KeyboardEvent)=>{
      if(event.code!=="Space"||event.altKey||event.ctrlKey||event.metaKey)return;
      if(isEditableTarget(event.target))return;
      // Cancel Space's native page-scroll behavior even when focus is outside
      // the timer. Keep native button behavior available in excluded controls.
      if(isTimerExcludedArea(event.target))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(event.repeat)return;
      if(!allowed||!userId||loading||busy||penaltyBusy)return;
      spaceKeyDownRef.current=true;
      spaceStoppedSolveRef.current=false;
      if(timerMode==="running"){
        spaceStoppedSolveRef.current=true;
        stopSolving();
      }else if(timerMode==="ready"||timerMode==="inspection"){
        beginTimerHold();
      }
    };
    const handleSpaceUp=(event:KeyboardEvent)=>{
      if(event.code!=="Space"||!spaceKeyDownRef.current)return;
      if(isEditableTarget(event.target))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      spaceKeyDownRef.current=false;
      if(spaceStoppedSolveRef.current){
        spaceStoppedSolveRef.current=false;
        return;
      }
      finishTimerHold();
    };
    window.addEventListener("keydown",handleSpaceDown,true);
    window.addEventListener("keyup",handleSpaceUp,true);
    return()=>{
      window.removeEventListener("keydown",handleSpaceDown,true);
      window.removeEventListener("keyup",handleSpaceUp,true);
      spaceKeyDownRef.current=false;
      spaceStoppedSolveRef.current=false;
      if(holdTimeoutRef.current!==null)window.clearTimeout(holdTimeoutRef.current);
    };
  },[allowed,userId,loading,busy,penaltyBusy,timerMode,inspectionEnabled,inspectionStartedAt,inspectionAutoPenalty,startedAt,penalty]);
  return (
    <main className="section-page achievements-page">
      <div className="section-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Trang chủ</Link>
        <header className="section-heading">
          <span className="leadership-kicker">THE SCRAMBLED · PERFORMANCE</span>
          <h1>Thành tích &amp; Bảng xếp hạng</h1>
          <p>Mỗi loại Rubik có đồng hồ, scramble và lịch sử riêng. PB, Ao5, Ao12 và bảng xếp hạng chỉ tính lượt 3×3; màu Sub phản ánh Ao5 của 5 lượt 3×3 gần nhất.</p>
        </header>
        {!userId ? <section className="panel achievements-empty"><Trophy size={32}/><h2>Đăng nhập để theo dõi thành tích</h2><p>Đăng nhập bằng tài khoản thành viên đã được phê duyệt để theo dõi và ghi nhận thành tích.</p><Link className="primary" href="/login">Đăng nhập</Link></section> :
        !allowed ? <section className="panel achievements-empty"><Trophy size={32}/><h2>Tài khoản chưa được phê duyệt</h2><p>Tài khoản cần được Leader phê duyệt trước khi sử dụng đồng hồ, xem lịch sử và bảng xếp hạng.</p><Link className="secondary" href="/account">Mở Tài khoản</Link></section> :
        <>
          {error&&<div className="auth-error">{error}</div>}
          {notice&&<div className="auth-success"><CheckCircle2 size={17}/>{notice}</div>}
          <section className="panel timer-panel">
            <div className="timer-panel-head">
              <div><span className="leadership-label">PERSONAL TIMER</span><h2><Timer size={22}/> Đồng hồ luyện tập</h2></div>
              <button className="secondary" onClick={()=>{resetTimer();setScramble(makeScramble(puzzleType));}} disabled={timerMode==="running"||timerMode==="inspection"}><RefreshCw size={15}/> Scramble mới</button>
            </div>
            <div className="puzzle-select-row">
              <label>Loại Rubik
                <select value={puzzleType} disabled={timerMode==="running"||timerMode==="inspection"} onChange={event=>void changePuzzleType(event.target.value as PuzzleType)}>
                  {puzzleTypes.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
              <span className="puzzle-type-note">{puzzleType==="3x3"?"Được tính vào biểu đồ và bảng xếp hạng 3×3":"Được lưu riêng, không tính vào bảng xếp hạng 3×3"}</span>
            </div>
            <div className="scramble-box"><small>{puzzleLabel(puzzleType).toUpperCase()} · SCRAMBLE</small><p>{scramble}</p></div>

            <div
              className={"timer-touch-surface hold-"+holdVisual+(timerMode==="running"?" is-running":"")}
              onPointerDown={handleTimerPointerDown}
              onPointerUp={handleTimerPointerUp}
              onPointerCancel={()=>{pointerHoldRef.current=false;cancelTimerHold();}}
              onContextMenu={event=>event.preventDefault()}
              role="button"
              aria-label={timerMode==="running"?"Chạm để dừng đồng hồ":"Giữ 1 giây rồi thả để bắt đầu đồng hồ"}
            >
              {timerMode==="inspection"?
                <div className={"inspection-countdown"+(inspectionElapsedMs>=17000?" dnf":inspectionElapsedMs>=15000?" plus2":"")}>
                  <small>INSPECTION · 15 GIÂY</small>
                  <strong>{inspectionElapsedMs>=17000?"DNF":inspectionElapsedMs>=15000?"+2":Math.ceil(inspectionRemaining/1000)}</strong>
                  <span>{inspectionElapsedMs>=17000?"Đã quá 17 giây · DNF tự động":inspectionElapsedMs>=15000?"Đã quá 15 giây · +2 tự động":"Giữ 1,5 giây rồi thả để bắt đầu giải"}</span>
                </div>:
                <div className="timer-digits">{formatClock(elapsedMs)}</div>}
              {timerMode!=="running"&&timerMode!=="stopped"&&holdVisual!=="idle"&&
                <div className="timer-hold-status">{holdVisual==="armed"?"ĐÃ SẴN SÀNG · THẢ TAY ĐỂ BẮT ĐẦU":"GIỮ 1 GIÂY ĐỂ SẴN SÀNG"}</div>}
            </div>
            <div className="timer-controls">
              {timerMode==="running"?
                <button className="primary timer-main-action stop" onClick={stopSolving}><Pause size={19}/> Dừng lượt giải</button>:
                timerMode==="inspection"?
                <button className="primary timer-main-action" onClick={startSolving}><Play size={19}/> Bắt đầu giải {inspectionAutoPenalty&&penalty==="plus2"? "(+2)":inspectionAutoPenalty&&penalty==="dnf"?"(DNF)":""}</button>:
                timerMode==="stopped"?
                <button className="primary timer-main-action" disabled>{busy?"Đang tự lưu kết quả...":"Đã dừng lượt giải"}</button>:
                <button className="primary timer-main-action" onClick={()=>inspectionEnabled?startInspection():startSolving()}>
                  {inspectionEnabled?<><Clock3 size={19}/> Inspection</>:<><Play size={19}/> Bắt đầu</>}
                </button>}
              {timerMode==="ready"&&inspectionEnabled&&<button className="secondary" onClick={startSolving}><Play size={16}/> Bỏ qua Inspection</button>}
              {timerMode!=="running"&&timerMode!=="inspection"&&<button className="secondary" onClick={resetTimer}>Đặt lại</button>}
              {timerMode==="inspection"&&<button className="secondary" onClick={resetTimer}>Hủy Inspection</button>}
            </div>
            <details className="timer-settings">
              <summary><Settings2 size={16}/> Cài đặt đồng hồ cá nhân</summary>
              <label className="timer-setting-row">
                <span><strong>Bật Inspection 15 giây</strong><small>Thêm bước kiểm tra trước khi bắt đầu lượt giải.</small></span>
                <input type="checkbox" checked={inspectionEnabled} disabled={timerMode==="inspection"||timerMode==="running"} onChange={event=>void savePreference(event.target.checked,inspectionAutoPenalty)}/>
              </label>
              <label className="timer-setting-row">
                <span><strong>Tự động áp dụng phạt</strong><small>Trên 15 giây: +2. Trên 17 giây: DNF.</small></span>
                <input type="checkbox" checked={inspectionAutoPenalty} disabled={!inspectionEnabled||timerMode==="inspection"||timerMode==="running"} onChange={event=>void savePreference(inspectionEnabled,event.target.checked)}/>
              </label>
            </details>
            {timerMode==="ready"&&<p className="timer-keyboard-hint">Giữ Space 1,5 giây đến khi số chuyển xanh rồi thả để bắt đầu · Nhấn Space để dừng.</p>}
            {timerMode==="stopped"&&!busy&&error&&<div className="save-solve-panel">
              <span>Chưa lưu được kết quả. Thời gian vẫn đang được giữ lại.</span>
              <button className="primary" onClick={()=>void saveSolve(elapsedMs,penalty)}><RefreshCw size={16}/> Thử lưu lại</button>
            </div>}
            {lastSavedSolve&&timerMode!=="running"&&timerMode!=="inspection"&&<div className="timer-last-solve">
              <div className="timer-last-solve-result">
                <small>LƯỢT VỪA GHI NHẬN · {puzzleLabel(lastSavedSolve.puzzle_type).toUpperCase()}</small>
                <strong>{lastSavedSolve.penalty==="dnf"?"DNF":formatTime(effectiveTime(lastSavedSolve))}</strong>
                {lastSavedSolve.penalty==="plus2"&&<span className="solve-penalty-badge">+2</span>}
                <span>{new Date(lastSavedSolve.solved_at).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",second:"2-digit"})} · Đã lưu tự động</span>
              </div>
              <div className="timer-last-solve-actions">
                <span>Áp dụng cho lượt vừa giải</span>
                <div className="penalty-selector" aria-label="Điều chỉnh kết quả lượt vừa giải">
                  <button type="button" aria-pressed={lastSavedSolve.penalty==="none"} title="Không áp dụng phạt" className={lastSavedSolve.penalty==="none"?"selected":""} onClick={event=>{event.preventDefault();event.stopPropagation();void updateLastSolvePenalty("none");}} disabled={penaltyBusy}>OK</button>
                  <button type="button" aria-pressed={lastSavedSolve.penalty==="plus2"} title="Cộng 2 giây" className={lastSavedSolve.penalty==="plus2"?"selected":""} onClick={event=>{event.preventDefault();event.stopPropagation();void updateLastSolvePenalty("plus2");}} disabled={penaltyBusy}>+2</button>
                  <button type="button" aria-pressed={lastSavedSolve.penalty==="dnf"} title="Đánh dấu lượt giải là DNF" className={lastSavedSolve.penalty==="dnf"?"selected":""} onClick={event=>{event.preventDefault();event.stopPropagation();void updateLastSolvePenalty("dnf");}} disabled={penaltyBusy}>{penaltyBusy?"…":"DNF"}</button>
                </div>
              </div>
            </div>}
          </section>

          <nav className="achievement-tabs">
            {canViewPersonal&&<button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")}><BarChart3 size={16}/> Tổng quan 3×3</button>}
            {canViewPersonal&&<button className={tab==="history"?"active":""} onClick={()=>setTab("history")}><History size={16}/> Lịch sử đã giải</button>}
            <button className={tab==="ranking"?"active":""} onClick={()=>setTab("ranking")}><Trophy size={16}/> Bảng xếp hạng 3×3</button>
            {canSeeAll&&<button className={tab==="all"?"active":""} onClick={()=>{setTab("all");if(allHistory.length===0)void loadFullHistory();}}><Crown size={16}/> Toàn bộ lịch sử</button>}
          </nav>

          {loading?<div className="panel section-loading"><LoaderCircle className="auth-spin"/> Đang tải dữ liệu thành tích...</div>:
          tab==="overview"?<div className="achievement-overview">
            <div className="achievement-stat-grid">
              <article className="panel achievement-stat"><small>PERSONAL BEST · 3×3</small><strong>{formatTime(pb)}</strong><span>Lượt giải đơn nhanh nhất</span></article>
              <article className="panel achievement-stat"><small>AO5 HIỆN TẠI · 3×3</small><strong>{formatTime(ao5)}</strong><span>{threeByThreeSolves.length>=5?"5 lượt 3×3 gần nhất":"Cần ít nhất 5 lượt 3×3"}</span></article>
              <article className="panel achievement-stat"><small>AO12 HIỆN TẠI · 3×3</small><strong>{formatTime(ao12)}</strong><span>{threeByThreeSolves.length>=12?"12 lượt 3×3 gần nhất":"Cần ít nhất 12 lượt 3×3"}</span></article>
              <article className="panel achievement-stat latest-solve-stat"><small>LƯỢT GIẢI MỚI NHẤT</small><strong>{latestSolve?(latestSolve.penalty==="dnf"?"DNF":formatTime(effectiveTime(latestSolve))):"—"}</strong><span>{latestSolve?puzzleLabel(latestSolve.puzzle_type)+" · "+new Date(latestSolve.solved_at).toLocaleString("vi-VN"):"Chưa có lượt giải nào"}</span><em>{latestSolve?"Ghi chú: "+(latestSolve.note?.trim()||"Không có ghi chú")+" · "+(latestSolve.puzzle_type==="3x3"?"Được tính vào thống kê 3×3":"Lưu riêng, không tính vào BXH 3×3"):"Lượt giải ở mọi loại Rubik sẽ được ghi nhận tại đây."}</em></article>
            </div>
            <div className="panel achievement-chart-panel">
              <div className="achievement-panel-title"><div><span className="leadership-label">FULL 3×3 HISTORY</span><h2>Biểu đồ 10 lượt giải gần nhất</h2><p className="muted">Chỉ hiển thị thời gian của 10 lượt 3×3 gần nhất; các lượt cũ hơn không hiện trên biểu đồ.</p></div><span className="muted">Thấp hơn là tốt hơn</span></div>
              {chartSolves.length===0?<div className="achievement-chart-empty">Chưa có dữ liệu 3×3. Hãy lưu lượt giải đầu tiên để bắt đầu biểu đồ.</div>:
                <div ref={chartContainerRef} className="achievement-chart-scroll line-chart-scroll">
                  <svg className="line-history-chart" width={chartWidth} height="360" viewBox={"0 0 "+chartWidth+" 360"} role="img" aria-label="Biểu đồ 10 lượt giải 3×3 gần nhất; chọn một điểm để xem chi tiết">
                    {chartTicks.map(value=>{
                      const y=chartPlotBottom-((value-chartLower)/(chartUpper-chartLower))*(chartPlotBottom-chartPlotTop);
                      return <g key={value}><line x1="54" y1={y} x2={chartWidth-30} y2={y} stroke="#344258" strokeWidth="1" strokeDasharray="4 6"/><text x="48" y={y+4} textAnchor="end" fill="#a9b8ce" fontSize="11">{(value/1000).toFixed(value%1000===0?0:1)}s</text></g>;
                    })}
                    {chartLineSegments.map((segment,index)=><polyline key={"segment-"+index} points={segment.map(point=>point.x+","+point.y).join(" ")} fill="none" stroke="#8daaff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none"/>)}
                    {chartDnfBridges.map((bridge,index)=><line key={"dnf-bridge-"+index} x1={bridge.from.x} y1={bridge.from.y} x2={bridge.to.x} y2={bridge.to.y} stroke="#8daaff" strokeWidth="2.5" strokeDasharray="7 7" strokeLinecap="round" opacity=".85" pointerEvents="none"/>)}
                    {chartPoints.map(point=><g key={point.solve.id} className="history-chart-point" role="button" tabIndex={0} aria-label={"Lượt giải "+(point.solve.penalty==="dnf"?"DNF":formatTime(point.value))+". Chọn để xem chi tiết."} onMouseEnter={()=>setHoveredChartPoint(point.solve.id)} onMouseLeave={()=>setHoveredChartPoint(null)} onFocus={()=>setHoveredChartPoint(point.solve.id)} onBlur={()=>setHoveredChartPoint(null)} onClick={()=>setSelectedSolve(point.solve)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedSolve(point.solve);}}}>
                      <title>{[
                        point.solve.penalty==="dnf"?"DNF":formatTime(point.value),
                        new Date(point.solve.solved_at).toLocaleString("vi-VN"),
                        "Nhấn để xem scramble và thông tin lượt giải",
                        point.solve.penalty==="plus2"?"+2 giây":point.solve.penalty==="dnf"?"DNF":"OK",
                      ].join(" · ")}</title>
                      <circle cx={point.x} cy={point.y} r="15" fill="transparent"/>
                      <circle cx={point.x} cy={point.y} r="7" fill={point.solve.penalty==="dnf"?"#df6875":"#a8bdff"} stroke="#121a29" strokeWidth="2"/>
                      {hoveredChartPoint===point.solve.id&&<g className="chart-hover-tooltip" pointerEvents="none">
                        <rect x={Math.max(4,Math.min(chartWidth-112,point.x-52))} y={Math.max(4,point.y-36)} width="108" height="25" rx="7"/>
                        <text x={Math.max(58,Math.min(chartWidth-58,point.x+2))} y={Math.max(21,point.y-19)} textAnchor="middle">{point.solve.penalty==="dnf"?"DNF":formatTime(point.value)+(point.solve.penalty==="plus2"?" (+2)":"")}</text>
                      </g>}
                    </g>)}
                  </svg>
                </div>}
            </div>

            <div className="panel achievement-best-panel"><div><h2>Kỷ lục trung bình 3×3</h2><p className="muted">Best Ao5/Ao12 trên tất cả nhóm lượt giải 3×3 đã lưu</p></div><div className="achievement-best-values"><span><small>Best Ao5</small><strong>{formatTime(bestAo5)}</strong></span><span><small>Best Ao12</small><strong>{formatTime(bestAo12)}</strong></span></div></div>
          </div>:
          tab==="history"?<section className="panel achievement-history-panel">
            <div className="achievement-panel-title"><div><span className="leadership-label">PUZZLE-SPECIFIC HISTORY</span><h2>Lịch sử đã giải</h2><p className="muted">Mỗi loại Rubik có danh sách riêng. Chọn một kết quả để xem scramble, hoặc xóa riêng lượt giải.</p></div></div>
            <div className="history-puzzle-tabs">{puzzleTypes.map(item=><button className={historyType===item.id?"active":""} key={item.id} onClick={()=>setHistoryType(item.id)}>{item.label}</button>)}</div>
            <div className="achievement-panel-title"><strong>{puzzleLabel(historyType)}</strong><span className="club-count">{historySolves.length} lượt</span></div>
            {historySolves.length===0?<div className="achievement-chart-empty">Chưa có lượt {puzzleLabel(historyType)} nào được lưu.</div>:<>
              <div className="bulk-solve-toolbar">
                <label><input type="checkbox" checked={historySolves.length>0&&historySolves.every(row=>selectedSolveIds.includes(row.id))} onChange={event=>setSelectedSolveIds(current=>event.target.checked?Array.from(new Set([...current,...historySolves.map(row=>row.id)])):current.filter(id=>!historySolves.some(row=>row.id===id)))} /> Chọn tất cả ({historySolves.length})</label>
                <span>{historySolves.filter(row=>selectedSolveIds.includes(row.id)).length} đã chọn</span>
                <button type="button" className="bulk-delete-button" onClick={()=>void deleteSelectedSolves(historySolves)} disabled={busy||!historySolves.some(row=>selectedSolveIds.includes(row.id))}><Trash2 size={15}/> Xóa đã chọn</button>
              </div>
              <div className="achievement-recent-list">{historySolves.map((row,index)=><div className="achievement-recent-row" key={row.id}>
                <label className="achievement-recent-select" aria-label={"Chọn lượt giải "+(index+1)}><input type="checkbox" checked={selectedSolveIds.includes(row.id)} onChange={()=>toggleSolveSelection(row.id)}/></label>
                <button type="button" className="achievement-recent-open" onClick={()=>setSelectedSolve(row)}>
                  <span className="achievement-recent-index">{historySolves.length-index}</span>
                  <span className="achievement-recent-main"><strong>{puzzleLabel(row.puzzle_type)}</strong><small>{new Date(row.solved_at).toLocaleString("vi-VN")} · {row.note?.trim()||"Không có ghi chú"}</small></span>
                  <span className="achievement-recent-result"><strong className="achievement-recent-time">{row.penalty==="dnf"?"DNF":formatTime(effectiveTime(row))}</strong>{row.penalty==="plus2"&&<small className="solve-penalty-badge">+2</small>}</span>
                  <span className="achievement-recent-detail">Chi tiết →</span>
                </button>
                <button type="button" className="achievement-recent-delete" title="Xóa thành tích này" aria-label={"Xóa thành tích "+(index+1)} onClick={()=>void deleteSolve(row)} disabled={busy}><Trash2 size={16}/></button>
              </div>)}</div>
            </>}
          </section>:
          tab==="all"?<section className="panel achievement-history-panel">
            <div className="achievement-panel-title"><div><span className="leadership-label">ADMIN HISTORY</span><h2>Lịch sử giải toàn bộ thành viên</h2><p className="muted">Chọn tên thành viên để mở bảng thành tích và lịch sử riêng. Danh sách được sắp xếp theo tên.</p></div><span className="club-count">{allMembers.length} thành viên · {allHistory.length} lượt</span></div>
            {busy&&<p className="muted">Đang tải lịch sử...</p>}
            {allHistory.length===0?<div className="achievement-chart-empty">Chưa có dữ liệu lịch sử.</div>:
              selectedAllMember?<div className="all-history-member-detail">
                <div className="all-history-member-heading">
                  <button type="button" className="secondary" onClick={()=>setSelectedAllMemberId(null)}><ArrowLeft size={15}/> Danh sách thành viên</button>
                  <div><span className="leadership-label">MEMBER PERFORMANCE</span><h3>{selectedAllMember.memberName}</h3><small>@{selectedAllMember.username||"chưa có username"}</small></div>
                  {selectedAllMemberAo5!==null&&<span className={"speed-band "+speedBandClass(selectedAllMemberAo5)} style={{color:speedBandColor(selectedAllMemberAo5)}}>{speedBand(selectedAllMemberAo5)}</span>}
                </div>
                <div className="achievement-stat-grid all-history-stat-grid">
                  <article className="panel achievement-stat"><small>TỔNG LƯỢT GIẢI</small><strong>{selectedAllMemberRows.length}</strong><span>Tất cả loại Rubik</span></article>
                  <article className="panel achievement-stat"><small>LƯỢT 3×3</small><strong>{selectedAllMemberThreeByThree.length}</strong><span>Dữ liệu tính thành tích</span></article>
                  <article className="panel achievement-stat"><small>PERSONAL BEST · 3×3</small><strong>{formatTime(selectedAllMemberPb)}</strong><span>Lượt đơn nhanh nhất</span></article>
                  <article className="panel achievement-stat"><small>AO5 GẦN NHẤT · 3×3</small><strong>{formatTime(selectedAllMemberAo5)}</strong><span>{selectedAllMemberThreeByThree.length>=5?"5 lượt gần nhất":"Cần ít nhất 5 lượt 3×3"}</span></article>
                  <article className="panel achievement-stat"><small>BEST AO5 · 3×3</small><strong>{formatTime(selectedAllMemberBestAo5)}</strong><span>Kỷ lục trung bình 5 lượt</span></article>
                </div>
                <div className="achievement-panel-title"><strong>Lịch sử của {selectedAllMember.memberName}</strong><span className="club-count">{selectedAllMemberRows.length} lượt giải</span></div>
                <div className="achievement-table-wrap"><table className="achievement-table"><thead><tr><th>Thời gian</th><th>Loại Rubik</th><th>Kết quả</th><th>Phạt</th><th>Chi tiết</th></tr></thead><tbody>{selectedAllMemberRows.map(row=><tr key={row.id}><td>{new Date(row.solved_at).toLocaleString("vi-VN")}</td><td>{puzzleLabel(row.puzzle_type)}</td><td className="time-cell">{row.penalty==="dnf"?"DNF":formatTime(effectiveTime(row))}</td><td>{row.penalty==="plus2"?<span className="solve-penalty-badge">+2</span>:row.penalty==="dnf"?<span className="solve-penalty-badge dnf">DNF</span>:"—"}</td><td><button type="button" className="solve-view-link" onClick={()=>setSelectedSolve(row)}>Xem chi tiết</button></td></tr>)}</tbody></table></div>
              </div>:
              <div className="all-history-member-grid">{allMembers.map(member=>{
                const memberThreeByThree=member.rows.filter(row=>row.puzzle_type==="3x3");
                const memberAo5=averageOf(memberThreeByThree.slice(0,5));
                return <button type="button" className="all-history-member-card" key={member.profileId} onClick={()=>setSelectedAllMemberId(member.profileId)}>
                  <span className="all-history-member-avatar">{(member.memberName||member.username||"?").trim().slice(0,1).toUpperCase()}</span>
                  <span className="all-history-member-name"><strong>{member.memberName}</strong><small>@{member.username||"chưa có username"}</small></span>
                  <span className="all-history-member-count">{member.rows.length} lượt · {memberThreeByThree.length} lượt 3×3</span>
                  <span className="all-history-member-ao5">{memberAo5===null?"Chưa đủ 5 lượt":"Ao5 "+formatTime(memberAo5)}</span>
                  <span className="all-history-member-open">Mở thành tích <span>→</span></span>
                </button>;
              })}</div>}
          </section>:
          <section className="panel achievement-ranking-panel">
            <div className="achievement-panel-title"><div><span className="leadership-label">COMMUNITY RANKING · 3×3 ONLY</span><h2>Bảng xếp hạng Speedcuber</h2><p className="muted">Chỉ lượt 3×3 được tính. Thứ hạng và màu Sub đều được xác định theo Ao5 của 5 lượt 3×3 gần nhất (Ao5 thấp hơn xếp trên). Lượt +2 đã cộng phạt; DNF được xử lý theo quy tắc Ao5. Trung bình tất cả lượt, Ao12 và PB chỉ hiển thị để tham khảo.</p><div className="ranking-sub-legend"><span className="sub-10">● Sub 10</span><span className="sub-15">● Sub 15</span><span className="sub-20">● Sub 20</span><span className="sub-25">● Sub 25</span><span className="sub-30">● Sub 30</span><span className="sub-30-plus">● 30s+</span></div></div><span className="club-count">{sortedRanking.length} thành viên</span></div>
            {sortedRanking.length===0?<div className="achievement-chart-empty">Chưa có lượt giải 3×3 nào được ghi nhận. Bảng xếp hạng sẽ tự cập nhật khi thành viên lưu kết quả đầu tiên.</div>:
              <div className="achievement-table-wrap"><table className="achievement-table ranking-table"><thead><tr><th>#</th><th>Thành viên</th><th>Gen</th><th>Số lượt 3×3</th><th>Trung bình tất cả</th><th>Ao5 hiện tại · Xếp hạng</th><th>Ao12 hiện tại</th><th>PB</th><th>Sub</th></tr></thead><tbody>{sortedRanking.map((row,index)=><tr key={row.profile_id}><td><span className={"rank-number rank-"+(index+1)}>{index+1}</span></td><td><strong className={"ranking-member-name "+speedBandClass(row.current_ao5_ms)} style={{color:speedBandColor(row.current_ao5_ms)}}>{row.display_name}</strong><small>@{row.username}</small></td><td>{row.gen_names||"—"}</td><td>{row.solve_count}</td><td className="time-cell"><strong style={{color:speedBandColor(row.current_ao5_ms)}}>{formatTime(row.average_solve_ms)}</strong></td><td className="time-cell">{formatTime(row.current_ao5_ms)}</td><td>{formatTime(row.current_ao12_ms)}</td><td>{formatTime(row.personal_best_ms)}</td><td><span className={"speed-band "+speedBandClass(row.current_ao5_ms)} style={{color:speedBandColor(row.current_ao5_ms)}}>{speedBand(row.current_ao5_ms)}</span></td></tr>)}</tbody></table></div>}
            {recentHistory.length>0&&<div className="recent-solves-panel"><div className="achievement-panel-title"><div><h3>5 lượt giải gần nhất của mỗi thành viên</h3><p className="muted">Chỉ hiển thị tối đa 5 lượt mới nhất/người.</p></div></div><div className="achievement-table-wrap"><table className="achievement-table"><thead><tr><th>Thành viên</th><th>Loại Rubik</th><th>Kết quả</th><th>Ngày giờ</th><th></th></tr></thead><tbody>{recentHistory.map(row=><tr key={row.id}><td><strong>{row.memberName}</strong><small>@{row.username}</small></td><td>{puzzleLabel(row.puzzle_type)}</td><td>{row.penalty==="dnf"?"DNF":formatTime(effectiveTime(row))}</td><td>{new Date(row.solved_at).toLocaleString("vi-VN")}</td><td><button type="button" className="solve-view-link" onClick={()=>setSelectedSolve({...row,memberName:row.memberName,username:row.username})}>Xem</button></td></tr>)}</tbody></table></div></div>}
          </section>}
        </>}
      </div>
      {selectedSolve&&<div className="solve-detail-backdrop" role="presentation" onClick={()=>setSelectedSolve(null)}>
        <section className="panel solve-detail-modal" role="dialog" aria-modal="true" aria-labelledby="solve-detail-title" onClick={event=>event.stopPropagation()}>
          <div className="solve-detail-heading"><div><span className="leadership-label">SOLVE RECORD</span><h2 id="solve-detail-title">Chi tiết thành tích</h2><p>{selectedSolve.memberName??"Thành tích cá nhân"}{selectedSolve.username?" · @"+selectedSolve.username:""}</p></div><button className="secondary solve-detail-close" onClick={()=>setSelectedSolve(null)}>Đóng</button></div>
          <div className="solve-detail-stats">
            <div><small>LOẠI RUBIK</small><strong>{puzzleLabel(selectedSolve.puzzle_type)}</strong></div>
            <div><small>KẾT QUẢ</small><strong>{selectedSolve.penalty==="dnf"?"DNF":formatTime(effectiveTime(selectedSolve))}</strong></div>
            <div><small>THỜI GIAN THÔ</small><strong>{formatTime(selectedSolve.time_ms)}</strong></div>
            <div><small>PHẠT</small><strong>{selectedSolve.penalty==="plus2"?"+2 giây":selectedSolve.penalty==="dnf"?"DNF":"Không"}</strong></div>
          </div>
          <p className="solve-detail-date">Thời điểm: {new Date(selectedSolve.solved_at).toLocaleString("vi-VN")}</p>
          <div className="solve-detail-scramble"><div><strong>Scramble đã dùng</strong><button className="solve-copy-button" onClick={()=>void navigator.clipboard?.writeText(selectedSolve.scramble)}>Sao chép</button></div><code>{selectedSolve.scramble||"Không có scramble được lưu"}</code></div>
          {selectedSolve.note&&<div className="solve-detail-note"><strong>Ghi chú</strong><p>{selectedSolve.note}</p></div>}
          {(selectedSolve.profile_id===userId||canManageAll)&&<div className="solve-detail-actions"><p>Xóa thành tích này sẽ cập nhật lại biểu đồ và bảng xếp hạng liên quan.</p><button className="solve-delete-button" onClick={()=>void deleteSolve(selectedSolve)} disabled={busy}><Trash2 size={16}/> Xóa thành tích</button></div>}
        </section>
      </div>}
    </main>
  );
}
