import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { BUILDINGS, ROOMS, STATUS_ORDER, checkRateLimit, computeConfidence, makeReport, rankRooms, nextRoomFreeTime, heatmapPrior, type Feature, type RoomType, type Status, type Report } from "@/lib/rooms";
import { useReports, type Sync } from "@/hooks/use-reports";

export const Route = createFileRoute("/")({ head: () => ({ meta: [{ title: "Free Rooms — find a free room" }, { name: "description", content: "Trusted campus room availability during exam week." }] }), component: Index });

const LABEL: Record<Status,string> = { free:"Free",likely:"Likely free",unknown:"Unconfirmed",taken:"Taken",class:"In class",closed:"Closed" };
const MARK: Record<Status,string> = { free:"●",likely:"◐",unknown:"?",taken:"■",class:"▲",closed:"✕" };
const FEAT: Record<Feature,string> = { power:"Power",pcs:"Computers",board:"Whiteboard" };
const SYNC: Record<Sync,string> = { connecting:"Connecting",live:"Live",local:"This device only",unreachable:"Can't reach shared data" };
type Claim = { roomId:string; until:number };

function loadQRCode(): Promise<void> {
  return new Promise((resolve,reject) => {
    if ((window as any).QRCode) return resolve();
    const s=document.createElement("script"); s.src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"; s.onload=()=>resolve(); s.onerror=()=>reject(new Error("QR library unavailable")); document.head.appendChild(s);
  });
}

function safeGet(key:string):string|null { try{return localStorage.getItem(key)}catch{return null} }
function safeSet(key:string,value:string){try{localStorage.setItem(key,value)}catch{}}

function Index(){
  const {reports,sync,submit}=useReports();
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(t)},[]);
  const [dark,setDark]=useState(()=>safeGet("fr-theme")==="dark");
  useEffect(()=>{document.documentElement.classList.toggle("dark",dark);safeSet("fr-theme",dark?"dark":"light")},[dark]);
  const [bld,setBld]=useState("all"), [type,setType]=useState<"all"|RoomType>("all");
  const [feats,setFeats]=useState<Feature[]>([]), [minSeats,setMinSeats]=useState(0), [open,setOpen]=useState<string|null>(null);
  const [claim,setClaim]=useState<Claim|null>(()=>{try{const x=JSON.parse(safeGet("fr-claim")||"null");return x&&typeof x.roomId==="string"&&typeof x.until==="number"&&x.until>Date.now()?x:null}catch{return null}});
  const [toast,setToast]=useState<string|null>(null);
  const [finder,setFinder]=useState(false), [people,setPeople]=useState(1), [duration,setDuration]=useState(60), [need,setNeed]=useState<Feature[]>([]), [preferred,setPreferred]=useState("all");
  const [notifyRoom,setNotifyRoom]=useState("all"), [sensor,setSensor]=useState(false), [qrSheet,setQrSheet]=useState(location.hash==="#qr-sheet");
  const [hashRoom,setHashRoom]=useState(location.hash.match(/^#room-[a-z0-9-]+$/)?.[0].slice(6)||null);
  const qrRef=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{const fn=()=>{setHashRoom(location.hash.match(/^#room-[a-z0-9-]+$/)?.[0].slice(6)||null);setQrSheet(location.hash==="#qr-sheet")};window.addEventListener("hashchange",fn);return()=>window.removeEventListener("hashchange",fn)},[]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(null),3000);return()=>clearTimeout(t)},[toast]);

  useEffect(()=>{if(!qrSheet)return;let cancelled=false;loadQRCode().then(()=>{if(cancelled||!qrRef.current)return;qrRef.current.querySelectorAll("[data-qr]").forEach((el:Element)=>{el.innerHTML="";new (window as any).QRCode(el,{text:`${location.origin}${location.pathname}#room-${el.getAttribute("data-qr")}`,width:120,height:120,correctLevel:(window as any).QRCode.CorrectLevel.M})})}).catch(()=>setToast("QR library unavailable"));return()=>{cancelled=true}},[qrSheet]);

  const all=useMemo(()=>ROOMS.map(room=>{const building=BUILDINGS.find(b=>b.id===room.building)!;const confidence=computeConfidence(room,building,reports[room.id]??[],now,sensor);return {room,building,confidence}}),[reports,now,sensor]);
  const freeCount=all.filter(x=>x.confidence.status==="free"||x.confidence.status==="likely").length;
  const shown=all.filter(({room,confidence})=>(bld==="all"||room.building===bld)&&(type==="all"||room.type===type)&&feats.every(f=>room.features.includes(f))&&room.seats>=minSeats).sort((a,b)=>STATUS_ORDER.indexOf(a.confidence.status)-STATUS_ORDER.indexOf(b.confidence.status));
  const groups=BUILDINGS.map(b=>({b,items:shown.filter(x=>x.room.building===b.id)})).filter(g=>g.items.length);

  const saveClaim=(c:Claim|null)=>{setClaim(c);safeSet("fr-claim",c?JSON.stringify(c):"null")};
  const report=async(roomId:string,type:"using"|"empty"|"full",minutes=60)=>{
    const key=`fr-rate-${roomId}`, hourKey="fr-rate-hour";
    let history:number[]=[];try{history=JSON.parse(safeGet(key)||"[]")}catch{}
    if(!Array.isArray(history))history=[];
    const check=checkRateLimit(history.concat(JSON.parse(safeGet(hourKey)||"[]") as number[]),now);
    if(!check.allowed){setToast(`Please wait ${Math.ceil(check.retryAfter/60000)} minute(s)`);return}
    if(type==="using"&&claim&&claim.until>now&&claim.roomId!==roomId){setToast("You already have an active claim in another room");return}
    const rep=makeReport(type,now,minutes);
    await submit(roomId,rep);
    if(type==="using")saveClaim({roomId,until:rep.until});else if(claim?.roomId===roomId)saveClaim(null);
    const roomHistory=[now,...history].slice(0,10);safeSet(key,JSON.stringify(roomHistory));
    let hour:number[]=[];try{hour=JSON.parse(safeGet(hourKey)||"[]")}catch{};safeSet(hourKey,JSON.stringify([now,...(Array.isArray(hour)?hour:[])].slice(0,10)));
    setToast(type==="using"?`Marked in use for ${minutes} min`:type==="empty"?"Thanks — marked empty":"Thanks — marked full");setOpen(null);
  };

  useEffect(()=>{if(!claim||claim.until<=now)return;const left=claim.until-now;if(left>5*60000)return;const t=setTimeout(()=>{},0);return()=>clearTimeout(t)},[claim,now]);
  const activeClaim=claim&&claim.until>now?claim:null;
  const nudge=activeClaim&&activeClaim.until-now<=5*60000&&activeClaim.until>now;
  const claimedRoom=activeClaim?ROOMS.find(r=>r.id===activeClaim.roomId):null;

  const matches=useMemo(()=>rankRooms({people,durationMinutes:duration,features:need,building:preferred},reports,now,sensor).slice(0,3),[people,duration,need,preferred,reports,now,sensor]);

  const previousStatuses = useRef<Record<string, Status>>({});
  useEffect(() => {
    if (notifyRoom === "off") return;
    const freed = all.filter(({ room, confidence }) => {
      const was = previousStatuses.current[room.id];
      const isFree = confidence.status === "free" || confidence.status === "likely";
      const matches = notifyRoom === "all" || notifyRoom === room.id;
      return matches && isFree && !!was && was !== confidence.status && (was === "taken" || was === "class" || was === "unknown");
    });
    all.forEach(({ room, confidence }) => { previousStatuses.current[room.id] = confidence.status; });
    if (freed[0]) setToast(`${freed[0].room.name} is free now`);
  }, [all, notifyRoom]);

  if(qrSheet)return <QRSheet onClose={()=>{location.hash="";setQrSheet(false)}} qrRef={qrRef} />;
  if(hashRoom){const room=ROOMS.find(r=>r.id===hashRoom);if(room)return <QRCheckIn room={room} onReport={(kind)=>report(room.id,kind,kind==="using"?60:20)} onClose={()=>{location.hash="";setHashRoom(null)}} />}

  return <div className="mx-auto max-w-[760px] px-4 pb-20">
    {nudge&&claimedRoom&&<section role="alert" className="mt-3 rounded-2xl border-2 border-primary bg-primary/10 p-4"><p className="font-bold">Still in {claimedRoom.name}?</p><div className="mt-3 grid grid-cols-2 gap-2"><button className="min-h-12 rounded-xl bg-primary px-3 font-bold text-primary-foreground" onClick={()=>report(claimedRoom.id,"using",30)}>Yes, 30 more min</button><button className="min-h-12 rounded-xl border border-border bg-card px-3 font-bold" onClick={()=>report(claimedRoom.id,"empty",20)}>I'm leaving</button></div></section>}
    {activeClaim&&claimedRoom&&!nudge&&<section className="mt-3 flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 p-3"><div><p className="text-xs font-bold uppercase text-muted-foreground">My room</p><p className="font-semibold">{claimedRoom.name} · until {new Date(activeClaim.until).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</p></div><button className="min-h-11 rounded-xl border border-border bg-card px-3 font-bold" onClick={()=>report(claimedRoom.id,"empty",20)}>I've left</button></section>}

    <header className="flex items-center justify-between py-4"><div><h1 className="text-xl font-extrabold">Free Rooms</h1><p className="text-xs text-muted-foreground">Exam week · sample campus data</p></div><div className="flex gap-2"><button aria-label="Toggle dark mode" className="min-h-10 rounded-full border border-border bg-card px-3" onClick={()=>setDark(v=>!v)}>{dark?"☀":"☾"}</button><span className="flex min-h-10 items-center rounded-full border border-border bg-card px-3 text-xs">● {SYNC[sync]}</span></div></header>

    <section className="rounded-3xl bg-primary p-5 text-primary-foreground"><div className="flex items-end justify-between"><div><p className="text-sm font-medium">Free right now</p><p className="text-7xl font-black leading-none">{freeCount}</p></div><button className="min-h-12 rounded-xl bg-primary-foreground px-4 font-bold text-primary" onClick={()=>setFinder(v=>!v)}>Find me a room</button></div></section>

    {finder&&<section className="mt-3 rounded-2xl border border-border bg-card p-4"><h2 className="font-bold">Find me a room</h2><div className="mt-3 space-y-4"><Choice label="How many?" values={[{v:1,l:"1"},{v:4,l:"2–4"},{v:8,l:"5–8"},{v:9,l:"9+"}]} selected={people} on={setPeople}/><Choice label="How long?" values={[{v:30,l:"30 min"},{v:60,l:"1 h"},{v:120,l:"2 h"},{v:180,l:"3 h+"}]} selected={duration} on={setDuration}/><div><p className="mb-2 text-sm font-semibold">What do you need?</p><div className="flex flex-wrap gap-2">{(["power","pcs","board"] as Feature[]).map(f=><button key={f} className={pill(need.includes(f))} onClick={()=>setNeed(v=>v.includes(f)?v.filter(x=>x!==f):[...v,f])}>{FEAT[f]}</button>)}</div></div><label className="block text-sm font-semibold">Chosen building<select className="mt-2 min-h-11 w-full rounded-xl border border-border bg-background px-3" value={preferred} onChange={e=>setPreferred(e.target.value)}><option value="all">No preference</option>{BUILDINGS.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><div className="grid gap-2">{matches.map((m,i)=><article key={m.room.id} className="rounded-xl border border-border p-3"><div className="flex justify-between gap-2"><b>{i===0?"Best match":i===1?"Alternative 1":"Alternative 2"}: {m.room.name}</b><b>{m.confidence.score}%</b></div><p className="mt-1 text-sm text-muted-foreground">Free until {new Date(m.freeUntil).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})} · {m.reasons.join(" · ")}</p></article>)}</div></div></section>}

    <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Buildings">{[{id:"all",name:"All"},...BUILDINGS].map(b=>{const count=all.filter(x=>(b.id==="all"||x.room.building===b.id)&&(x.confidence.status==="free"||x.confidence.status==="likely")).length;return <button key={b.id} className={pill(bld===b.id)} onClick={()=>setBld(b.id)}>{b.name} <b>{count}</b></button>})}</nav>
    <div className="mt-3 flex flex-wrap gap-2"><select aria-label="Room type" className={pill(false)} value={type} onChange={e=>setType(e.target.value as typeof type)}><option value="all">All types</option><option value="study">Study rooms</option><option value="lab">Labs</option><option value="seminar">Seminar rooms</option></select>{(["power","pcs","board"] as Feature[]).map(f=><button key={f} className={pill(feats.includes(f))} onClick={()=>setFeats(v=>v.includes(f)?v.filter(x=>x!==f):[...v,f])}>{FEAT[f]}</button>)}</div>

    <main className="mt-5 space-y-6">{groups.map(({b,items})=> <section key={b.id}><h2 className="mb-2 text-sm font-bold uppercase text-muted-foreground">{b.name} · {items.filter(x=>x.confidence.status==="free"||x.confidence.status==="likely").length} free</h2><ul className="space-y-2">{items.map(({room,building,confidence})=>{const freeUntil=nextRoomFreeTime(room,building,now);const h=heatmapPrior(room,new Date(now).getDay(),new Date(now).getHours());return <li key={room.id} className="overflow-hidden rounded-2xl border border-border bg-card"><button className="block w-full p-4 text-left" onClick={()=>setOpen(v=>v===room.id?null:room.id)}><div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{room.name}</p><p className="text-xs text-muted-foreground">Floor {room.floor} · {room.seats} seats · {room.features.map(f=>FEAT[f]).join(", ")}</p></div><span className="rounded-full border border-border px-2 py-1 text-xs font-bold">{MARK[confidence.status]} {LABEL[confidence.status]}</span></div><div className="mt-3"><div className="mb-1 flex justify-between text-xs"><span>Free probability</span><b>{confidence.score}%</b></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{width:`${confidence.score}%`}} /></div></div><p className="mt-2 text-sm">{confidence.status==="taken"||confidence.status==="class"?`Likely free around ${new Date(freeUntil).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`:`Free until ${new Date(freeUntil).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`}</p><p className="mt-1 text-xs text-muted-foreground">{confidence.evidenceText}</p>{confidence.sources.length>0&&<p className="mt-1 text-[11px] text-muted-foreground">Sources: {[...new Set(confidence.sources.map(s=>s.source==="sensor"?"simulated sensor":s.source))].join(" · ")}</p>}<div className="mt-2 flex h-1.5 gap-0.5" title="Sample hourly history">{[8,10,12,14,16,18,20].map(hour=>{const c=heatmapPrior(room,new Date(now).getDay(),hour);const pct=c.free/(c.free+c.taken);return <span key={hour} className="flex-1 rounded-sm bg-primary" style={{opacity:.15+pct*.85}}/>})}</div></li>})}</ul></section>)}</main>

    <section className="mt-6 rounded-2xl border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">Tell me when a room frees up</p><p className="text-xs text-muted-foreground">Alerts only work while this page is open.</p></div><select className={pill(false)} value={notifyRoom} onChange={e=>setNotifyRoom(e.target.value)}><option value="off">Off</option><option value="all">Any room</option>{ROOMS.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></div></section>

    <section className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-card p-4"><div><p className="font-bold">Simulated sensor</p><p className="text-xs text-muted-foreground">Demo a door/wifi occupancy source.</p></div><button className={pill(sensor)} aria-pressed={sensor} onClick={()=>setSensor(v=>!v)}>{sensor?"On":"Off"}</button></section>

    <footer className="mt-8 border-t border-border pt-5 text-xs text-muted-foreground"><div className="flex flex-wrap gap-3"><button onClick={()=>{location.hash="qr-sheet";setQrSheet(true)}} className="font-bold underline">Printable QR sheet</button><Link to="/dashboard" className="font-bold underline">Facilities dashboard</Link></div><p className="mt-3">All rooms and timetable data are sample data. Reports are anonymous, expire, and should not be treated as guaranteed occupancy.</p></footer>
    {toast&&<div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-xl bg-foreground px-4 py-3 text-center text-sm font-bold text-background shadow-lg">{toast}</div>}
  </div>
}

function pill(on:boolean){return `min-h-10 shrink-0 rounded-full border px-3 text-sm ${on?"border-primary bg-primary text-primary-foreground":"border-border bg-card"}`}
function Choice({label,values,selected,on}:{label:string;values:{v:number,l:string}[];selected:number;on:(v:number)=>void}){return <div><p className="mb-2 text-sm font-semibold">{label}</p><div className="grid grid-cols-4 gap-2">{values.map(x=><button key={x.v} className={`${pill(selected===x.v)} !min-h-12 !w-full`} onClick={()=>on(x.v)}>{x.l}</button>)}</div></div>}

function QRCheckIn({room,onReport,onClose}:{room:any;onReport:(kind:"using"|"empty"|"full")=>void;onClose:()=>void}){return <main className="fixed inset-0 z-50 overflow-auto bg-background p-5"><div className="mx-auto max-w-md"><button className="min-h-11 text-sm font-bold" onClick={onClose}>← Back to all rooms</button><h1 className="mt-8 text-3xl font-black">{room.name}</h1><p className="mt-2 text-muted-foreground">Tap once. No account, no name.</p><div className="mt-8 grid gap-3"><button className="min-h-20 rounded-2xl bg-primary text-xl font-black text-primary-foreground" onClick={()=>onReport("using")}>I'm here (1 h)</button><button className="min-h-20 rounded-2xl border-2 border-st-free text-xl font-black" onClick={()=>onReport("empty")}>It's empty</button><button className="min-h-20 rounded-2xl border-2 border-st-taken text-xl font-black" onClick={()=>onReport("full")}>It's full</button></div></main>}

function QRSheet({onClose,qrRef}:{onClose:()=>void;qrRef:React.RefObject<HTMLDivElement|null>}){return <main ref={qrRef} className="min-h-screen bg-white p-6 text-black"><div className="mb-6 flex justify-between print:hidden"><button onClick={onClose}>← Back</button><button className="rounded-xl border px-4 py-2 font-bold" onClick={()=>window.print()}>Print</button></div><h1 className="text-2xl font-black">Free Rooms — QR check-in sheet</h1><p className="mb-6 text-sm">Sample campus rooms. Scan to report current availability.</p><div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{ROOMS.map(r=><section key={r.id} className="break-inside-avoid rounded-xl border border-gray-300 p-3 text-center"><p className="mb-2 text-sm font-bold">{r.name}</p><div data-qr={r.id} className="mx-auto flex min-h-[120px] w-[120px] justify-center"/><p className="mt-2 text-xs">#room-{r.id}</p></section>)}</div></main>}
