import { useEffect, useState, type ReactNode } from "react";
import { fmt } from "../utils/math";

/** Kaydırma çubuğu (slider) */
export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  digits?: number;
  hint?: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min, max, step = 1, unit = "", digits = 0, hint, onChange } = props;
  return (
    <label className="slider">
      <span className="slider-top">
        <span>{label}</span>
        <b>
          {fmt(value, digits)}
          {unit && <small> {unit}</small>}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <span className="slider-hint">{hint}</span>}
    </label>
  );
}

/** Seçenek düğmeleri (segment) */
export function Seg<T extends string | number>(props: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {props.options.map((o) => (
        <button key={String(o.value)} className={"btn" + (o.value === props.value ? " on" : "")} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Btn(props: { children: ReactNode; onClick: () => void; primary?: boolean; on?: boolean; title?: string }) {
  return (
    <button className={"btn" + (props.primary ? " primary" : "") + (props.on ? " on" : "")} onClick={props.onClick} title={props.title}>
      {props.children}
    </button>
  );
}

/** Canlı değer kutusu */
export function Readout(props: { children: ReactNode; tone?: "good" | "bad" | "warn" }) {
  return <div className={"readout" + (props.tone ? " " + props.tone : "")}>{props.children}</div>;
}

/** Bileşeni belirli aralıklarla yeniden çizdirir (canlı sayılar için). */
export function useTick(ms = 200) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
