"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {X} from "lucide-react";
export default function Dialog({title,close,label,children,wide=false}:{title:string;close:()=>void;label:string;children:ReactNode;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  const callback=useRef(close);callback.current=close;
  useEffect(()=>{const d=ref.current;if(!d)return;const focus=document.activeElement as HTMLElement|null;d.showModal();
    const cancel=(e:Event)=>{e.preventDefault();callback.current();};d.addEventListener("cancel",cancel);
    return()=>{d.removeEventListener("cancel",cancel);d.close();focus?.focus();};},[]);
  return <dialog ref={ref} className={"dialog"+(wide?" dialog-wide":"")} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="dialog-body"><div className="dialog-head"><h2>{title}</h2><button type="button" aria-label={label} className="plain-icon" onClick={close}><X size={21}/></button></div>{children}</div>
  </dialog>;
}
