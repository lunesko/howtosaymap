import type {Voice} from "./model";
import waves from "./waves.json";
export type Recording=Voice & {credit?:string;attributionUrl?:string;changes?:string;peaks?:number[]};
type Row={
  id:string; phraseKey:string; phraseText:string; language:string; city:string; cityEn?:string;
  lat:number; lng:number; scope:Voice["scope"]; speakerName?:string; dialect?:string;
  audioUrl:string; durationMs?:number; credit?:string;attributionUrl?:string; source?:string;
  changes?:string; license?:string; licenseUrl?:string;
};
type Translation={language:string;text:string;recordingId?:string;contextUk?:string;contextEn?:string};
export type Details={recordings:Recording[];translations:Translation[]};
export async function details(key:string,signal:AbortSignal):Promise<Details>{
  const res=await fetch("/api/phrases/"+encodeURIComponent(key)+"/details",{signal,cache:"no-store"});
  if(!res.ok)throw Error();
  const data:{recordings:Row[];translations:Translation[]}=await res.json();
  const recordings=data.recordings.map((r):Recording=>{
    const wave=waves[r.id as keyof typeof waves];
    return {
      id:r.id,concept:r.phraseKey,lang:r.language,text:r.phraseText,
      placeUk:r.city,placeEn:r.cityEn||r.city,lat:r.lat,lon:r.lng,scope:r.scope,
      speaker:r.speakerName||"",dialect:r.dialect,media:r.audioUrl,
      credit:r.credit,attributionUrl:r.attributionUrl,source:r.source,changes:r.changes,license:r.license,licenseUrl:r.licenseUrl,
      community:!r.source,peaks:wave?.peaks||undefined,duration:r.durationMs?r.durationMs/1000:wave?.duration||0
    };
  });
  return {recordings,translations:data.translations};
}
export type OwnedStatus = "pending" | "approved" | "rejected" | "deleted";
export type Owned=Record<string,{key:string;label:string;status?:OwnedStatus}>;
export function owned():Owned {
  const result:Owned={};
  try {
    for(const id of Object.keys(localStorage).filter(k=>k.startsWith("atlas.own."))){
      const entry=JSON.parse(localStorage.getItem(id)||"null");
      if(entry?.key)result[id.slice(10)]=entry;
    }
  }catch{}
  return result;
}
export async function refreshOwnedStatuses():Promise<Owned>{
  const current=owned();
  await Promise.all(Object.entries(current).map(async([id,entry])=>{
    try{
      const r=await fetch("/api/recordings/mine",{headers:{"X-Owner-Key":entry.key},cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(r.status===404){current[id]={...entry,status:"deleted"};return;}
      if(r.ok){
        const row=await r.json();
        if(row?.status)current[id]={...entry,status:row.status};
      }
    }catch{}
  }));
  return current;
}

type Receipt={id:string;phraseText:string;city:string};
export function remember(pending:string,token:string,row:Receipt){
  localStorage.setItem("atlas.own."+row.id,JSON.stringify({key:token,label:row.phraseText+" · "+row.city}));
  localStorage.removeItem(pending);
}
export async function recoverUploads(){
  for(const pending of Object.keys(localStorage).filter(k=>k.startsWith("atlas.pending."))){
    try {
      const token=localStorage.getItem(pending);
      if(!token)continue;
      const r=await fetch("/api/recordings/mine",{headers:{"X-Owner-Key":token},cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(r.ok){
        const row=await r.json();
        if(localStorage.getItem(pending)===token)remember(pending,token,row);
      }
      // An earlier POST may still be in flight. Keep its key for another check.
    }catch{}
  }
}
