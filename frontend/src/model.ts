export type Ui = "uk" | "en";
export type Place = { uk: string; en: string; lat: number; lon: number };
export type Concept = { id: string; words: Record<string, string>; aliases: string[] };

export type Voice = {
  id: string; concept: string; lang: string; text: string;
  placeUk: string; placeEn: string; scope: "city" | "region" | "country" | "area";
  lat: number; lon: number; speaker: string; media: string;
  source?: string; license?: string; licenseUrl?: string; duration?: number;
  dialect?: string; languageName?: string; phrase?: string; community?: boolean;
};

export const MAX_AUDIO = 1 * 1024 * 1024;
export const MAX_SECONDS = 10;
export const langOptions = ["uk","en","pl","de","fr","es","it","pt","ja","zh","sw","ar","hi","bn","ko","tr","nl","sv","da","no","fi","et","lv","lt","cs","sk","ro","hu","el","he","fa","ka","hy","az","kk","uz","id","vi","th","tl","bg","hr","sr","sl","ca","eu","cy","ga","gsw","is","be","ru","yi","crh","und"];
export const pick = (ui:Ui, uk:string, en:string) => ui === "uk" ? uk : en;
export const normalize = (s:string) => s.normalize("NFKC").toLowerCase().trim().replace(/[’‘`ʼ']/gu,"'").replace(/[\p{P}\p{Z}\s]+/gu," ").trim();
export const matchKey = (s:string) => normalize(s).normalize("NFD").replace(/\p{M}+/gu,"");
export const customId = (s:string) => "user:"+normalize(s);

export function langName(code:string, ui:Ui, other?:string) {
  if (code.toLowerCase().split("-")[0] === "gsw") return pick(ui,"Швейцарська німецька","Swiss German");
  if (other) return other;
  if (code === "und") return pick(ui,"Інша мова","Other language");
  try {
    const name = new Intl.DisplayNames([ui],{type:"language"}).of(code);
    if (name) return name[0].toLocaleUpperCase(ui)+name.slice(1);
  } catch { /* Preserve valid names from contributors with uncommon language tags. */ }
  return code.toUpperCase();
}
export const placeName = (v:Voice,ui:Ui) => ui === "uk" ? v.placeUk : v.placeEn;
export function wordFor(c:Concept, ui:Ui) { return c.words[ui] || c.words.en || c.words.uk || Object.values(c.words)[0] || ""; }
export function labels(c:Concept) {return [...Object.values(c.words),...c.aliases].map(matchKey).filter(Boolean);}
export function formatTime(seconds:number) { const n=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0;return Math.floor(n/60)+":"+String(n%60).padStart(2,"0"); }
export function languageColor(lang:string) {
  const colors:Record<string,string>={uk:"#bb5839",en:"#276e6a",pl:"#786182",de:"#927744",fr:"#677793",es:"#ac663d",pt:"#547d58",ja:"#a45a77",zh:"#896149",sw:"#467b83",it:"#697744"};
  return colors[lang.split("-")[0]] || "#557774";
}

export function geography(v:Voice,ui:Ui) {
  const types = {city:["місто","city"],region:["регіон","region"],country:["країна","country"],area:["мовний ареал","language area"]};
  return placeName(v,ui)+" · "+types[v.scope][ui==="uk"?0:1];
}
export function contextLabel(concept:string, lang:string, text:string, ui:Ui) {
  if(concept !== "hello") return "";
  const variants:Record<string,string> = {
    "fr:salut":pick(ui,"неформально","informal"),
    "fr:bonjour":pick(ui,"нейтрально","neutral"),
    "pt:ola":pick(ui,"Португалія · PT","Portugal · PT"),
    "pt:oi":pick(ui,"Бразилія · BR","Brazil · BR")
  };
  return variants[lang+":"+matchKey(text)] || "";
}
