import { useState, type ReactNode } from "react";
import { Icon } from "./Icons";

/** "Matematiği aç" kartı — açılınca limon rengine döner (Positivus "çalışma süreci" akordeonu gibi). */
export function MathBox({ children, title = "Matematiği aç", sub = "Bu deneyin arkasındaki formüller" }: { children: ReactNode; title?: string; sub?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={"mathbox" + (open ? " open" : "")}>
      <button className="mathbox-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="no">∑</span>
        <span className="tt">
          {open ? "Matematiği gizle" : title}
          <small>{sub}</small>
        </span>
        <span className="pm">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="mathbox-body">{children}</div>}
    </div>
  );
}

/** Bir deney kartı */
export function Demo(props: { title: string; sub?: ReactNode; children: ReactNode; label?: string }) {
  return (
    <div className="card demo">
      <div className="card-head">
        <div>
          <div className="demo-label">{props.label ?? "Canlı deney"}</div>
          <h3 style={{ marginTop: 6 }}>{props.title}</h3>
          {props.sub && <div className="sub">{props.sub}</div>}
        </div>
        <span className="chip">
          <span className="pulse" /> canlı hesaplanıyor
        </span>
      </div>
      {props.children}
    </div>
  );
}

/** "Gerçek araçlarda" koyu kartı */
export function RealCard({ children }: { children: ReactNode }) {
  return (
    <div className="card ink real-card">
      <div className="ic">
        <Icon name="car" size={30} />
      </div>
      <div>
        <h4>Gerçek araçlarda</h4>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** Başlıktaki bir kelimeyi limon kutuyla vurgular */
export function Highlight({ text, mark }: { text: string; mark?: string }) {
  if (!mark || !text.includes(mark)) return <>{text}</>;
  const [a, b] = text.split(mark);
  return (
    <>
      {a}
      <span className="hl">{mark}</span>
      {b}
    </>
  );
}
