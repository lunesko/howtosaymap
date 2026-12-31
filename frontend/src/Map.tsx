"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Globe, Layers, LocateFixed, Minus, Plus } from "lucide-react";
import {languageColor, pick, placeName, type Ui, type Voice} from "./model";

type World = { countries:{id:string;d:string}[] };
let cartography:Promise<World>|undefined;
function getWorld():Promise<World> {
  if(!cartography) cartography=fetch("/geo/world.json").then(r=>{if(!r.ok)throw Error();return r.json() as Promise<World>;}).catch(e=>{cartography=undefined; throw e;});
  return cartography;
}
export function useWorld(){
  const [world,set]=useState<World|null>(null),[error,fail]=useState(false),[attempt,retry]=useState(0);
  useEffect(()=>{let live=true;fail(false);getWorld().then(v=>{if(live)set(v);}).catch(()=>{if(live)fail(true);});return()=>{live=false;};},[attempt]);
  return {world,error,retry:()=>retry(a=>a+1)};
}
const oceans=[
  {x:-137,y:0,uk:"ТИХИЙ ОКЕАН",en:"PACIFIC OCEAN"},
  {x:-37,y:16,uk:"АТЛАНТИЧНИЙ ОКЕАН",en:"ATLANTIC OCEAN"},
  {x:78,y:-29,uk:"ІНДІЙСЬКИЙ ОКЕАН",en:"INDIAN OCEAN"},
  {x:162,y:9,uk:"ТИХИЙ ОКЕАН",en:"PACIFIC OCEAN"},
];
const continents=[
  {x:-104,y:51,uk:"ПІВНІЧНА АМЕРИКА",en:"NORTH AMERICA"},
  {x:-63,y:-13,uk:"ПІВДЕННА АМЕРИКА",en:"SOUTH AMERICA"},
  {x:20,y:4,uk:"АФРИКА",en:"AFRICA"},
  {x:88,y:52,uk:"АЗІЯ",en:"ASIA"},
  {x:135,y:-24,uk:"АВСТРАЛІЯ",en:"AUSTRALIA"},
];
export function MiniMap({lat,lon,onPick,ui}:{lat:number|null;lon:number|null;onPick:(lat:number,lon:number)=>void;ui:Ui}) {
  const {world,error,retry}=useWorld();
  return <div className="mini-map">
    <svg viewBox="0 0 360 180" role="img" aria-label={pick(ui,"Вибір приблизної точки на карті","Choose the approximate point on the map")} onClick={e=>{
      const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());if(p.x>=0&&p.x<=360&&p.y>=0&&p.y<=180)onPick(Math.round((90-p.y)*100)/100,Math.round((p.x-180)*100)/100);
    }}>
      {world?.countries.map(c=><path key={c.id} d={c.d} fill="#f5f2e3" stroke="#a5b8ac" strokeWidth=".27" fillRule="evenodd"/>)}
      {lat!==null&&lon!==null&&<circle cx={180+lon} cy={90-lat} r="3" fill="#a6412a" stroke="white" strokeWidth="1.2"/>}
    </svg>
    {error&&<button type="button" onClick={retry}>{pick(ui,"Завантажити мапу","Load map")}</button>}
  </div>;
}
const initial={lon:7,lat:13,z:1};
const cap=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
type Point={x:number;y:number;voices:Voice[]};
export default function WorldMap({voices,selected,ui,onVoice,player}:{voices:Voice[];selected?:Voice;ui:Ui;onVoice:(v:Voice)=>void;player:React.ReactNode}) {
  const box=useRef<HTMLDivElement>(null);
  const dragRef=useRef<HTMLDivElement>(null);
  const {world,error,retry}=useWorld();
  const [size,resize]=useState({w:950,h:640}),[view,setView]=useState(initial);
  const [expanded,expand]=useState<Point|null>(null);
  const drag=useRef<{x:number;y:number;lon:number;lat:number}|null>(null);
  const pointers=useRef<Map<number,{x:number;y:number}>>(new Map());
  const pinch=useRef<{dist:number;z:number}|null>(null);
  const latestView=useRef(view);latestView.current=view;
  useLayoutEffect(()=>{if(!box.current)return;
    const ro=new ResizeObserver(([r])=>resize({w:r.contentRect.width,h:r.contentRect.height}));
    ro.observe(box.current);return()=>ro.disconnect();},[]);
  useEffect(()=>{expand(null);setView(initial);},[voices[0]?.concept]);
  const {w,h}=size;
  const compact=w<580;
  const bottom=player ? (compact?86:105) : 24;
  const contentH=Math.max(120,h-bottom-38);
  const scale=Math.max(.72,Math.min(w/(compact?302:342),contentH/(compact?133:140)))*view.z;
  const cx=w*.5,cy=40+contentH*.48;
  const viewGeom=useRef({cx,cy,scale});viewGeom.current={cx,cy,scale};
  useEffect(()=>{
    const el=dragRef.current;if(!el)return;
    const onWheel=(e:WheelEvent)=>{
      e.preventDefault();
      expand(null);
      const rect=el.getBoundingClientRect();
      const {cx:curCx,cy:curCy,scale:curScale}=viewGeom.current;
      const dx=e.clientX-rect.left-curCx;
      const dy=e.clientY-rect.top-curCy;
      const factor=e.deltaY<0?1.25:1/1.25;
      setView(s=>{
        const nextZ=cap(s.z*factor,1,12);
        const applied=nextZ/s.z;
        const nextScale=curScale*applied;
        const lonAt=s.lon+dx/curScale;
        const latAt=s.lat-dy/curScale;
        return {lon:cap(lonAt-dx/nextScale,-180,180),lat:cap(latAt+dy/nextScale,-64,79),z:nextZ};
      });
    };
    el.addEventListener("wheel",onWheel,{passive:false});
    return()=>el.removeEventListener("wheel",onWheel);
  },[]);
  const project=(lon:number,lat:number)=>({x:cx+(lon-view.lon)*scale,y:cy+(view.lat-lat)*scale});
  const groups=useMemo(()=>{
    const out:Point[]=[];
    const ordered=[...voices].sort((a,b)=>Number(b.id===selected?.id)-Number(a.id===selected?.id));
    for(const v of ordered){
      const p={x:cx+(v.lon-view.lon)*scale,y:cy+(view.lat-v.lat)*scale};
      if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
      const parent=out.find(g=>Math.hypot(g.x-p.x,g.y-p.y)<(compact?27:29));
      if(parent)parent.voices.push(v); else out.push({...p,voices:[v]});
    }
    return out;
  },[voices,selected?.id,cx,cy,view,scale,w,h,compact]);
  const zoom=(k:number)=>{expand(null);setView(s=>({...s,z:cap(s.z*k,1,12)}));};
  const reset=()=>{expand(null);setView(initial);};
  const cls="world-land";
  const endPointer=(id:number)=>{
    pointers.current.delete(id);
    pinch.current=null;
    if(pointers.current.size===1){
      const rem=Array.from(pointers.current.values())[0];
      drag.current={x:rem.x,y:rem.y,lon:latestView.current.lon,lat:latestView.current.lat};
    }else{
      drag.current=null;
    }
  };
  return <section className="map-pane" ref={box} aria-label={pick(ui,"Мапа голосів","Voice map")}>
    <div ref={dragRef} className="map-drag" onPointerDown={e=>{if(e.pointerType==="mouse"&&e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);expand(null);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.current.size===2){const [a,b]=Array.from(pointers.current.values());pinch.current={dist:Math.hypot(a.x-b.x,a.y-b.y),z:latestView.current.z};drag.current=null;}else{drag.current={x:e.clientX,y:e.clientY,lon:latestView.current.lon,lat:latestView.current.lat};}}}
      onPointerMove={e=>{if(!pointers.current.has(e.pointerId))return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.current.size===2&&pinch.current&&pinch.current.dist>0){const [a,b]=Array.from(pointers.current.values());const dist=Math.hypot(a.x-b.x,a.y-b.y);setView(s=>({...s,z:cap(pinch.current!.z*(dist/pinch.current!.dist),1,12)}));return;}const d=drag.current;if(d)setView(s=>({...s,lon:cap(d.lon-(e.clientX-d.x)/scale,-180,180),lat:cap(d.lat+(e.clientY-d.y)/scale,-64,79)}));}}
      onPointerUp={e=>endPointer(e.pointerId)} onPointerCancel={e=>endPointer(e.pointerId)}
      onDoubleClick={e=>{const r=e.currentTarget.getBoundingClientRect();setView(s=>({lon:cap(s.lon+(e.clientX-r.left-cx)/scale,-180,180),lat:cap(s.lat-(e.clientY-r.top-cy)/scale,-70,80),z:cap(s.z*1.8,1,12)}));}}>
      <svg viewBox={"0 0 "+w+" "+h} className="world-graphic" aria-hidden="true">
        <g transform={"translate("+cx+" "+cy+") scale("+scale+") translate("+(-180-view.lon)+" "+(-90+view.lat)+")"}>
          <path className="graticule" d={Array.from({length:25},(_,i)=>"M"+i*15+" 0v180").join(" ")+Array.from({length:13},(_,i)=>"M0 "+i*15+"h360").join(" ")} />
          {world?.countries.map(c=><path className={cls} key={c.id} d={c.d} fillRule="evenodd"/>)}
          <path className="country-grid" d={Array.from({length:13},(_,i)=>"M"+i*30+" 0v180").join(" ")+Array.from({length:7},(_,i)=>"M0 "+i*30+"h360").join(" ")}/>
        </g>
        {[...oceans,...continents].map((o,i)=>{const pos=project(o.x,o.y);return <text key={i} x={pos.x} y={pos.y} className={i<oceans.length?"ocean-name":"continent-name"} textAnchor="middle">{ui==="uk"?o.uk:o.en}</text>;})}
      </svg>
    </div>
    <div className="map-meta"><span className="map-meta-symbol"><Layers size={16}/></span><span>{pick(ui,"Мапа голосів","Voice map")}</span><i></i><b>{voices.length}</b></div>
    <div className="compass" title={pick(ui,"Північ","North")} aria-hidden="true"><span>N</span><svg viewBox="0 0 24 30"><path d="M12 2L19 25 12 20Z" fill="#42625b"/><path d="M12 2L5 25 12 20Z" fill="#f7f8ed" stroke="#42625b" strokeWidth="1"/></svg></div>
    <div className="pin-layer">{groups.map(g=>{const v=g.voices[0];const sel=g.voices.some(a=>a.id===selected?.id);
      return <button key={v.id} className={"pin "+(sel?"pin-active":"")} title={g.voices.map(a=>a.text+" · "+placeName(a,ui)).join(" / ")}
        aria-label={g.voices.length>1?pick(ui,"Вибрати запис","Choose a voice")+" ("+g.voices.length+")":v.text+" · "+placeName(v,ui)}
        style={{left:g.x,top:g.y,"--pin":sel?"#ac4d32":languageColor(v.lang)} as React.CSSProperties}
        onClick={()=>{if(g.voices.length>1){expand(g);}else {expand(null);onVoice(v);}}}>
        <span className="pin-body">{g.voices.length>1?<b>{g.voices.length}</b>:<svg viewBox="0 0 14 14"><path d="M2 5v4m3-7v10m3-8v6m3-5v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>}</span>
        {sel&&!expanded&&<span className={"pin-label "+(g.x>w-125?"pin-label-left":"")}>{placeName(v,ui)}</span>}
      </button>;})}</div>
    {expanded&&<div className="cluster-pop" onKeyDown={e=>{if(e.key==="Escape")expand(null);}} style={{left:cap(expanded.x,96,w-96),top:cap(expanded.y+18,55,Math.max(65,h-222))}}>
      <div><strong>{pick(ui,"Записи поруч","Nearby voices")}</strong><button type="button" aria-label={pick(ui,"Закрити","Close")} onClick={()=>expand(null)}>×</button></div>
      {expanded.voices.map(v=><button key={v.id} onClick={()=>{expand(null);onVoice(v);}}><b>{v.text}</b><small>{placeName(v,ui)}</small></button>)}
    </div>}
    {error&&<button className="retry-map" onClick={retry}>{pick(ui,"Повторити завантаження мапи","Retry loading the map")}</button>}
    <div className="map-tools"><button aria-label={pick(ui,"Збільшити масштаб","Zoom in")} disabled={view.z>=12} onClick={()=>zoom(1.65)}><Plus size={18}/></button><button aria-label={pick(ui,"Зменшити масштаб","Zoom out")} disabled={view.z<=1} onClick={()=>zoom(1/1.65)}><Minus size={18}/></button><button aria-label={pick(ui,"Показати весь світ","Show the world")} onClick={reset}><LocateFixed size={18}/></button></div>
    {player}
    <div className="map-credit"><Globe size={11}/><a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a></div>
  </section>;
}
