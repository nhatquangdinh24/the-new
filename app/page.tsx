 "use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Timer, MessagesSquare, Users, Bell, Shuffle, RotateCcw } from "lucide-react";
import { createClient } from "../lib/supabase";

const methods = [
  {name:"Layer by Layer",sub:"Từng tầng một",level:"Cơ bản",steps:["Dấu cộng trắng","Góc tầng 1","Cạnh tầng 2","Hoàn thiện tầng 3"]},
  {name:"CFOP",sub:"Fridrich – chuẩn speedcubing",level:"Trung cấp",steps:["Cross","F2L","OLL","PLL"]},
  {name:"Roux",sub:"Xây khối, ít bước xoay",level:"Nâng cao",steps:["First Block","Second Block","CMLL","LSE"]},
  {name:"ZZ",sub:"Định hướng cạnh trước",level:"Nâng cao",steps:["EOLine","F2L","Last Layer"]},
];
const cubeFaces = ["top", "front", "right", "back", "left", "bottom"];
// Theo đúng góc nhìn của mẫu: mặt trên trắng, mặt trước xanh dương, mặt phải cam.
const solvedColors = ["#f8fafc", "#2563eb", "#f97316", "#16a34a", "#dc2626", "#facc15"];
function makeSolvedCube(){ return solvedColors.map(color=>Array(9).fill(color)); }
function makeScrambledCube(){
  // Giữ màu tâm cố định như một khối 3x3 thật; xáo trộn các sticker còn lại.
  return solvedColors.map((center)=>{
    const stickers = Array.from({length:8},()=>solvedColors[Math.floor(Math.random()*solvedColors.length)]);
    stickers.splice(4,0,center);
    return stickers;
  });
}
function Cube({scrambled,colors,rotation,onRotationChange}:{scrambled:boolean;colors:string[][];rotation:{x:number;y:number};onRotationChange:(next:{x:number;y:number})=>void}) {
  const drag=useRef<{pointerId:number;x:number;y:number;startX:number;startY:number}|null>(null);
  function startDrag(event:React.PointerEvent<HTMLDivElement>){
    if(event.button!==0)return;
    drag.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,startX:rotation.x,startY:rotation.y};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event:React.PointerEvent<HTMLDivElement>){
    const active=drag.current;
    if(!active||active.pointerId!==event.pointerId)return;
    const dx=event.clientX-active.x;
    const dy=event.clientY-active.y;
    onRotationChange({x:Math.max(-82,Math.min(82,active.startX+dy*.65)),y:active.startY+dx*.65});
  }
  function stopDrag(event:React.PointerEvent<HTMLDivElement>){
    if(drag.current?.pointerId===event.pointerId)drag.current=null;
  }
  return <div className={`cube-stage ${scrambled?"scrambled":""}`} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} aria-label="Khối Rubik 3D, kéo để xoay xem các mặt">
    <div className="cube" style={{transform:`rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)`}}>
      {cubeFaces.map((face,index)=><div className={`face ${face}`} key={face}>{colors[index].map((color,i)=><i className={index===0&&i===4?"club-cube-sticker":""} key={i} style={{"--sticker":color} as React.CSSProperties}>{index===0&&i===4?<img src="/club-cube-mark.svg" alt="Logo khối The Scrambled"/>:null}</i>)}</div>)}
    </div>
  </div>;
}
type FormulaPost = {method:string;step:string;title:string;algorithm:string;note?:string};
export default function Home(){
  const [scrambled,setScrambled]=useState(false);
  const [cubeColors,setCubeColors]=useState<string[][]>(makeSolvedCube);
  const [cubeRotation,setCubeRotation]=useState({x:-25,y:-38});
  const [selectedStep,setSelectedStep]=useState<{method:string;level:string;step:string}|null>(null);
  const page="Trang chủ";
  const [formulaPosts,setFormulaPosts]=useState<FormulaPost[]>([]);
  const router = useRouter();
  useEffect(()=>{
    let active=true;
    if(!selectedStep){setFormulaPosts([]);return;}
    const loadFormulas=async()=>{
      const supabase=createClient();
      const {data:methodRows}=await supabase.from("solve_methods").select("id,name");
      const method=(methodRows??[]).find((row:{id:string;name:string})=>row.name===selectedStep.method);
      if(!method){if(active)setFormulaPosts([]);return;}
      const {data:stepRows}=await supabase.from("solve_steps").select("id,name").eq("method_id",method.id);
      const step=(stepRows??[]).find((row:{id:string;name:string})=>row.name===selectedStep.step);
      if(!step){if(active)setFormulaPosts([]);return;}
      const {data:rows}=await supabase.from("algorithms").select("case_name,algorithm,notes").eq("step_id",step.id).order("created_at",{ascending:false});
      if(active)setFormulaPosts((rows??[]).map((row:{case_name:string;algorithm:string;notes:string})=>({method:selectedStep.method,step:selectedStep.step,title:row.case_name,algorithm:row.algorithm,note:row.notes||undefined})));
    };
    void loadFormulas();
    return ()=>{active=false;};
  },[selectedStep]);
  return <main>
    {page==="Trang chủ" ? <>
      <section className="hero">
        <div className="school-pill hero-school"><Image src="/school-logo.webp" alt="Logo trường" width={68} height={68}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
        <h1>The <em>Scrambled</em></h1>
        <p>Câu lạc bộ Rubik của học sinh NTH. Nơi mỗi khối lập phương bị xáo<br className="desktop"/> trộn đều có lời giải — và mỗi lượt giải đều nhanh hơn lượt trước.</p>
        <div className="hero-actions"><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB <ArrowRight size={19}/></button><button className="secondary" onClick={()=>router.push("/guide")}>Học cách giải</button></div>
        <Cube scrambled={scrambled} colors={cubeColors} rotation={cubeRotation} onRotationChange={setCubeRotation}/>
        <div className="cube-controls">
          <span className="cube-drag-hint">Kéo khối Rubik để xoay tự do · hoặc dùng nút điều hướng</span>
          <div className="cube-rotate-controls">
            <button className="secondary cube-rotate-button" aria-label="Xoay sang trái" onClick={()=>setCubeRotation(value=>({...value,y:value.y-90}))}><ArrowLeft size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay lên trên" onClick={()=>setCubeRotation(value=>({...value,x:Math.max(-82,value.x-45)}))}><ArrowUp size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay xuống dưới" onClick={()=>setCubeRotation(value=>({...value,x:Math.min(82,value.x+45)}))}><ArrowDown size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay sang phải" onClick={()=>setCubeRotation(value=>({...value,y:value.y+90}))}><ArrowRight size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Góc nhìn ban đầu" onClick={()=>setCubeRotation({x:-25,y:-38})}><RotateCcw size={16}/></button>
          </div>
          <button className="secondary scramble" onClick={()=>{const next=!scrambled;setScrambled(next);setCubeColors(next?makeScrambledCube():makeSolvedCube());}}>{scrambled?<RotateCcw size={17}/>:<Shuffle size={17}/>} {scrambled?"Khôi phục Rubik":"Xáo trộn Rubik"}</button>
        </div>
      </section>
      <section className="legend"><b>MÀU SUB TRÊN BẢNG XẾP HẠNG 3×3</b><div>{[["30s+","#f4f5f7"],["Sub 30","#e6d34f"],["Sub 25","#f39a32"],["Sub 20","#69c77b"],["Sub 15","#79a5ff"],["Sub 10","#ef476f"]].map(x=><span key={x[0]} style={{color:x[1]}}>●　{x[0]}</span>)}</div></section>
      <section className="features wrap"><h2>Khám phá The Scrambled</h2><div className="feature-grid">
        {[["Hướng dẫn giải","LBL, CFOP, Roux, ZZ – từng bước nhỏ, kèm công thức và kinh nghiệm từ ban chuyên môn.",BookOpen,"/guide"],["Thành tích & BXH","Đồng hồ luyện tập, lịch sử giải, PB, Ao5, Ao12 và xếp hạng theo mốc Sub.",Timer,"/achievements"],["Kho công thức","Các công thức theo phương pháp và từng bước giải do ban chuyên môn chia sẻ.",BookOpen,"/formulas"],["Thông báo","Tin tức, hoạt động và thông báo chính thức của CLB.",Bell,"/announcements"],["Nhóm chat","Trao đổi theo Gen và theo ban, đúng phạm vi được phân công.",MessagesSquare,"/chat"],["Cơ cấu tổ chức","Hồ sơ và hình ảnh Leader, các Head cùng ban điều hành cốt lõi.",Users,"/organization"]].map(([title,desc,Icon,target]:any)=><button className="feature-card" key={title} onClick={()=>router.push(target)}><span className="iconbox"><Icon/></span><h3>{title} <ArrowRight/></h3><p>{desc}</p><b>Khám phá　→</b></button>)}
      </div></section>
      <section className="cta wrap"><div><small>YOUR NEXT PERSONAL BEST</small><h2>Mỗi lượt xoay là một bước tiến.</h2><p>Tham gia cộng đồng The Scrambled và cùng nhau chinh phục những kỷ lục mới.</p></div><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB　<ArrowRight/></button></section>
    </> : <section className="subpage wrap"><small>THE SCRAMBLED · NTH</small><h1>{page}</h1><p className="lead">{page==="Hướng dẫn giải"?"Chọn phương pháp phù hợp và khám phá từng bước giải Rubik.":"Không gian dành cho cộng đồng The Scrambled."}</p>
      {page==="Hướng dẫn giải"?(selectedStep?<section className="panel formula-page"><div className="formula-head"><button className="secondary" onClick={()=>setSelectedStep(null)}>← Quay lại các phương pháp</button><Link className="primary leadership-link" href="/formulas">Mở kho công thức & quản trị　→</Link><span className="tag">{selectedStep.level}</span></div><h1>{selectedStep.step}</h1><p className="lead">{selectedStep.method} · Danh sách công thức đã được đăng cho bước giải này.</p><h2>Công thức đã đăng</h2>{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).length===0?<div className="formula-empty"><b>Chưa có công thức được đăng</b><p>Các công thức do Leader hoặc ban chuyên môn đăng cho bước này sẽ được liệt kê tại đây.</p></div>:<div className="formula-list">{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).map((f,i)=><article className="formula-item" key={i}><b>{f.title}</b><code>{f.algorithm}</code>{f.note&&<p className="muted">{f.note}</p>}</article>)}</div>}</section>:<div className="method-grid">{methods.map(m=><article className="panel method" key={m.name}><span className="tag">{m.level}</span><h2>{m.name}</h2><b>{m.sub}</b><div className="chips">{m.steps.map(s=><button key={s} onClick={()=>setSelectedStep({method:m.name,level:m.level,step:s})}>{s}</button>)}</div></article>)}</div>):
      page==="Thành tích & BXH"?<div className="panel"><h2>Bảng xếp hạng</h2><p className="muted">Bảng xếp hạng sử dụng dữ liệu lượt giải thực tế.</p><Link className="primary" href="/achievements">Mở Thành tích &amp; BXH　→</Link></div>:
      <div className="panel"><h2>{page==="Diễn đàn"?"Thông báo & thảo luận":"Thành viên cốt lõi"}</h2><p className="muted">{page==="Cơ cấu tổ chức"?"Xem cơ chế bàn giao quyền điều hành và lịch sử các nhiệm kỳ Leader của The Scrambled.":"Nội dung sẽ được hiển thị theo quyền thành viên sau khi đăng nhập."}</p>{page==="Cơ cấu tổ chức"&&<Link className="primary leadership-link" href="/account">Quản lý tài khoản & nhân sự　→</Link>}</div>}
    </section>}
    <footer><div className="footer-brand"><Image src="/club-logo.webp" alt="" width={54} height={54}/><span><b>The Scrambled</b><small>CLB Rubik THPT Nguyễn Thượng Hiền</small></span></div><a href="https://www.facebook.com/profile.php?id=61595983403044" target="_blank" rel="noreferrer">Liên hệ chúng tôi tại <strong>Fanpage Facebook chính thức</strong>　→</a><small>© 2026 The Scrambled · THPT Nguyễn Thượng Hiền</small></footer>

  </main>;
}