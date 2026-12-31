"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {AudioLines, BookOpen, Check, ChevronRight, ExternalLink, Globe, Headphones, Info, Languages, List, MapPin, Mic, Pause, Play, Search, Trash2, Volume2} from "lucide-react";
import {details,owned,recoverUploads,refreshOwnedStatuses,type OwnedStatus,type Recording,type Details} from "./service";
import {geography,customId,formatTime,labels,langName,langOptions,languageColor,matchKey,pick,placeName,wordFor,type Concept,type Ui,type Voice} from "./model";
import WorldMap from "./Map";
import Dialog from "./Dialog";
import RecordVoice from "./RecordVoice";

const params=new URLSearchParams(location.search);
const empty:Details={recordings:[],translations:[]};
const flagNames=(v:Recording,ui:Ui)=>v.dialect?langName(v.lang,ui,v.languageName)+" · "+v.dialect:langName(v.lang,ui,v.languageName);
function Brand({ui,onClick}:{ui:Ui;onClick:()=>void}){
  return <button className="brand" onClick={onClick} aria-label={pick(ui,"Як кажуть? На початок","How to Say? Home")}><img src="/favicon.svg" width="40" height="40" alt=""/><span>{pick(ui,"Як кажуть?","How to Say?")}</span><small>{pick(ui,"How to Say?","Як кажуть?")}</small></button>;
}
function MarkerIcon({lang}:{lang:string}){
  return <span className="lang-icon" style={{"--ink":languageColor(lang)} as React.CSSProperties}>{lang.split("-")[0].toUpperCase()}</span>;
}
function Source({v,ui}:{v:Recording;ui:Ui}) {
  if(!v.source) return null;
  return <div className="source-line"><b>{v.text} · {placeName(v,ui)}</b><span>{v.attributionUrl?<a href={v.attributionUrl} target="_blank" rel="noreferrer">{v.credit||v.speaker}</a>:(v.credit||v.speaker)} · <a href={v.licenseUrl} rel="noreferrer" target="_blank">{v.license}</a></span>{v.changes&&<small>{v.changes}</small>}<a href={v.source} target="_blank" rel="noreferrer">{pick(ui,"Джерело запису","Recording source")} <ExternalLink size={12}/></a></div>;
}
function OtherTranslation({ui,phrase,onBrowse}:{ui:Ui;phrase:string;onBrowse:()=>void}){
  const [from,setFrom]=useState<string>(ui),[to,setTo]=useState<string>(ui==="uk"?"en":"uk"),[value,setValue]=useState(""),[status,setStatus]=useState<"idle"|"busy"|"error">("idle");
  const seq=useRef(0);useEffect(()=>()=>{seq.current++;},[]);
  const tr=(a:string,b:string)=>pick(ui,a,b);
  function changed(set:(v:string)=>void,v:string){seq.current++;set(v);setValue("");setStatus("idle");}
  async function translate(){
    const id=++seq.current;setStatus("busy");setValue("");
    try{
      const args=new URLSearchParams({q:phrase,langpair:from+"|"+to});
      const r=await fetch("https://api.mymemory.translated.net/get?"+args,{signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error();
      const result=await r.json();
      if(id!==seq.current)return;
      const data={text:result.responseData?.translatedText};
      if(Number(result.responseStatus)!==200||typeof data.text!=="string")throw Error();
      const doc=new DOMParser().parseFromString(data.text.replace(/</g,"&lt;"),"text/html");setValue(doc.body.textContent||data.text);setStatus("idle");
    }catch{if(id===seq.current)setStatus("error");}
  }
  return <div className="online-translation"><div className="field-pair">{[[tr("З мови","From"),from,setFrom],[tr("Мовою","Into"),to,setTo]].map((t,i)=><label key={i}>{t[0] as string}<select value={t[1] as string} onChange={e=>changed(t[2] as (s:string)=>void,e.target.value)}>{langOptions.filter(l=>l!=="und").map(l=><option key={l} value={l}>{langName(l,ui)}</option>)}</select></label>)}</div>
    <button className="btn btn-light" type="button" disabled={status==="busy"} onClick={translate}><Languages size={16}/>{status==="busy"?tr("Перекладаємо…","Translating…"):tr("Перекласти","Translate")}</button>
    <small>{tr("Для перекладу текст отримає MyMemory.","The text is sent to MyMemory for translation.")}</small>
    {value&&<div className="remote-result"><strong>{value}</strong><small>MyMemory</small></div>}
    {status==="error"&&<p className="inline-error" role="status">{tr("Сервіс перекладу зараз недоступний. Для запису виберіть фразу зі словника.","Translation is unavailable right now. Select a dictionary phrase to record.")} <button type="button" className="text-action" onClick={onBrowse}>{tr("Обрати зі словника","Browse dictionary")}</button></p>}
  </div>;
}
export default function Atlas({base}:{base:Concept[]}){
  const [catalog,setCatalog]=useState(base);
  const concepts=useMemo(()=>new Map(catalog.map(c=>[c.id,c])),[catalog]);
  const [report,setReport]=useState<"idle"|"sending"|"sent"|"error">("idle");
  const byId=concepts;
  const [ui,setUi]=useState<Ui>("uk"),[query,setQuery]=useState(""),[suggest,showSuggest]=useState(false),[focusIndex,setFocusIndex]=useState(0);
  const [active,setActive]=useState(concepts.get(params.get("phrase")||"")?.id||"hello");
  const [raw,setRaw]=useState(""),[selectedId,setSelectedId]=useState(params.get("voice")||"");
  const [payload,setPayload]=useState<Details>(empty);
  const [loading,setLoading]=useState(true);
  const [networkError,networkFail]=useState(false),[reload,setReload]=useState(0);
  const [tab,setTab]=useState<"voices"|"words">("voices"),[mobileList,showMobileList]=useState(false),[about,setAbout]=useState<"about"|"voice"|"mine"|"catalog"|null>(null),[dialogVoice,setDialogVoice]=useState<Recording|null>(null),[catalogFilter,setCatalogFilter]=useState<"all"|"missing">("all");
  const [record,setRecord]=useState<{lang:string;text?:string}|null>(null);
  const [notice,setNotice]=useState(""),[playing,setPlaying]=useState(false),[duration,setDuration]=useState(0),[time,setTime]=useState(0),[audioError,setAudioError]=useState(false);
  const [mine,setMine]=useState(owned),[deleteBusy,isDeleting]=useState(false);
  useEffect(()=>{
    let live=true;
    const refresh=async(index:boolean)=>{
      if(document.hidden)return;
      void recoverUploads().then(()=>{if(live)setMine(owned());}).catch(()=>{});
      if(!index)return;
      try{
        const response=await fetch("/api/phrases",{cache:"no-store",signal:AbortSignal.timeout(10000)});
        if(!response.ok)return;
        const next:Concept[]=await response.json();
        if(live&&next.some(c=>c.id==="hello"))setCatalog(next);
      }catch{}
    };
    void refresh(reload>0);
    const timer=setInterval(()=>refresh(true),60000);
    return ()=>{live=false;clearInterval(timer);};
  },[reload]);
  const audio=useRef<HTMLAudioElement>(null),nowId=useRef(""),playVersion=useRef(0),searchRef=useRef<HTMLInputElement>(null),listBox=useRef<HTMLElement>(null),autoOpenedPhrase=useRef("");
  const tr=(a:string,b:string)=>pick(ui,a,b);
  const displayWord=(c:Concept)=>c.id.startsWith("user:")?(c.aliases[0]||wordFor(c,ui)):wordFor(c,ui);
  const concept=concepts.get(active)||{id:active,words:{},aliases:[raw]};
  const phrase=displayWord(concept);
  const voices=payload.recordings;
  const selected=voices.find(v=>v.id===selectedId)||voices[0];
  const terms=payload.translations.map(t=>({lang:t.language,text:t.text,
    voice:voices.find(v=>v.id===t.recordingId),context:ui==="uk"?t.contextUk:t.contextEn}));
  const results=useMemo(()=>{
    const q=matchKey(query);if(!q)return Array.from(concepts.values()).slice(0,6);
    const rated=Array.from(concepts.values()).map(c=>{
      const keys=labels(c);return {c,n:keys.includes(q)?0:keys.some(k=>k.startsWith(q))?1:keys.some(k=>k.includes(q))?2:3};
    }).filter(x=>x.n<3).sort((a,b)=>a.n-b.n);
    return rated.slice(0,Math.max(5,rated.filter(x=>x.n===0).length)).map(x=>x.c);
  },[query,concepts]);
  useEffect(()=>{
    try{const val=localStorage.getItem("howtosay.ui");if(val==="en"||val==="uk")setUi(val);
}catch{}
  },[]);
  useEffect(()=>{document.documentElement.lang=ui;},[ui]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),5500);return()=>clearTimeout(t);},[notice]);
  useEffect(()=>{
    if(!concepts.has(active)){setLoading(false);return;}
    const ctrl=new AbortController();
    let pending=false;
    async function refresh(){
      if(pending)return;
      pending=true;
      try{
        const data=await details(active,AbortSignal.any([ctrl.signal,AbortSignal.timeout(12000)]));
        if(ctrl.signal.aborted)return;
        setPayload(data);networkFail(false);
        if(autoOpenedPhrase.current!==active){
          autoOpenedPhrase.current=active;
          if(!data.recordings.length){setTab("words");showMobileList(true);}
        }
      }catch{if(!ctrl.signal.aborted)networkFail(true);}
      finally{pending=false;if(!ctrl.signal.aborted)setLoading(false);}
    }
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},60000);
    return()=>{ctrl.abort();clearInterval(timer);};
  },[active,reload]);
  const queue=useRef<Recording[]>([]);
  const stop=useCallback(()=>{queue.current=[];playVersion.current++;audio.current?.pause();nowId.current="";setPlaying(false);setAudioError(false);setTime(0);setDuration(0);},[]);
  useEffect(()=>{if(!selected||nowId.current&&nowId.current!==selected.id)stop();},[selected?.id,stop]);
  function changeLang(l:Ui){setUi(l);try{localStorage.setItem("howtosay.ui",l);}catch{}}
  function openConcept(c:Concept,push=true){
    const changed=active!==c.id;
    stop();setActive(c.id);setRaw(displayWord(c));setQuery("");showSuggest(false);setFocusIndex(0);searchRef.current?.blur();listBox.current?.scrollTo(0,0);
    if(!changed&&!loading&&!voices.length){setTab("words");showMobileList(true);return;}
    if(changed){setPayload(empty);setLoading(true);networkFail(false);setSelectedId("");}
    const known=concepts.has(c.id);
    setTab(known?"voices":"words");showMobileList(!known);
    const nextUrl=known?"?phrase="+encodeURIComponent(c.id):location.pathname;
    if(push&&changed)history.pushState({phrase:c.id},"",nextUrl);
    else history.replaceState({phrase:c.id},"",nextUrl);
  }
  useEffect(()=>{
    const onPop=()=>{
      const sp=new URLSearchParams(location.search);
      const id=sp.get("phrase")||"hello";
      const target=concepts.get(id)||concepts.get("hello");
      if(target)openConcept(target,false);
      const v=sp.get("voice");
      if(v)setSelectedId(v);
    };
    window.addEventListener("popstate",onPop);
    return()=>window.removeEventListener("popstate",onPop);
  },[concepts,active]);
  function search(value:string){
    const s=value.trim();if(!s)return;
    const q=matchKey(s);if(!q)return;
    const exact=Array.from(concepts.values()).filter(c=>labels(c).includes(q));
    if(exact.length>1){searchRef.current?.focus();showSuggest(true);setFocusIndex(0);return;}
    if(exact.length){openConcept(exact[0]);return;}
    openConcept({id:customId(s),words:{},aliases:[s]});
  }
  function playAll(){
    const [first,...tail]=voices;
    if(!first)return;
    stop();showMobileList(false);
    queue.current=tail;
    playVoice(first,true);
  }
  function playVoice(v:Recording,continuous=false){
    if(!continuous)queue.current=[];
    const a=audio.current;if(!a)return;const same=nowId.current===v.id;
    if(same&&!a.paused){a.pause();return;}
    const version=++playVersion.current;
    setSelectedId(v.id);setAudioError(false);
    if(!same){a.pause();nowId.current=v.id;a.src=v.media;setTime(0);setDuration(v.duration||0);}
    if(a.ended)a.currentTime=0;
    const promise=a.play();if(promise)promise.catch((e:Error)=>{if(version===playVersion.current&&e.name!=="AbortError"){setPlaying(false);setAudioError(true);}});
  }
  function startRecording(lang=ui as string,text?:string){stop();if(!concepts.has(active)){setNotice(tr("Оберіть фразу зі словника для запису.","Select a dictionary phrase to record."));return;}setRecord({lang:langOptions.includes(lang)?lang:"und",text});}
  function saved(){
    setMine(owned());setRecord(null);
    setNotice(tr("Запис надіслано на модерацію.","Recording sent for moderation."));
  }
  async function remove(id:string){
    if(!mine[id]||!confirm(tr("Видалити запис назавжди?","Permanently delete this recording?")))return;
    isDeleting(true);
    try{
      const r=await fetch("/api/recordings/"+encodeURIComponent(id),{method:"DELETE",headers:{"X-Owner-Key":mine[id].key}});
      if(!r.ok&&r.status!==404)throw Error();
      localStorage.removeItem("atlas.own."+id);setMine(owned());stop();setReload(n=>n+1);
    }catch{alert(tr("Не вдалося видалити запис.","Could not remove recording."));}
    finally{isDeleting(false);}
  }
  async function flagRecording(id:string){
    setReport("sending");
    try{
      const res=await fetch("/api/recordings/"+encodeURIComponent(id)+"/report",{method:"POST",signal:AbortSignal.timeout(10000)});
      setReport(res.ok?"sent":"error");
    }catch{setReport("error");}
  }
  async function share(){
    const target=about==="voice"&&dialogVoice?dialogVoice:selected;
    if(!target)return;
    const url=location.origin+"/?"+new URLSearchParams({phrase:active,voice:target.id});
    try{
      if(navigator.share)await navigator.share({url});
      else {await navigator.clipboard.writeText(url);setAbout(null);setNotice(tr("Посилання скопійовано","Link copied"));}
    }catch(e){if((e as Error).name!=="AbortError")window.prompt("URL",url);}
  }
  function openMine(){
    setAbout("mine");
    void refreshOwnedStatuses().then(updated=>setMine(updated)).catch(()=>{});
  }
  const statusLabel=(s?:OwnedStatus)=>s==="approved"?tr("Опубліковано","Published"):s==="rejected"?tr("Відхилено","Rejected"):s==="deleted"?tr("Видалено","Deleted"):tr("На перевірці","Pending");
  const viewedTime=nowId.current===selected?.id?time:0,viewedDuration=(nowId.current===selected?.id?duration:0)||selected?.duration||0;
  const showPlay=playing&&nowId.current===selected?.id;
  const player=selected?<div className="player">
    <button className="player-play" aria-label={showPlay?tr("Пауза","Pause"):tr("Послухати","Listen")+" · "+selected.text} onClick={()=>playVoice(selected)}>{showPlay?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}</button>
    <div className="player-id"><span><MapPin size={13}/>{placeName(selected,ui)}</span><strong dir="auto">{selected.text}</strong><small>{flagNames(selected,ui)}</small></div>
    <div className="player-sound">{audioError?<button className="audio-error" onClick={()=>playVoice(selected)}>{tr("Звук недоступний. Повторити","Audio unavailable. Retry")}</button>:
      <><div className="sound-track" aria-hidden="true">{selected.peaks?.length?selected.peaks.map((n,i)=><i key={i} className={i/selected.peaks!.length<viewedTime/(viewedDuration||1)?"passed":""} style={{height:Math.max(3,n*29)+"px"}}/>):<span className="simple-track"><i style={{width:100*viewedTime/(viewedDuration||1)+"%"}}/></span>}</div><div className="player-time">{formatTime(viewedTime)}{viewedDuration>0&&" / "+formatTime(Math.max(1,Math.ceil(viewedDuration)))}</div></>}
    </div><button className="player-info" aria-label={tr("Про запис і джерело","Recording details and source")} title={tr("Про запис","Recording details")} onClick={()=>{queue.current=[];audio.current?.pause();setReport("idle");setDialogVoice(selected);setAbout("voice");}}><Info size={19}/></button>
  </div>:null;
  return <div className="atlas">
    <header className="topbar"><Brand ui={ui} onClick={()=>openConcept(concepts.get("hello")!)}/>
      <div className="header-actions">
        {Object.keys(mine).length>0&&<button className="about-link" id="mine" aria-label={tr("Мої записи","My recordings")} onClick={openMine}><Headphones size={17}/><span>{tr("Мої записи","My recordings")}</span></button>}<button className="about-link" onClick={()=>setAbout("about")} aria-label={tr("Про атлас","About the atlas")}><BookOpen size={17}/><span>{tr("Про атлас","About")}</span></button>
        <div className="lang-switch" aria-label={tr("Мова інтерфейсу","Interface language")}><button aria-pressed={ui==="uk"} onClick={()=>changeLang("uk")}>UA</button><button aria-pressed={ui==="en"} onClick={()=>changeLang("en")}>EN</button></div>
        <button className="btn btn-primary main-add" onClick={()=>startRecording()}><Mic size={17}/><span className="add-long">{tr("Додати голос","Add a voice")}</span><span className="add-short">{tr("Додати","Add")}</span></button>
      </div>
    </header>
    <main className={"workspace "+(mobileList?"mobile-list":"mobile-map")}>
      <section className="search-pane">
        <h1>{tr("Почуй, як","Hear how the")} <em>{tr("говорить світ","world speaks")}</em></h1>
        <div className="search-area" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))showSuggest(false);}}>
          <form role="search" className="search" onSubmit={e=>{e.preventDefault();if(suggest&&focusIndex>0&&results[focusIndex-1])openConcept(results[focusIndex-1]);else search(query);}}>
            <Search size={19}/><input ref={searchRef} value={query} maxLength={80} role="combobox" aria-label={tr("Пошук слова або фрази","Search for a word or phrase")} aria-expanded={suggest} aria-controls="atlas-suggestions" aria-autocomplete="list" aria-activedescendant={suggest&&focusIndex>0?"suggestion-"+focusIndex:undefined} placeholder={tr("Слово або коротка фраза","Search a word or phrase")} onChange={e=>{setQuery(e.target.value);showSuggest(true);setFocusIndex(0);}} onFocus={()=>showSuggest(true)} onKeyDown={e=>{
              if(e.key==="Escape"){showSuggest(false);return;}
              if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();showSuggest(true);setFocusIndex(i=>e.key==="ArrowDown"?Math.min(results.length,i+1):Math.max(0,i-1));}
            }}/>
            {query?<button type="submit" aria-label={tr("Шукати","Search")}><ChevronRight size={18}/></button>:<span className="search-mark" aria-hidden="true"><AudioLines size={17}/></span>}
          </form>
          {suggest&&<div className="suggestions" role="listbox" id="atlas-suggestions">{results.map((c,i)=><button key={c.id} id={"suggestion-"+(i+1)} role="option" aria-selected={focusIndex===i+1} onMouseDown={e=>e.preventDefault()} onClick={()=>openConcept(c)}><b>{displayWord(c)}</b><span className="suggest-meta"><small>{c.words[ui==="uk"?"en":"uk"]}</small>{typeof c.voiceCount==="number"&&<em className={"voice-pill"+(c.voiceCount===0?" is-empty":"")}>{c.voiceCount>0?c.voiceCount:tr("без голосу","no voice")}</em>}</span></button>)}{query.trim()&&!results.some(c=>labels(c).includes(matchKey(query)))&&<button className="suggest-query" role="option" aria-selected={focusIndex===0} onMouseDown={e=>e.preventDefault()} onClick={()=>search(query)}><Search size={14}/>{tr("Шукати","Search")} «{query.trim()}»</button>}</div>}
        </div>
        <div className="quick">{["hello","thank_you","good_morning"].map(k=><button className={active===k?"active":""} key={k} aria-pressed={active===k} onClick={()=>openConcept(concepts.get(k)!)}>{wordFor(byId.get(k)!,ui)}</button>)}<button type="button" className="quick-all" onClick={()=>{setCatalogFilter("all");setAbout("catalog");}}>{tr("Увесь словник","All phrases")} ({catalog.length})</button></div>
        <div className="mobile-modes"><button aria-pressed={!mobileList} onClick={()=>showMobileList(false)}><Globe size={15}/>{tr("Мапа","Map")}</button><button aria-pressed={mobileList} onClick={()=>showMobileList(true)}><List size={16}/>{tr("Голоси й переклади","Voices & words")}</button></div>
      </section>
      <section className="list-pane" ref={listBox} aria-label={tr("Результати пошуку","Search results")}>
        <div className="phrase-title"><div><span>{tr("Обрана фраза","Selected phrase")}</span><h2 dir="auto">{phrase}</h2></div>{voices.length>0&&<button className="phrase-symbol" onClick={playAll} aria-label={tr("Слухати всі","Play all")} title={tr("Слухати всі","Play all")}><AudioLines size={23}/></button>}</div>
        <div className="result-tabs"><button aria-pressed={tab==="voices"} onClick={()=>setTab("voices")}>{tr("Голоси","Voices")} <b>{voices.length}</b></button><button aria-pressed={tab==="words"} onClick={()=>setTab("words")}>{tr("Переклади","Translations")} <b>{terms.length}</b></button></div>
        <div className="result-scroll">
        {loading?<p className="empty" role="status">{tr("Завантаження…","Loading…")}</p>:networkError&&!voices.length?null:tab==="voices"?voices.length?voices.map(v=><button key={v.id} className={"voice-row "+(selected?.id===v.id?"chosen":"")} onClick={()=>{playVoice(v);showMobileList(false);}} aria-label={tr("Слухати","Listen")+" · "+v.text+" · "+placeName(v,ui)}>
          <MarkerIcon lang={v.lang}/><span className="row-text"><strong dir="auto">{v.text}</strong><small>{flagNames(v,ui)} · {geography(v,ui)}</small></span><span className="row-play">{playing&&nowId.current===v.id?<Pause size={13} fill="currentColor"/>:<Play size={13} fill="currentColor"/>}</span>
        </button>):<div className="empty"><Headphones size={25}/><strong>{tr("Поки немає голосів","No voices yet")}</strong><p>{tr("Станьте першим, хто озвучить цю фразу.","Be the first person to voice this phrase.")}</p><button className="text-action" onClick={()=>startRecording()}><Mic size={15}/>{tr("Додати голос","Add your voice")}</button></div>:
        <>{terms.map(t=><button key={t.lang+"-"+t.text} className="word-row" onClick={()=>{if(t.voice){playVoice(t.voice);showMobileList(false);}else startRecording(t.lang,t.text);}} aria-label={(t.voice?tr("Слухати","Listen"):tr("Озвучити","Record"))+" · "+t.text}>
          <MarkerIcon lang={t.lang}/><span className="row-text"><strong dir="auto">{t.text}</strong><small>{[langName(t.lang,ui),t.context].filter(Boolean).join(" · ")}</small></span>{t.voice?<Volume2 size={16}/>:<Mic size={15}/>}
        </button>)}{!byId.has(active)&&<OtherTranslation key={active} ui={ui} phrase={phrase} onBrowse={()=>{setCatalogFilter("all");setAbout("catalog");}}/>}</>}
        </div>
        {networkError&&<button className="retry-list" onClick={()=>setReload(n=>n+1)}>{tr("Не вдалося оновити спільні записи. Повторити","Could not refresh shared recordings. Retry")}</button>}
      </section>
      <WorldMap ui={ui} voices={voices} selected={selected} onVoice={v=>playVoice(v)} player={player}/>
    </main>
    <audio ref={audio} preload="none" onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>{setPlaying(false);setTime(0);const next=queue.current.shift();if(next)playVoice(next,true);}} onLoadedMetadata={e=>{const d=e.currentTarget.duration;if(Number.isFinite(d))setDuration(d);}} onTimeUpdate={e=>{if(!e.currentTarget.ended)setTime(e.currentTarget.currentTime);}} onError={()=>{if(nowId.current){setPlaying(false);setAudioError(true);}}}/>
    {notice&&<div role="status" className="toast"><Check size={16}/>{notice}</div>}
    {record&&<RecordVoice key={active} ui={ui} concept={concept} initialLang={record.lang} initialText={record.text} onClose={()=>setRecord(null)} onSaved={saved}/>}
    {about&&<Dialog title={about==="mine"?tr("Мої записи","My recordings"):about==="catalog"?tr("Словник фраз","Phrase dictionary"):about==="about"?tr("Про атлас","About the atlas"):tr("Про запис","Recording details")} close={()=>{if(!deleteBusy)setAbout(null);}} label={tr("Закрити","Close")}>
      {about==="catalog"?<div className="about-content">
        <div className="catalog-filters" role="tablist" aria-label={tr("Фільтр словника","Dictionary filter")}>
          <button type="button" aria-pressed={catalogFilter==="all"} onClick={()=>setCatalogFilter("all")}>{tr("Усі","All")} ({catalog.length})</button>
          <button type="button" aria-pressed={catalogFilter==="missing"} onClick={()=>setCatalogFilter("missing")}>{tr("Потрібен голос","Needs voice")} ({catalog.filter(c=>(c.voiceCount??0)===0).length})</button>
        </div>
        <div className="catalog-list">
          {catalog.filter(c=>catalogFilter==="all"||(c.voiceCount??0)===0).map(c=><button key={c.id} type="button" className={"catalog-row"+(active===c.id?" active":"")} onClick={()=>{openConcept(c);setAbout(null);}}>
            <span><strong>{displayWord(c)}</strong><small>{c.words[ui==="uk"?"en":"uk"]}</small></span>
            <em className={"voice-pill"+((c.voiceCount??0)===0?" is-empty":"")}>{(c.voiceCount??0)>0?c.voiceCount:tr("Потрібен голос","Needs voice")}</em>
          </button>)}
        </div>
      </div>:about==="mine"?<div id="owned" className="about-content">
        {Object.entries(mine).map(([id,m])=><p key={id}>{m.label} · <small>{statusLabel(m.status)}</small> <button className="text-action remove" disabled={deleteBusy} onClick={()=>remove(id)}><Trash2 size={15}/>{tr("Видалити","Delete")}</button></p>)}
        {!Object.keys(mine).length&&tr("Немає записів","No recordings")}
      </div>:about==="about"?<div className="about-content"><p>{tr("«Як кажуть?» збирає голоси людей на одній мапі. Знайдіть фразу, послухайте її в різних місцях або додайте власне звучання.","How to Say? brings people’s voices together on one map. Find a phrase, listen across places, or add your own voice.")}</p>
        <div className="about-counts"><span><b>{base.length}</b>{tr("фраз у словнику","dictionary phrases")}</span><span><b>{voices.length}</b>{tr("голосів для цієї фрази","voices for this phrase")}</span></div>
        <p>{tr("Точка позначає місто, регіон або країну, яку вказує джерело. Для мовного ареалу показано орієнтир. Точки поруч об’єднані в групу.","Pins represent a city, region or country given by a source. Language-area markers are approximate. Nearby recordings are grouped.")}</p>
        <details><summary>{tr("Диктори, джерела та ліцензії","Speakers, sources and licences")}</summary>{voices.map(v=><Source key={v.id} v={v} ui={ui}/>)}</details>
        <a href={ui==="uk"?"/privacy.html":"/privacy.html#en"}>{tr("Конфіденційність","Privacy")}</a><p className="fine">{tr("Картографічні дані","Map data")} · <a target="_blank" rel="noreferrer" href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth, public domain</a></p>
      </div>:dialogVoice&&<div className="about-content"><h3 dir="auto">{dialogVoice.text}</h3><p>{flagNames(dialogVoice,ui)} · {placeName(dialogVoice,ui)}</p>
        <p>{tr("Диктор","Speaker")} · <b>{dialogVoice.speaker||tr("Учасник атласу","Atlas contributor")}</b></p>
        <p className="fine">{dialogVoice.community?tr("Місце вибрав автор запису.","The contributor chose this location."):dialogVoice.scope==="area"?tr("Позначено мовний ареал. Місто диктора невідоме.","Language area only. The speaker’s city is unknown."):dialogVoice.scope==="country"?tr("Точка представляє країну. Місто диктора не встановлено.","This pin represents a country. The speaker’s city is unknown."):dialogVoice.scope==="region"?tr("Точка представляє регіон походження запису.","This pin represents the recording’s region."):tr("Місто вказане в джерелі запису.","The recording source identifies this city.")}</p>
        <Source v={dialogVoice} ui={ui}/>
        <p role="status">{report==="sent"?tr("Скаргу передано модератору.","Report sent to the moderator."):
          <button className="text-action" disabled={report==="sending"} onClick={()=>flagRecording(dialogVoice.id)}>
            {report==="error"?tr("Помилка. Повторити скаргу","Failed. Retry report"):tr("Поскаржитися на запис","Report this recording")}
          </button>}</p><button className="text-action" onClick={share}>{tr("Поділитися","Share")}</button></div>}
    </Dialog>}
  </div>;
}
