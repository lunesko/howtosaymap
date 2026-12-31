"use client";
import {useEffect,useRef,useState} from "react";
import {MapPin, Mic, Square, Upload, Check, RotateCcw} from "lucide-react";
import {remember} from "./service";
import {MAX_AUDIO,MAX_SECONDS,formatTime,langName,langOptions,matchKey,pick,wordFor,type Ui,type Voice,type Concept,type Place} from "./model";

import placesData from "./places.json";
import Dialog from "./Dialog";
import {MiniMap} from "./Map";

const places:Place[]=placesData;
const COUNTRY_ALIASES:Record<string,string[]>={
  "United Kingdom":["uk","gb","britain","great britain","британія","великобританія"],
  "United States":["usa","us","сша","сполучені штати","сполучені штати америки","united states of america"],
  "United Arab Emirates":["uae","оае","об'єднані арабські емірати"],
  "Czechia":["czech republic","чеська республіка"],
  "Turkey":["türkiye","turkiye"],
  "South Africa":["південно-африканська республіка","південно африканська республіка","south african republic","rsa"],
  "South Korea":["republic of korea","корея","korea"]
};
function countryMatchesPlace(countryValue:string,place:Place){
  const key=matchKey(countryValue);
  if(!key)return false;
  const accepted=[place.countryUk,place.countryEn,...(COUNTRY_ALIASES[place.countryEn]||[])].map(matchKey);
  return accepted.includes(key);
}
type Clip={blob:Blob;duration:number};
async function fileDuration(file:File) {
  const url=URL.createObjectURL(file);
  try{
    const d=await new Promise<number>((resolve)=>{
      const audio=new Audio();let timer:ReturnType<typeof setTimeout>;
      const done=(s:number)=>{clearTimeout(timer);audio.onloadedmetadata=null;audio.onerror=null;audio.removeAttribute("src");resolve(s);};
      timer=setTimeout(()=>done(NaN),3500);audio.onloadedmetadata=()=>done(audio.duration);audio.onerror=()=>done(NaN);audio.preload="metadata";audio.src=url;
    });
    if(Number.isFinite(d)&&d>0)return d;
    const ctx=new AudioContext();
    try{return (await ctx.decodeAudioData(await file.arrayBuffer())).duration;}finally{await ctx.close();}
  }finally{URL.revokeObjectURL(url);}
}
export default function RecordVoice({ui,concept,initialLang,initialText,onClose,onSaved}:{ui:Ui;concept:Concept;initialLang:string;initialText?:string;onClose:()=>void;onSaved:()=>void}) {
  const tr=(uk:string,en:string)=>pick(ui,uk,en);
  const phrase=concept.id.startsWith("user:") ? (concept.aliases[0]||wordFor(concept,ui)) : wordFor(concept,ui);
  const [lang,setLang]=useState(initialLang),[text,setText]=useState(initialText??concept.words[initialLang]??"");
  const [languageName,setName]=useState(""),[location,setLocation]=useState(""),[lat,setLat]=useState<number|null>(null),[lon,setLon]=useState<number|null>(null);
  const [country,setCountry]=useState(""),[scope,setScope]=useState("city");
  const [matchedPlace,setMatchedPlace]=useState<Place|null>(null),[manualPin,setManualPin]=useState(false);
  const [mapOpen,setMapOpen]=useState(false),[dialect,setDialect]=useState(""),[speaker,setSpeaker]=useState("");
  const [clip,setClip]=useState<Clip|null>(null),[preview,setPreview]=useState(""),[phase,setPhase]=useState<"idle"|"request"|"record"|"file"|"send">("idle");
  const [seconds,setSeconds]=useState(0),[consent,setConsent]=useState(false),[error,setError]=useState("");
  const rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),live=useRef(true),timer=useRef<ReturnType<typeof setInterval>|null>(null);
  const requestKey=useRef<{id:string;token:string}|null>(null);
  const busy=phase!=="idle";
  const stopStreams=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(timer.current)clearInterval(timer.current);timer.current=null;};
  useEffect(()=>{live.current=true;return()=>{live.current=false;if(rec.current?.state==="recording")rec.current.stop();stopStreams();};},[]);
  useEffect(()=>{if(!clip){setPreview("");return;}const url=URL.createObjectURL(clip.blob);setPreview(url);return()=>URL.revokeObjectURL(url);},[clip]);
  function setPlace(value:string){
    setLocation(value);const key=matchKey(value);
    const p=places.find(x=>matchKey(x.uk)===key||matchKey(x.en)===key);
    setMatchedPlace(p??null);setManualPin(false);
    setLat(p?.lat??null);setLon(p?.lon??null);
    if(p&&!country.trim())setCountry(ui==="uk"?p.countryUk:p.countryEn);
  }
  const placeMismatch=Boolean(scope==="city"&&matchedPlace&&!manualPin&&country.trim()&&!countryMatchesPlace(country,matchedPlace));
  function changeLanguage(newLang:string){
    if(!text||text===concept.words[lang])setText(concept.words[newLang]||"");
    setLang(newLang);if(newLang!=="und")setName("");
  }
  async function record(){
    setError("");
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){
      setError(tr("Цей браузер не підтримує запис. Можна вибрати аудіофайл нижче.","This browser cannot record. Choose an audio file below."));return;
    }
    setPhase("request");
    try {
      const s=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!live.current){s.getTracks().forEach(t=>t.stop());return;}
      stream.current=s;
      const mime=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus","audio/webm"].find(m=>MediaRecorder.isTypeSupported(m));
      const r=new MediaRecorder(s,mime?{mimeType:mime}:undefined);rec.current=r;
      const parts:BlobPart[]=[];const started=performance.now();let failed=false;
      r.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
      r.onerror=()=>{failed=true;stopStreams();if(live.current){setPhase("idle");setError(tr("Запис перервався. Спробуйте ще раз.","Recording stopped unexpectedly. Please try again."));}};
      r.onstop=()=>{const duration=Math.min(MAX_SECONDS,(performance.now()-started)/1000);stopStreams();rec.current=null;
        if(!live.current)return;setPhase("idle");if(failed)return;
        const blob=new Blob(parts,{type:r.mimeType||mime||"audio/webm"});
        if(!blob.size||duration<.3){setError(tr("Запис надто короткий. Повторіть фразу.","That recording was too short. Try the phrase again."));return;}
        if(blob.size>MAX_AUDIO){setError(tr("Файл завеликий. Зробіть коротший запис.","The file is too large. Make a shorter recording."));return;}
        setClip({blob,duration});requestKey.current=null;
      };
      r.start(250);setSeconds(0);setPhase("record");
      timer.current=setInterval(()=>{const t=(performance.now()-started)/1000;setSeconds(Math.floor(t));if(t>=MAX_SECONDS-0.4&&r.state==="recording")r.stop();},125);
    }catch(e){
      stopStreams();if(!live.current)return;setPhase("idle");
      setError(e instanceof DOMException&&e.name==="NotAllowedError"
        ?tr("Доступ до мікрофона вимкнено. Дозвольте його в браузері або виберіть аудіофайл.","Microphone access was denied. Allow it in your browser or choose an audio file.")
        :tr("Мікрофон недоступний. Можна додати готовий аудіофайл.","Microphone unavailable. You can upload an audio file."));
    }
  }
  async function filePicked(file?:File){
    if(!file)return;setError("");setPhase("file");
    try{
      if(file.size>MAX_AUDIO)throw new Error("size");
      const duration=await fileDuration(file);
      if(!live.current)return;
      if(!Number.isFinite(duration)||duration<.3||duration>MAX_SECONDS)throw new Error("duration");
      setClip({blob:file,duration:Math.min(MAX_SECONDS,duration)});requestKey.current=null;
    }catch(e){if(live.current)setError(e instanceof Error&&e.message==="size"?tr("Ліміт файлу — 1 МБ.","File limit is 1 MB."):tr("Оберіть звуковий файл тривалістю до 10 секунд.","Choose a playable audio file up to 10 seconds long."));}
    finally{if(live.current)setPhase("idle");}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy)return;
    if(!text.trim()||!location.trim()||!country.trim()){
      setError(tr("Перевірте мову та фразу. Текст не відповідає вибраному варіанту.","Check the language and phrase. The text does not match your selection."));return;
    }
    if(lat===null||lon===null){setMapOpen(true);setError(tr("Оберіть місто зі списку або позначте точку на мапі.","Choose a listed city or mark its location on the map."));return;}
    if(placeMismatch&&matchedPlace){setMapOpen(true);setError(tr(`«${matchedPlace.uk}» — це ${matchedPlace.countryUk}. Виправте країну або позначте інше місце на мапі.`,`${matchedPlace.en} is in ${matchedPlace.countryEn}. Update the country or mark another location on the map.`));return;}
    if(!clip){setError(tr("Запишіть свій голос або виберіть аудіофайл.","Record your voice or choose an audio file."));return;}
    if(!consent)return;
    setPhase("send");setError("");
    try {

      const k=requestKey.current??{id:crypto.randomUUID(),token:crypto.randomUUID()};requestKey.current=k;
      const pending="atlas.pending."+k.id;
      try{localStorage.setItem(pending,k.token);}
      catch{setPhase("idle");setError(tr("Дозвольте зберігання ключа в браузері перед надсиланням.","Allow browser storage to keep your deletion key before uploading."));return;}
      const f=new FormData();
      const fields={ownershipKey:k.token,phraseKey:concept.id,phraseText:text.trim(),
        language:lang==="und"?languageName.trim():lang,scope,country:country.trim(),
        city:location.trim(),lat:String(lat),lng:String(lon),dialect:dialect.trim(),
        speakerName:speaker.trim(),consent:"true",durationMs:String(Math.round(clip.duration*1000))};
      Object.entries(fields).forEach(([name,value])=>f.set(name,value));
      f.set("audio",clip.blob,"voice.webm");
      const response=await fetch("/api/recordings",{method:"POST",body:f,signal:AbortSignal.timeout(30000)});
      if(!response.ok){
        if([400,413,415,422].includes(response.status))localStorage.removeItem(pending);
        setPhase("idle");setError(response.status===429?tr("Зачекайте хвилину й повторіть.","Wait a minute and retry."):
          tr("Перевірте мову, фразу й тривалість аудіо.","Check language, phrase and audio duration.")+" ("+response.status+")");return;
      }
      const saved=await response.json();
      remember(pending,k.token,saved);
      onSaved();
    }catch(e){if(live.current){setPhase("idle");setError(e instanceof Error&&e.message==="format"?tr("Формат не підтримується. Оберіть MP3, WAV, OGG, WebM або M4A.","Unsupported format. Choose MP3, WAV, OGG, WebM, or M4A."):tr("Не вдалося зберегти. Запис залишився тут, можна повторити.","Could not save. Your recording is still here to retry."));}}
  }
  const initialTextVal=initialText??concept.words[initialLang]??"";
  const dirty=Boolean(clip||text!==initialTextVal||location.trim()||country.trim()||dialect.trim()||speaker.trim());
  const close=()=>{
    if(phase==="send")return;
    if(dirty&&!confirm(tr("Закрити форму? Незбережені дані та запис буде втрачено.","Close the form? Unsaved input and recording will be lost.")))return;
    onClose();
  };
  return <Dialog title={tr("Додати свій голос","Add your voice")} close={close} label={tr("Закрити","Close")} wide>
    <form onSubmit={save} className="record-form">
      <p className="form-context">{tr("Фраза","Phrase")} <b>«{phrase}»</b></p>
      <fieldset disabled={phase==="send"}>
        <div className="field-pair"><label>{tr("Мова запису","Recording language")}<select value={lang} onChange={e=>changeLanguage(e.target.value)}>{langOptions.map(l=><option key={l} value={l}>{langName(l,ui)}</option>)}</select></label>
        <label>{tr("Як ви це кажете?","How do you say it?")}<input value={text} onChange={e=>setText(e.target.value)} maxLength={80} required placeholder={tr("Ваш варіант","Your translation")}/></label></div>
        {lang==="und"&&<label>{tr("Код мови (ISO)","Language code (ISO)")}<input required maxLength={20} value={languageName} onChange={e=>setName(e.target.value)}/></label>}
        <div className="field-pair">
          <label>{tr("Країна","Country")}<input value={country} maxLength={60} required onChange={e=>setCountry(e.target.value)}/></label>
          <label>{tr("Тип місця","Location type")}<select value={scope} onChange={e=>setScope(e.target.value)}>
            <option value="city">{tr("Місто","City")}</option><option value="region">{tr("Регіон","Region")}</option>
            <option value="country">{tr("Країна","Country")}</option><option value="area">{tr("Мовний ареал","Language area")}</option>
          </select></label></div>
        <label>{tr("Місто або місцевість","City or locality")}<input list="atlas-places" value={location} onChange={e=>setPlace(e.target.value)} required maxLength={60} placeholder={tr("Наприклад, Харків","For example, Kharkiv")}/></label>
        <datalist id="atlas-places">{places.map(p=><option value={p[ui]} key={p.en}/>)}</datalist>
        <button className="text-action place-action" type="button" onClick={()=>setMapOpen(!mapOpen)}><MapPin size={14}/>{lat===null||lon===null?tr("Позначити місце на мапі","Mark a location on the map"):tr("Місце позначено","Location marked")+` (${lat.toFixed(2)}, ${lon.toFixed(2)})`}{lat!==null&&lon!==null&&<Check size={14}/>}</button>
        {placeMismatch&&matchedPlace&&<p className="inline-error place-warning" role="status">{tr(`«${matchedPlace.uk}» — це ${matchedPlace.countryUk}. Виправте країну або позначте інше місце на мапі.`,`${matchedPlace.en} is in ${matchedPlace.countryEn}. Update the country or mark another location on the map.`)} <button type="button" className="text-action" onClick={()=>{setCountry(ui==="uk"?matchedPlace.countryUk:matchedPlace.countryEn);setError("");}}>{tr(`Встановити «${matchedPlace.countryUk}»`,`Set to ${matchedPlace.countryEn}`)}</button></p>}
        {mapOpen&&<div className="map-picker"><p>{tr("Торкніться мапи або введіть приблизні координати.","Tap the map or enter approximate coordinates.")}</p><MiniMap ui={ui} lat={lat} lon={lon} onPick={(a,b)=>{setLat(a);setLon(b);setManualPin(true);}}/>
          <div className="field-pair"><label>{tr("Широта","Latitude")}<input type="number" min="-90" max="90" step="any" value={lat??""} onChange={e=>{setLat(e.target.value===""?null:Number(e.target.value));setManualPin(true);}}/></label><label>{tr("Довгота","Longitude")}<input type="number" min="-180" max="180" step="any" value={lon??""} onChange={e=>{setLon(e.target.value===""?null:Number(e.target.value));setManualPin(true);}}/></label></div></div>}
        <details className="optional-fields"><summary>{tr("Ім’я та діалект","Name and dialect")} <small>{tr("за бажанням","optional")}</small></summary><div className="field-pair"><label>{tr("Ім’я або псевдонім","Name or alias")}<input maxLength={48} value={speaker} onChange={e=>setSpeaker(e.target.value)}/></label><label>{tr("Діалект","Dialect")}<input maxLength={60} value={dialect} onChange={e=>setDialect(e.target.value)}/></label></div></details>
        <div className="record-box"><div className="record-box-head"><b>{tr("Ваш запис","Your recording")}</b><span>{tr("до 10 с · 1 МБ","up to 10 s · 1 MB")}</span></div>
          {preview&&<audio controls src={preview} aria-label={tr("Прослухати свій запис","Review your recording")}/>}
          <div className="record-actions">
            {phase==="record"?<button className="btn recording" type="button" onClick={()=>{if(rec.current?.state==="recording")rec.current.stop();}}><Square size={14} fill="currentColor"/>{tr("Зупинити","Stop")} {formatTime(seconds)}</button>:<button type="button" className="btn btn-light" onClick={record} disabled={busy}>{clip?<RotateCcw size={16}/>:<Mic size={16}/>} {phase==="request"?tr("Очікуємо доступ…","Waiting for access…"):clip?tr("Перезаписати","Record again"):tr("Записати","Record")}</button>}
            <label className={"file-action"+(busy?" is-disabled":"")}><Upload size={15}/>{phase==="file"?tr("Читання…","Reading…"):tr("Аудіофайл","Audio file")}<input type="file" accept="audio/*,.webm,.ogg,.m4a,.mp3,.wav" disabled={busy} onChange={e=>{void filePicked(e.target.files?.[0]);e.target.value="";}}/></label>
          </div>
        </div>
        <a href={ui==="uk"?"/privacy.html":"/privacy.html#en"} target="_blank" rel="noopener">{tr("Умови й приватність","Terms and privacy")}</a>
        <label className="consent"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>{tr("Це мій голос. Я погоджуюся, щоб відвідувачі атласу могли почути запис.","This is my voice. I agree to let visitors to the atlas listen to the recording.")}</span></label>
        {error&&<p role="alert" className="inline-error">{error}</p>}
        <button className="btn btn-primary form-submit" type="submit" disabled={busy}>{phase==="send"?tr("Збереження…","Saving…"):tr("Надіслати на модерацію","Submit for moderation")}</button>
      </fieldset>
    </form>
  </Dialog>;
}
