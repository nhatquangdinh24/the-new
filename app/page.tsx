 "use client";
import Image from "next/image";
import { useState } from "react";
import { ArrowRight, BookOpen, Timer, MessagesSquare, Users, Menu, X, Shuffle, RotateCcw } from "lucide-react";

const nav = ["Trang chủ","Hướng dẫn giải","Thành tích & BXH","Diễn đàn","Cơ cấu tổ chức"];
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
const formulaPosts: {method:string;step:string;title:string;algorithm:string;note?:string}[] = [];
export default function Home(){
  const [scrambled,setScrambled]=useState(false);
  const [cubeColors,setCubeColors]=useState<string[][]>(makeSolvedCube);
  const [selectedStep,setSelectedStep]=useState<{method:string;level:string;step:string}|null>(null);
  const [page,setPage]=useState("Trang chủ");
  const [menu,setMenu]=useState(false);
  const [login,setLogin]=useState(false);
  return <main>
    <header className="topbar">
      <a className="brand" onClick={()=>setPage("Trang chủ")}><Image src="/club-logo.webp" alt="The Scrambled" width={54} height={54}/><span><b>The Scrambled</b><small>CLB Rubik NTH</small></span></a>
      <div className="school-pill"><Image src="/school-logo.webp" alt="Logo trường" width={36} height={36}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
      <button className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Menu">{menu?<X/>:<Menu/>}</button>
      <nav className={menu?"nav open":"nav"}>{nav.map(n=><button key={n} className={page===n?"active":""} onClick={()=>{setPage(n);setMenu(false)}}>{n}</button>)}</nav>
      <button className="primary login-btn" onClick={()=>setLogin(true)}>Đăng nhập</button>
    </header>
    {page==="Trang chủ" ? <>
      <section className="hero">
        <div className="school-pill hero-school"><Image src="/school-logo.webp" alt="" width={36} height={36}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
        <h1>The <em>Scrambled</em></h1>
        <p>Câu lạc bộ Rubik của học sinh NTH. Nơi mỗi khối lập phương bị xáo<br className="desktop"/> trộn đều có lời giải — và mỗi lượt giải đều nhanh hơn lượt trước.</p>
        <div className="hero-actions"><button className="primary" onClick={()=>setLogin(true)}>Tham gia CLB <ArrowRight size={19}/></button><button className="secondary" onClick={()=>setPage("Hướng dẫn giải")}>Học cách giải</button></div>
        <Cube scrambled={scrambled} colors={cubeColors}/>
        <div className="cube-controls"><button className="secondary scramble" onClick={()=>{const next=!scrambled;setScrambled(next);setCubeColors(next?makeScrambledCube():makeSolvedCube());}}>{scrambled?<RotateCcw size={17}/>:<Shuffle size={17}/>} {scrambled?"Khôi phục Rubik":"Xáo trộn Rubik"}</button></div>
      </section>
      <section className="legend"><b>MÀU SUB TRÊN BẢNG XẾP HẠNG</b><div>{[["30s+","#f4f5f7"],["Sub 30","#e6d34f"],["Sub 25","#f39a32"],["Sub 20","#69c77b"],["Sub 15","#79a5ff"],["Sub 10","#ef476f"]].map(x=><span key={x[0]} style={{color:x[1]}}>●　{x[0]}</span>)}</div></section>
      <section className="features wrap"><h2>Mọi thứ một cuber cần</h2><div className="feature-grid">
        {[["Hướng dẫn giải","LBL, CFOP, Roux, ZZ – từng bước nhỏ, kèm công thức và kinh nghiệm từ ban chuyên môn.",BookOpen,"Hướng dẫn giải"],["Thành tích & BXH","Ghi lại lượt giải, theo dõi Ao5, Ao12, PB và leo hạng theo Sub trên bảng xếp hạng.",Timer,"Thành tích & BXH"],["Diễn đàn & Chat","Thảo luận chung, thông báo CLB và phòng chat riêng theo Gen cho từng ban.",MessagesSquare,"Diễn đàn"],["Cơ cấu tổ chức","Gặp gỡ Leader và các trưởng ban đang vận hành The Scrambled.",Users,"Cơ cấu tổ chức"]].map(([title,desc,Icon,target]:any)=><button className="feature-card" key={title} onClick={()=>setPage(target)}><span className="iconbox"><Icon/></span><h3>{title} <ArrowRight/></h3><p>{desc}</p><b>Khám phá　→</b></button>)}
      </div></section>
      <section className="cta wrap"><div><small>YOUR NEXT PERSONAL BEST</small><h2>Mỗi lượt xoay là một bước tiến.</h2><p>Tham gia cộng đồng The Scrambled và cùng nhau chinh phục những kỷ lục mới.</p></div><button className="primary" onClick={()=>setLogin(true)}>Tham gia CLB　<ArrowRight/></button></section>
    </> : <section className="subpage wrap"><small>THE SCRAMBLED · NTH</small><h1>{page}</h1><p className="lead">{page==="Hướng dẫn giải"?"Chọn phương pháp phù hợp và khám phá từng bước giải Rubik.":"Không gian dành cho cộng đồng The Scrambled."}</p>
      {page==="Hướng dẫn giải"?(selectedStep?<section className="panel formula-page"><div className="formula-head"><button className="secondary" onClick={()=>setSelectedStep(null)}>← Quay lại các phương pháp</button><span className="tag">{selectedStep.level}</span></div><h1>{selectedStep.step}</h1><p className="lead">{selectedStep.method} · Danh sách công thức đã được đăng cho bước giải này.</p><h2>Công thức đã đăng</h2>{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).length===0?<div className="formula-empty"><b>Chưa có công thức được đăng</b><p>Các công thức do Leader hoặc ban chuyên môn đăng cho bước này sẽ được liệt kê tại đây.</p></div>:<div className="formula-list">{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).map((f,i)=><article className="formula-item" key={i}><b>{f.title}</b><code>{f.algorithm}</code>{f.note&&<p className="muted">{f.note}</p>}</article>)}</div>}</section>:<div className="method-grid">{methods.map(m=><article className="panel method" key={m.name}><span className="tag">{m.level}</span><h2>{m.name}</h2><b>{m.sub}</b><div className="chips">{m.steps.map(s=><button key={s} onClick={()=>setSelectedStep({method:m.name,level:m.level,step:s})}>{s}</button>)}</div></article>)}</div>):
      page==="Thành tích & BXH"?<div className="panel"><h2>Bảng xếp hạng</h2><div className="table"><div className="tr th"><span>#</span><span>Thành viên</span><span>Gen</span><span>Average</span><span>Phân hạng</span></div>{demo.map((u,i)=><div className="tr" key={u.name}><span>{i+1}</span><b>{u.name}</b><span>{u.gen}</span><b style={{color:band(u.avg)[0]}}>{u.avg.toFixed(2)}s</b><span>{band(u.avg)[1]}</span></div>)}</div><p className="muted">Dữ liệu minh họa giao diện, sẽ hiển thị thành tích thật sau khi nạp dữ liệu.</p></div>:
      <div className="panel"><h2>{page==="Diễn đàn"?"Thông báo & thảo luận":"Thành viên cốt lõi"}</h2><p className="muted">Nội dung sẽ được hiển thị theo quyền thành viên sau khi đăng nhập.</p></div>}
    </section>}
    <footer><div className="footer-brand"><Image src="/club-logo.webp" alt="" width={54} height={54}/><span><b>The Scrambled</b><small>CLB Rubik THPT Nguyễn Thượng Hiền</small></span></div><a href="https://www.facebook.com/profile.php?id=61595983403044" target="_blank" rel="noreferrer">Liên hệ chúng tôi tại <strong>Fanpage Facebook chính thức</strong>　→</a><small>© 2026 The Scrambled · THPT Nguyễn Thượng Hiền</small></footer>
    {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><div className="modal panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setLogin(false)}>×</button><Image src="/club-logo.webp" alt="" width={84} height={84}/><h1>Đăng nhập</h1><p>Chào mừng trở lại The Scrambled.</p><button className="secondary wide" onClick={()=>alert("Cần cấu hình Google OAuth trong Supabase Auth trước khi sử dụng.")}>G　Tiếp tục với Google</button><div className="or">hoặc</div><label>Email hoặc tên tài khoản<input placeholder="Nhập email hoặc tên tài khoản"/></label><label>Mật khẩu<input type="password" placeholder="Nhập mật khẩu"/></label><button className="primary wide" onClick={()=>alert("Đăng nhập sẽ hoạt động sau khi cấu hình Supabase Auth.")}>Đăng nhập</button><p className="muted">Chưa có tài khoản? <a>Đăng ký ngay</a></p></div></div>}
  </main>;
}