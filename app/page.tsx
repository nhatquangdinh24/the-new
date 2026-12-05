 "use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Timer, MessagesSquare, Users, Menu, X, Shuffle, RotateCcw, LogOut, UserRound } from "lucide-react";
import { createClient } from "../lib/supabase";

const nav = ["Trang chủ","Hướng dẫn giải","Thông báo","Nhóm chat","Thành tích","Cơ cấu tổ chức"];
const methods = [
  {name:"Layer by Layer",sub:"Từng tầng một",level:"Cơ bản",steps:["Dấu cộng trắng","Góc tầng 1","Cạnh tầng 2","Hoàn thiện tầng 3"]},
  {name:"CFOP",sub:"Fridrich – chuẩn speedcubing",level:"Trung cấp",steps:["Cross","F2L","OLL","PLL"]},
  {name:"Roux",sub:"Xây khối, ít bước xoay",level:"Nâng cao",steps:["First Block","Second Block","CMLL","LSE"]},
  {name:"ZZ",sub:"Định hướng cạnh trước",level:"Nâng cao",steps:["EOLine","F2L","Last Layer"]},
];
const demo = [
  {name:"Minh Anh",gen:"Gen 5",avg:12.84},{name:"Hoàng Nam",gen:"Gen 4",avg:18.62},
  {name:"Gia Huy",gen:"Gen 5",avg:23.91},{name:"Tuấn Kiệt",gen:"Gen 3",avg:28.45},
  {name:"Bảo Long",gen:"Gen 4",avg:32.10},
];
function band(avg:number){ if(avg<10)return ["#ef476f","Sub 10"]; if(avg<15)return ["#79a5ff","Sub 15"]; if(avg<20)return ["#69c77b","Sub 20"]; if(avg<25)return ["#f39a32","Sub 25"]; if(avg<30)return ["#e6d34f","Sub 30"]; return ["#f4f5f7","30s+"]; }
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
function Cube({scrambled,colors}:{scrambled:boolean;colors:string[][]}) {
  return <div className={`cube-stage ${scrambled?"scrambled":""}`}><div className="cube">
    {cubeFaces.map((face,index)=><div className={`face ${face}`} key={face}>{colors[index].map((color,i)=><i key={i} style={{"--sticker":color} as React.CSSProperties}/>)}</div>)}
  </div></div>;
}
type FormulaPost = {method:string;step:string;title:string;algorithm:string;note?:string};
export default function Home(){
  const [scrambled,setScrambled]=useState(false);
  const [cubeColors,setCubeColors]=useState<string[][]>(makeSolvedCube);
  const [selectedStep,setSelectedStep]=useState<{method:string;level:string;step:string}|null>(null);
  const [page,setPage]=useState("Trang chủ");
  const [menu,setMenu]=useState(false);
  const [formulaPosts,setFormulaPosts]=useState<FormulaPost[]>([]);
  const router = useRouter();
  const [account,setAccount]=useState<{loading:boolean;id:string;username:string;displayName:string}>({loading:true,id:"",username:"",displayName:""});
  useEffect(()=>{
    const supabase=createClient();
    let active=true;
    const loadAccount=async(user:{id:string;email?:string}|null)=>{
      if(!user){if(active)setAccount({loading:false,id:"",username:"",displayName:""});return;}
      const [profileResult,rolesResult]=await Promise.all([
        supabase.from("profiles").select("username,display_name,status").eq("id",user.id).maybeSingle(),
        supabase.from("profile_roles").select("role_id").eq("profile_id",user.id)
      ]);
      if(!active)return;
      const roles=(rolesResult.data??[]).map((row:{role_id:string})=>row.role_id);
      const roleLabel=roles.includes("leader")?"Leader · Toàn quyền":roles.length===0||roles.includes("unclassified")?"Thành viên":roles.join(", ");
      setAccount({loading:false,id:user.id,email:user.email??"",displayName:profileResult.data?.display_name??user.email??"Thành viên",roleLabel});
    };
    void supabase.auth.getSession().then(({data})=>loadAccount(data.session?.user??null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      Promise.resolve().then(()=>loadAccount(session?.user??null));
    });
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);
  async function signOut(){
    await createClient().auth.signOut();
    setAccount({loading:false,id:"",username:"",displayName:""});
  }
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
    <header className="topbar">
      <a className="brand" onClick={()=>setPage("Trang chủ")}><Image src="/club-logo.webp" alt="The Scrambled" width={54} height={54}/><span><b>The Scrambled</b><small>CLB Rubik NTH</small></span></a>
      <div className="school-pill"><Image src="/school-logo.webp" alt="Logo trường" width={36} height={36}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
      <button className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Menu">{menu?<X/>:<Menu/>}</button>
      <nav className={menu?"nav open":"nav"}>{nav.map(n=><button key={n} className={page===n?"active":""} onClick={()=>{if(n==="Thông báo"){router.push("/club?tab=announcements")}else if(n==="Nhóm chat"){router.push("/club?tab=chat")}else{setPage(n)}setMenu(false)}}>{n}</button>)}</nav>
      {account.loading?<button className="primary login-btn" disabled>...</button>:account.id?<div className="home-account"><Link href="/account" className="home-account-link"><span className="home-account-icon"><UserRound size={16}/></span><span className="home-account-text"><b>@{account.username||"account"}</b><small>Tài khoản</small></span></Link><button className="home-logout" onClick={signOut} title="Đăng xuất"><LogOut size={16}/></button></div>:<button className="primary login-btn" onClick={()=>router.push("/login")}>Đăng nhập</button>}
    </header>
    {page==="Trang chủ" ? <>
      <section className="hero">
        <div className="school-pill hero-school"><Image src="/school-logo.webp" alt="" width={36} height={36}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
        <h1>The <em>Scrambled</em></h1>
        <p>Câu lạc bộ Rubik của học sinh NTH. Nơi mỗi khối lập phương bị xáo<br className="desktop"/> trộn đều có lời giải — và mỗi lượt giải đều nhanh hơn lượt trước.</p>
        <div className="hero-actions"><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB <ArrowRight size={19}/></button><button className="secondary" onClick={()=>setPage("Hướng dẫn giải")}>Học cách giải</button></div>
        <Cube scrambled={scrambled} colors={cubeColors}/>
        <div className="cube-controls"><button className="secondary scramble" onClick={()=>{const next=!scrambled;setScrambled(next);setCubeColors(next?makeScrambledCube():makeSolvedCube());}}>{scrambled?<RotateCcw size={17}/>:<Shuffle size={17}/>} {scrambled?"Khôi phục Rubik":"Xáo trộn Rubik"}</button></div>
      </section>
      <section className="legend"><b>MÀU SUB TRÊN BẢNG XẾP HẠNG</b><div>{[["30s+","#f4f5f7"],["Sub 30","#e6d34f"],["Sub 25","#f39a32"],["Sub 20","#69c77b"],["Sub 15","#79a5ff"],["Sub 10","#ef476f"]].map(x=><span key={x[0]} style={{color:x[1]}}>●　{x[0]}</span>)}</div></section>
      <section className="features wrap"><h2>Mọi thứ một cuber cần</h2><div className="feature-grid">
        {[["Hướng dẫn giải","LBL, CFOP, Roux, ZZ – từng bước nhỏ, kèm công thức và kinh nghiệm từ ban chuyên môn.",BookOpen,"Hướng dẫn giải"],["Thành tích & BXH","Ghi lại lượt giải, theo dõi Ao5, Ao12, PB và leo hạng theo Sub trên bảng xếp hạng.",Timer,"Thành tích & BXH"],["Thông báo & Chat","Thông báo CLB, thảo luận và phòng chat riêng theo Gen cho từng ban.",MessagesSquare,"Thông báo"],["Cơ cấu tổ chức","Gặp gỡ Leader và các trưởng ban đang vận hành The Scrambled.",Users,"Cơ cấu tổ chức"]].map(([title,desc,Icon,target]:any)=><button className="feature-card" key={title} onClick={()=>{if(target==="Diễn đàn" || target==="Thông báo"){router.push("/club?tab=announcements")}else if(target==="Nhóm chat"){router.push("/club?tab=chat")}else{setPage(target)}}}><span className="iconbox"><Icon/></span><h3>{title} <ArrowRight/></h3><p>{desc}</p><b>Khám phá　→</b></button>)}
      </div></section>
      <section className="cta wrap"><div><small>YOUR NEXT PERSONAL BEST</small><h2>Mỗi lượt xoay là một bước tiến.</h2><p>Tham gia cộng đồng The Scrambled và cùng nhau chinh phục những kỷ lục mới.</p></div><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB　<ArrowRight/></button></section>
    </> : <section className="subpage wrap"><small>THE SCRAMBLED · NTH</small><h1>{page}</h1><p className="lead">{page==="Hướng dẫn giải"?"Chọn phương pháp phù hợp và khám phá từng bước giải Rubik.":"Không gian dành cho cộng đồng The Scrambled."}</p>
      {page==="Hướng dẫn giải"?(selectedStep?<section className="panel formula-page"><div className="formula-head"><button className="secondary" onClick={()=>setSelectedStep(null)}>← Quay lại các phương pháp</button><Link className="primary leadership-link" href="/club?tab=formulas">Mở kho công thức & quản trị　→</Link><span className="tag">{selectedStep.level}</span></div><h1>{selectedStep.step}</h1><p className="lead">{selectedStep.method} · Danh sách công thức đã được đăng cho bước giải này.</p><h2>Công thức đã đăng</h2>{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).length===0?<div className="formula-empty"><b>Chưa có công thức được đăng</b><p>Các công thức do Leader hoặc ban chuyên môn đăng cho bước này sẽ được liệt kê tại đây.</p></div>:<div className="formula-list">{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).map((f,i)=><article className="formula-item" key={i}><b>{f.title}</b><code>{f.algorithm}</code>{f.note&&<p className="muted">{f.note}</p>}</article>)}</div>}</section>:<div className="method-grid">{methods.map(m=><article className="panel method" key={m.name}><span className="tag">{m.level}</span><h2>{m.name}</h2><b>{m.sub}</b><div className="chips">{m.steps.map(s=><button key={s} onClick={()=>setSelectedStep({method:m.name,level:m.level,step:s})}>{s}</button>)}</div></article>)}</div>):
      page==="Thành tích & BXH"?<div className="panel"><h2>Bảng xếp hạng</h2><div className="table"><div className="tr th"><span>#</span><span>Thành viên</span><span>Gen</span><span>Average</span><span>Phân hạng</span></div>{demo.map((u,i)=><div className="tr" key={u.name}><span>{i+1}</span><b>{u.name}</b><span>{u.gen}</span><b style={{color:band(u.avg)[0]}}>{u.avg.toFixed(2)}s</b><span>{band(u.avg)[1]}</span></div>)}</div><p className="muted">Dữ liệu minh họa giao diện, sẽ hiển thị thành tích thật sau khi nạp dữ liệu.</p></div>:
      <div className="panel"><h2>{page==="Diễn đàn"?"Thông báo & thảo luận":"Thành viên cốt lõi"}</h2><p className="muted">{page==="Cơ cấu tổ chức"?"Xem cơ chế bàn giao quyền điều hành và lịch sử các nhiệm kỳ Leader của The Scrambled.":"Nội dung sẽ được hiển thị theo quyền thành viên sau khi đăng nhập."}</p>{page==="Cơ cấu tổ chức"&&<Link className="primary leadership-link" href="/account">Quản lý tài khoản & nhân sự　→</Link>}</div>}
    </section>}
    <footer><div className="footer-brand"><Image src="/club-logo.webp" alt="" width={54} height={54}/><span><b>The Scrambled</b><small>CLB Rubik THPT Nguyễn Thượng Hiền</small></span></div><a href="https://www.facebook.com/profile.php?id=61595983403044" target="_blank" rel="noreferrer">Liên hệ chúng tôi tại <strong>Fanpage Facebook chính thức</strong>　→</a><small>© 2026 The Scrambled · THPT Nguyễn Thượng Hiền</small></footer>

  </main>;
}