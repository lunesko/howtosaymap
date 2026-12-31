import {createRoot} from "react-dom/client";
import Atlas from "./Atlas";
import type {Concept} from "./model";

const root=createRoot(document.getElementById("root")!);
async function boot() {
  try {
    const res=await fetch("/api/phrases",{signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error();
    const base:Concept[]=await res.json();
    if(!base.some(p=>p.id==="hello"))throw Error();
    root.render(<Atlas base={base}/>);
  } catch {
    root.render(<div className="empty" role="alert">Словник недоступний / Dictionary unavailable
      <button className="btn btn-primary" onClick={boot}>Повторити / Retry</button></div>);
  }
}
root.render(<div className="empty">Як кажуть? / How to Say?</div>);
void boot();
