import {Component, type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import Atlas from "./Atlas";
import type {Concept} from "./model";

class ErrorBoundary extends Component<{children: ReactNode}, {hasError: boolean}> {
  state = {hasError: false};
  static getDerivedStateFromError() { return {hasError: true}; }
  render() {
    if (this.state.hasError) {
      return <div className="empty" role="alert">
        Сталася непередбачена помилка / Something went wrong
        <button className="btn btn-primary" type="button" onClick={() => location.reload()}>Оновити / Reload</button>
      </div>;
    }
    return this.props.children;
  }
}

const root=createRoot(document.getElementById("root")!);
async function boot() {
  try {
    const res=await fetch("/api/phrases",{signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error();
    const base:Concept[]=await res.json();
    if(!base.some(p=>p.id==="hello"))throw Error();
    root.render(<ErrorBoundary><Atlas base={base}/></ErrorBoundary>);
  } catch {
    root.render(<div className="empty" role="alert">Словник недоступний / Dictionary unavailable
      <button className="btn btn-primary" onClick={boot}>Повторити / Retry</button></div>);
  }
}
root.render(<div className="empty">Як кажуть? / How to Say?</div>);
void boot();
