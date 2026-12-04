// React Bits (reactbits.dev) tarzı animasyon bileşenleri — internetsiz çalışsın diye elle yazıldı.
// SplitText, BlurText, CountUp, SpotlightCard, Reveal, LogoLoop (Marquee), Magnet, ClickSpark
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent } from "react";

/** Harf harf aşağıdan gelen başlık (React Bits: Split Text) */
export function SplitText({ text, delay = 0, step = 28 }: { text: string; delay?: number; step?: number }) {
  let i = 0;
  return (
    <span aria-label={text}>
      {text.split(" ").map((word, wi) => (
        <span key={wi} style={{ display: "inline-block", whiteSpace: "nowrap" }} aria-hidden>
          {[...word].map((ch) => (
            <span key={i} className="split-char" style={{ animationDelay: `${delay + i++ * step}ms` }}>
              {ch}
            </span>
          ))}
          {" "}
        </span>
      ))}
    </span>
  );
}

/** Kelime kelime bulanıklıktan netleşen yazı (React Bits: Blur Text) */
export function BlurText({ text, delay = 0, step = 70 }: { text: string; delay?: number; step?: number }) {
  return (
    <span>
      {text.split(" ").map((w, i) => (
        <span key={i} className="blur-word" style={{ animationDelay: `${delay + i * step}ms` }}>
          {w}&nbsp;
        </span>
      ))}
    </span>
  );
}

/** Ekrana girince içeriği yumuşakça gösterir (React Bits: Animated Content / Fade Content) */
export function Reveal({ children, delay = 0, className = "", style }: { children: ReactNode; delay?: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setIn(true), { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${inView ? "in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms`, ...style }}>
      {children}
    </div>
  );
}

/** Sıfırdan hedefe sayan sayı (React Bits: Count Up) */
export function CountUp({ to, duration = 1600, decimals = 0 }: { to: number; duration?: number; decimals?: number }) {
  const [v, setV] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setV(to * eased);
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, duration]);
  return <span ref={ref}>{v.toFixed(decimals).replace(".", ",")}</span>;
}

/** Fareyi takip eden ışıklı kart (React Bits: Spotlight Card) */
export function SpotlightCard({ children, className = "", onClick, style }: { children: ReactNode; className?: string; onClick?: () => void; style?: CSSProperties }) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <div className={`spotlight ${className}`} onPointerMove={onMove} onClick={onClick} style={style}>
      {children}
    </div>
  );
}

/** Sonsuz kayan yazı şeridi (React Bits: Logo Loop) */
export function LogoLoop({ items }: { items: string[] }) {
  const all = [...items, ...items];
  return (
    <div className="marquee">
      <div className="marquee-track">
        {all.map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
    </div>
  );
}

/** Fareye doğru hafifçe çekilen düğme (React Bits: Magnet) */
export function Magnet({ children, strength = 0.25 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span
      ref={ref}
      style={{ display: "inline-block", transition: "transform 0.25s ease" }}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
      }}
      onPointerLeave={() => {
        if (ref.current) ref.current.style.transform = "";
      }}
    >
      {children}
    </span>
  );
}

/** Tıklanan yerde küçük kıvılcımlar (React Bits: Click Spark) */
export function ClickSpark() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const sparks: { x: number; y: number; a: number; t0: number }[] = [];
    const resize = () => {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    const onClick = (e: MouseEvent) => {
      const now = performance.now();
      for (let i = 0; i < 8; i++) sparks.push({ x: e.clientX, y: e.clientY, a: (i / 8) * Math.PI * 2, t0: now });
    };
    window.addEventListener("click", onClick);
    let raf = 0;
    const loop = (now: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        const t = (now - s.t0) / 420;
        if (t >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const e = 1 - Math.pow(1 - t, 3);
        const r1 = 6 + e * 22, r2 = r1 + 10 * (1 - t);
        ctx.strokeStyle = "#191A23";
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(s.a) * r1, s.y + Math.sin(s.a) * r1);
        ctx.lineTo(s.x + Math.cos(s.a) * r2, s.y + Math.sin(s.a) * r2);
        ctx.stroke();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("click", onClick);
    };
  }, []);
  return <canvas ref={ref} className="spark-layer" />;
}
