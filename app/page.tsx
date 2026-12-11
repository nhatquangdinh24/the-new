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
type CubeFace = "U" | "D" | "F" | "B" | "R" | "L";
type CubeAxis = "x" | "y" | "z";
type Cubie = { id:string; x:number; y:number; z:number; stickers:Partial<Record<CubeFace,string>> };
type CubeSequence = { id:number; moves:string[] };
const solvedFaceColors:Record<CubeFace,string> = {
  U:"#f8fafc", D:"#facc15", F:"#2563eb", B:"#16a34a", R:"#f97316", L:"#dc2626"
};
const facePlanes:{key:CubeFace;className:string}[] = [
  {key:"F",className:"cubelet-face-front"},
  {key:"B",className:"cubelet-face-back"},
  {key:"R",className:"cubelet-face-right"},
  {key:"L",className:"cubelet-face-left"},
  {key:"U",className:"cubelet-face-up"},
  {key:"D",className:"cubelet-face-down"}
];
const faceNormals:Record<CubeFace,{x:number;y:number;z:number}> = {
  U:{x:0,y:1,z:0}, D:{x:0,y:-1,z:0}, F:{x:0,y:0,z:1},
  B:{x:0,y:0,z:-1}, R:{x:1,y:0,z:0}, L:{x:-1,y:0,z:0}
};
const faceForNormal:Record<string,CubeFace> = {
  "0,1,0":"U", "0,-1,0":"D", "0,0,1":"F", "0,0,-1":"B", "1,0,0":"R", "-1,0,0":"L"
};
const faceAxis:Record<CubeFace,CubeAxis> = {U:"y",D:"y",F:"z",B:"z",R:"x",L:"x"};
const faceLayer:Record<CubeFace,number> = {U:1,D:-1,F:1,B:-1,R:1,L:-1};
const clockwiseQuarterTurn:Record<CubeFace,number> = {U:-1,D:1,F:-1,B:1,R:-1,L:1};

function createSolvedCubies():Cubie[] {
  const pieces:Cubie[]=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    const stickers:Partial<Record<CubeFace,string>>={};
    if(y===1)stickers.U=solvedFaceColors.U;
    if(y===-1)stickers.D=solvedFaceColors.D;
    if(z===1)stickers.F=solvedFaceColors.F;
    if(z===-1)stickers.B=solvedFaceColors.B;
    if(x===1)stickers.R=solvedFaceColors.R;
    if(x===-1)stickers.L=solvedFaceColors.L;
    pieces.push({id:x+","+y+","+z,x,y,z,stickers});
  }
  return pieces;
}
function rotateVector(vector:{x:number;y:number;z:number},axis:CubeAxis,quarterTurns:number){
  let next={...vector};
  const turns=((quarterTurns%4)+4)%4;
  for(let i=0;i<turns;i++){
    if(axis==="x")next={x:next.x,y:-next.z,z:next.y};
    else if(axis==="y")next={x:next.z,y:next.y,z:-next.x};
    else next={x:-next.y,y:next.x,z:next.z};
  }
  return next;
}
function describeCubeMove(move:string){
  const face=move[0] as CubeFace;
  const suffix=move.slice(1);
  const amount=suffix==="2"?2:suffix==="'"?-1:1;
  const quarterTurns=clockwiseQuarterTurn[face]*amount;
  return {axis:faceAxis[face],layer:faceLayer[face],quarterTurns,angle:quarterTurns*90};
}
function applyCubeMove(pieces:Cubie[],move:string):Cubie[]{
  const {axis,layer,quarterTurns}=describeCubeMove(move);
  return pieces.map(piece=>{
    if(piece[axis]!==layer)return piece;
    const position=rotateVector({x:piece.x,y:piece.y,z:piece.z},axis,quarterTurns);
    const stickers:Partial<Record<CubeFace,string>>={};
    for(const [face,color] of Object.entries(piece.stickers) as [CubeFace,string][]){
      const normal=rotateVector(faceNormals[face],axis,quarterTurns);
      const nextFace=faceForNormal[normal.x+","+normal.y+","+normal.z];
      if(nextFace)stickers[nextFace]=color;
    }
    return {...piece,...position,stickers};
  });
}
function makeCubeScramble():string[]{
  const faces:CubeFace[]=["U","D","F","B","R","L"];
  const moves:string[]=[];
  let previousFace:CubeFace|null=null;
  while(moves.length<40){
    const face=faces[Math.floor(Math.random()*faces.length)];
    if(face===previousFace)continue;
    previousFace=face;
    moves.push(face+(Math.random()<.34?"'":Math.random()<.25?"2":""));
  }
  return moves;
}
function inverseCubeMove(move:string){
  if(move.endsWith("2"))return move;
  return move.endsWith("'")?move[0]:move[0]+"'";
}
function cubeFaceTilePosition(piece:Cubie,face:CubeFace):{u:number;v:number}{
  switch(face){
    case "F": return {u:piece.x,v:-piece.y};
    case "B": return {u:-piece.x,v:-piece.y};
    case "R": return {u:-piece.z,v:-piece.y};
    case "L": return {u:piece.z,v:-piece.y};
    case "U": return {u:piece.x,v:piece.z};
    case "D": return {u:piece.x,v:-piece.z};
  }
}
function cubeFaceCornerRadius(piece:Cubie,face:CubeFace):string{
  const {u,v}=cubeFaceTilePosition(piece,face);
  if(u===0&&v===0)return "50%";
  const outer=2, inner=17;
  // Corner cubies stay square; only edge cubies keep the rounded center-facing join.
  if(u!==0&&v!==0)return "2px";
  let tl=false,tr=false,br=false,bl=false;
  if(u===0&&v<0){bl=true;br=true;}
  else if(u===0&&v>0){tl=true;tr=true;}
  else if(v===0&&u<0){tr=true;br=true;}
  else if(v===0&&u>0){tl=true;bl=true;}
  else if(u<0&&v<0){br=true;}
  else if(u>0&&v<0){bl=true;}
  else if(u>0&&v>0){tl=true;}
  else if(u<0&&v>0){tr=true;}
  return [tl?inner:outer,tr?inner:outer,br?inner:outer,bl?inner:outer].map(x=>x+"px").join(" ");
}
function Cube({rotation,onRotationChange,sequence,onAnimationChange,onFaceTurn}:{rotation:{x:number;y:number};onRotationChange:(next:{x:number;y:number})=>void;sequence:CubeSequence|null;onAnimationChange:(active:boolean)=>void;onFaceTurn:(face:CubeFace,reverse:boolean)=>void}) {
  const [pieces,setPieces]=useState<Cubie[]>(createSolvedCubies);
  const [activeMove,setActiveMove]=useState<string|null>(null);
  const [logoRotation,setLogoRotation]=useState(0);
  const drag=useRef<{pointerId:number;x:number;y:number;startX:number;startY:number}|null>(null);
  useEffect(()=>{
    if(!sequence||sequence.moves.length===0)return;
    let cancelled=false;
    let timer:number|undefined;
    let cursor=0;
    onAnimationChange(true);
    const playNext=()=>{
      if(cancelled)return;
      if(cursor>=sequence.moves.length){
        setActiveMove(null);
        onAnimationChange(false);
        return;
      }
      const move=sequence.moves[cursor];
      setActiveMove(move);
      timer=window.setTimeout(()=>{
        if(cancelled)return;
        setPieces(current=>applyCubeMove(current,move));
        if(move[0]==="U")setLogoRotation(current=>current-describeCubeMove(move).quarterTurns*90);
        setActiveMove(null);
        cursor++;
        timer=window.setTimeout(playNext,24);
      },240);
    };
    playNext();
    return()=>{
      cancelled=true;
      if(timer!==undefined)window.clearTimeout(timer);
      setActiveMove(null);
      onAnimationChange(false);
    };
  },[sequence?.id]);
  function startDrag(event:React.PointerEvent<HTMLDivElement>){
    if(event.button!==0||activeMove!==null)return;
    drag.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,startX:rotation.x,startY:rotation.y};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event:React.PointerEvent<HTMLDivElement>){
    const active=drag.current;
    if(!active||active.pointerId!==event.pointerId)return;
    const dx=event.clientX-active.x;
    const dy=event.clientY-active.y;
    onRotationChange({x:Math.max(-82,Math.min(82,active.startX-dy*.65)),y:active.startY+dx*.65});
  }
  function stopDrag(event:React.PointerEvent<HTMLDivElement>){
    if(drag.current?.pointerId===event.pointerId)drag.current=null;
  }
  const descriptor=activeMove?describeCubeMove(activeMove):null;
  const renderAxis:CubeAxis=descriptor?.axis??"z";
  return <div className="cube-stage" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} aria-label="Khối Rubik 3D gồm 27 viên, kéo để xoay xem các mặt">
    <div className="cube-display" style={{transform:"rotateX("+rotation.x+"deg) rotateY("+rotation.y+"deg)"}}>
      <div className="cube-model">
        {([-1,0,1] as const).map(layer=>{
          const turning=descriptor?.layer===layer;
          const offset=layer*58;
          const cssAngle=turning?(descriptor!.axis==="y"?descriptor!.angle:-descriptor!.angle):0;
          const layerStyle={
            "--offset-x":renderAxis==="x"?offset+"px":"0px",
            "--offset-y":renderAxis==="y"?-offset+"px":"0px",
            "--offset-z":renderAxis==="z"?offset+"px":"0px",
            "--turn-angle":cssAngle+"deg",
            animation:turning?"cube-layer-turn-"+renderAxis+" 240ms cubic-bezier(.22,.68,.18,1) both":"none"
          } as React.CSSProperties;
          return <div className="cube-layer" key={renderAxis+"-"+layer} style={layerStyle}>
            {pieces.filter(piece=>piece[renderAxis]===layer).map(piece=>{
              const localX=renderAxis==="x"?0:piece.x;
              const localY=renderAxis==="y"?0:-piece.y;
              const localZ=renderAxis==="z"?0:piece.z;
              const logoFace=piece.id==="0,1,0"?(Object.keys(piece.stickers)[0] as CubeFace|undefined):undefined;
              return <div className="cubelet" key={piece.id} style={{transform:"translate3d("+localX*58+"px,"+localY*58+"px,"+localZ*58+"px)"}}>
                {facePlanes.map(plane=>{
                  const color=piece.stickers[plane.key];
                  const hasLogo=logoFace===plane.key;
                  return <div key={plane.key} className={"cubelet-face "+plane.className+(color?" molded-color":" internal-face")+(hasLogo?" cubelet-face-logo":"")}
                    style={{"--sticker-color":color??"#f5f4ed",borderRadius:color?cubeFaceCornerRadius(piece,plane.key):undefined} as React.CSSProperties}
                    role={color?"button":undefined}
                    tabIndex={color?0:-1}
                    aria-label={color?"Xoay mặt "+plane.key+" theo chiều kim đồng hồ":undefined}
                    onClick={color?(event)=>onFaceTurn(plane.key,event.shiftKey):undefined}
                    onKeyDown={color?(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();onFaceTurn(plane.key,event.shiftKey);}}:undefined}>
                    {color && hasLogo && <img src="/club-cube-mark.svg" alt="Logo khối The Scrambled" style={{transform:"rotate("+logoRotation+"deg)"}}/>}
                  </div>;
                })}
              </div>;
            })}
          </div>;
        })}
      </div>
    </div>
  </div>;
}

type FormulaPost = {method:string;step:string;title:string;algorithm:string;note?:string};
export default function Home(){
  const [cubeSequence,setCubeSequence]=useState<CubeSequence|null>(null);
  const [cubeBusy,setCubeBusy]=useState(false);
  const [cubeMoveHistory,setCubeMoveHistory]=useState<string[]>([]);
  const cubeMoveHistoryRef=useRef<string[]>([]);
  const cubeBusyRef=useRef(false);
  const cubeSequenceId=useRef(0);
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
  function scrambleHomepageCube(){
    if(cubeBusyRef.current)return;
    const moves=makeCubeScramble();
    // Keep prior manual turns and append this scramble to the same reversible history.
    cubeMoveHistoryRef.current=[...cubeMoveHistoryRef.current,...moves];
    setCubeMoveHistory(cubeMoveHistoryRef.current);
    setCubeSequence({id:++cubeSequenceId.current,moves});
  }
  function turnHomepageCube(move:string){
    if(cubeBusyRef.current)return;
    cubeMoveHistoryRef.current=[...cubeMoveHistoryRef.current,move];
    setCubeMoveHistory(cubeMoveHistoryRef.current);
    setCubeSequence({id:++cubeSequenceId.current,moves:[move]});
  }
  function solveHomepageCube(){
    if(cubeBusyRef.current||cubeMoveHistoryRef.current.length===0)return;
    const solution=cubeMoveHistoryRef.current.slice().reverse().map(inverseCubeMove);
    cubeMoveHistoryRef.current=[];
    setCubeMoveHistory([]);
    setCubeSequence({id:++cubeSequenceId.current,moves:solution});
  }
  return <main>
    {page==="Trang chủ" ? <>
      <section className="hero">
        <div className="school-pill hero-school"><Image src="/school-logo.webp" alt="Logo trường" width={68} height={68}/><span>Trường THPT Nguyễn Thượng Hiền</span></div>
        <h1>The <em>Scrambled</em></h1>
        <p>Câu lạc bộ Rubik của học sinh NTH. Nơi mỗi khối lập phương bị xáo<br className="desktop"/> trộn đều có lời giải — và mỗi lượt giải đều nhanh hơn lượt trước.</p>
        <div className="hero-actions"><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB <ArrowRight size={19}/></button><button className="secondary" onClick={()=>router.push("/guide")}>Học cách giải</button></div>
        <Cube rotation={cubeRotation} onRotationChange={setCubeRotation} sequence={cubeSequence} onAnimationChange={(active)=>{cubeBusyRef.current=active;setCubeBusy(active);}} onFaceTurn={(face,reverse)=>turnHomepageCube(face+(reverse?"'":""))}/>
        <div className="cube-controls">
          <span className="cube-drag-hint">Kéo khối Rubik để xoay tự do · hoặc dùng nút điều hướng</span>
          <div className="cube-rotate-controls">
            <button className="secondary cube-rotate-button" aria-label="Xoay sang trái" onClick={()=>setCubeRotation(value=>({...value,y:value.y-90}))}><ArrowLeft size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay lên trên" onClick={()=>setCubeRotation(value=>({...value,x:Math.max(-82,value.x-45)}))}><ArrowUp size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay xuống dưới" onClick={()=>setCubeRotation(value=>({...value,x:Math.min(82,value.x+45)}))}><ArrowDown size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Xoay sang phải" onClick={()=>setCubeRotation(value=>({...value,y:value.y+90}))}><ArrowRight size={17}/></button>
            <button className="secondary cube-rotate-button" aria-label="Góc nhìn ban đầu" onClick={()=>setCubeRotation({x:-25,y:-38})}><RotateCcw size={16}/></button>
          </div>
          <div className="cube-turn-controls" aria-label="Điều khiển xoay từng mặt Rubik">
            {(["U","D","L","R","F","B"] as const).map(face=><div className="cube-turn-pair" key={face}>
              <strong>{({U:"U · Trên",D:"D · Dưới",L:"L · Trái",R:"R · Phải",F:"F · Trước",B:"B · Sau"} as Record<CubeFace,string>)[face]}</strong>
              <button type="button" disabled={cubeBusy} onClick={()=>turnHomepageCube(face)} aria-label={"Xoay mặt "+face+" theo chiều kim đồng hồ"}>{face}</button>
              <button type="button" disabled={cubeBusy} onClick={()=>turnHomepageCube(face+"'")} aria-label={"Xoay mặt "+face+" ngược chiều kim đồng hồ"}>{face}'</button>
              <button type="button" disabled={cubeBusy} onClick={()=>turnHomepageCube(face+"2")} aria-label={"Xoay mặt "+face+" 180 độ"}>{face}2</button>
            </div>)}
          </div>
          <div className="cube-action-row">
            <button className="secondary scramble" disabled={cubeBusy} onClick={scrambleHomepageCube}><Shuffle size={17}/> Xáo trộn</button>
            <button className="primary scramble cube-solve-button" disabled={cubeBusy||cubeMoveHistory.length===0} onClick={solveHomepageCube}><RotateCcw size={17}/> Giải tự động</button>
          </div>
        </div>
      </section>
      <section className="features wrap"><h2>Khám phá The Scrambled</h2><div className="feature-grid">
        {[["Hướng dẫn giải","LBL, CFOP, Roux, ZZ – từng bước nhỏ, kèm công thức và kinh nghiệm từ ban chuyên môn.",BookOpen,"/guide"],["Thành tích & BXH","Đồng hồ luyện tập, lịch sử giải, PB, Ao5, Ao12 và xếp hạng theo mốc Sub.",Timer,"/achievements"],["Kho công thức","Các công thức theo phương pháp và từng bước giải do ban chuyên môn chia sẻ.",BookOpen,"/formulas"],["Thông báo","Tin tức, hoạt động và thông báo chính thức của CLB.",Bell,"/announcements"],["Nhóm chat","Trao đổi theo Gen và theo ban, đúng phạm vi được phân công.",MessagesSquare,"/chat"],["Cơ cấu tổ chức","Hồ sơ và hình ảnh Leader, các Head cùng ban điều hành cốt lõi.",Users,"/organization"]].map(([title,desc,Icon,target]:any)=><button className="feature-card" key={title} onClick={()=>router.push(target)}><span className="iconbox"><Icon/></span><h3>{title} <ArrowRight/></h3><p>{desc}</p><b>Khám phá　→</b></button>)}
      </div></section>
      <section className="cta wrap"><div><small>YOUR NEXT PERSONAL BEST</small><h2>Mỗi lượt xoay là một bước tiến.</h2><p>Tham gia cộng đồng The Scrambled và cùng nhau chinh phục những kỷ lục mới.</p></div><button className="primary" onClick={()=>router.push("/login")}>Tham gia CLB　<ArrowRight/></button></section>
    </> : <section className="subpage wrap"><small>THE SCRAMBLED · NTH</small><h1>{page}</h1><p className="lead">{page==="Hướng dẫn giải"?"Chọn phương pháp phù hợp và khám phá từng bước giải Rubik.":"Không gian dành cho cộng đồng The Scrambled."}</p>
      {page==="Hướng dẫn giải"?(selectedStep?<section className="panel formula-page"><div className="formula-head"><button className="secondary" onClick={()=>setSelectedStep(null)}>← Quay lại các phương pháp</button><Link className="primary leadership-link" href="/formulas">Mở kho công thức & quản trị　→</Link><span className="tag">{selectedStep.level}</span></div><h1>{selectedStep.step}</h1><p className="lead">{selectedStep.method} · Danh sách công thức đã được đăng cho bước giải này.</p><h2>Công thức đã đăng</h2>{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).length===0?<div className="formula-empty"><b>Chưa có công thức được đăng</b><p>Các công thức do Leader hoặc ban chuyên môn đăng cho bước này sẽ được liệt kê tại đây.</p></div>:<div className="formula-list">{formulaPosts.filter(x=>x.method===selectedStep.method&&x.step===selectedStep.step).map((f,i)=><article className="formula-item" key={i}><b>{f.title}</b><code>{f.algorithm}</code>{f.note&&<p className="muted">{f.note}</p>}</article>)}</div>}</section>:<div className="method-grid">{methods.map(m=><article className="panel method" key={m.name}><span className="tag">{m.level}</span><h2>{m.name}</h2><b>{m.sub}</b><div className="chips">{m.steps.map(s=><button key={s} onClick={()=>setSelectedStep({method:m.name,level:m.level,step:s})}>{s}</button>)}</div></article>)}</div>):
      page==="Thành tích & BXH"?<div className="panel"><h2>Bảng xếp hạng</h2><p className="muted">Bảng xếp hạng sử dụng dữ liệu lượt giải thực tế.</p><Link className="primary" href="/achievements">Mở Thành tích &amp; BXH　→</Link></div>:
      <div className="panel"><h2>{page==="Diễn đàn"?"Thông báo & thảo luận":"Thành viên cốt lõi"}</h2><p className="muted">{page==="Cơ cấu tổ chức"?"Xem cơ chế bàn giao quyền điều hành và lịch sử các nhiệm kỳ Leader của The Scrambled.":"Nội dung sẽ được hiển thị theo quyền thành viên sau khi đăng nhập."}</p>{page==="Cơ cấu tổ chức"&&<Link className="primary leadership-link" href="/account">Quản lý tài khoản & nhân sự　→</Link>}</div>}
    </section>}
    

  </main>;
}