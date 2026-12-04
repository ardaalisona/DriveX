import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Slider } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { drawCarTop, label } from "../../utils/draw";
import { fmt } from "../../utils/math";

const S = 10; // 1 metre = 10 piksel
const MAXR = 400; // en fazla 40 m
const CAR = { x: 170, y: 205 };
const LIGHT = 299_792_458; // ışık hızı (m/s)

type Obj =
  | { kind: "c"; x: number; y: number; r: number; color: string; ad: string }
  | { kind: "b"; x: number; y: number; w: number; h: number; color: string; ad: string };

function makeWorld(t: number): Obj[] {
  return [
    { kind: "b", x: 360, y: 186, w: 82, h: 36, color: "#5A5C6E", ad: "Araç" },
    { kind: "b", x: 520, y: 22, w: 210, h: 92, color: "#3A3C4C", ad: "Bina" },
    { kind: "b", x: 250, y: 300, w: 78, h: 34, color: "#5A5C6E", ad: "Park etmiş araç" },
    { kind: "b", x: 22, y: 40, w: 14, h: 330, color: "#3A3C4C", ad: "Duvar" },
    { kind: "c", x: 480, y: 290 + 55 * Math.sin(t * 0.7), r: 7, color: C.warn, ad: "Yaya" },
    { kind: "c", x: 650, y: 300, r: 22, color: "#3E4A2E", ad: "Ağaç" },
    { kind: "c", x: 300, y: 92, r: 6, color: "#8A8C99", ad: "Direk" },
  ];
}

/** Işın bir nesneye çarpıyor mu? Çarpıyorsa uzaklığı (piksel) döndür. */
function hit(ox: number, oy: number, dx: number, dy: number, o: Obj): number {
  if (o.kind === "c") {
    const fx = ox - o.x, fy = oy - o.y;
    const b = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - o.r * o.r;
    const disc = b * b - c;
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : Infinity;
  }
  // kutu: "slab" yöntemi
  let tmin = -Infinity, tmax = Infinity;
  for (const [o0, d, lo, hi] of [
    [ox, dx, o.x, o.x + o.w],
    [oy, dy, o.y, o.y + o.h],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (o0 < lo || o0 > hi) return Infinity;
    } else {
      let t1 = (lo - o0) / d, t2 = (hi - o0) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin > 0 ? tmin : Infinity;
}

function cast(world: Obj[], ang: number) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let best = Infinity;
  for (const o of world) best = Math.min(best, hit(CAR.x, CAR.y, dx, dy, o));
  return best <= MAXR ? best : Infinity;
}

type Pt = { x: number; y: number; age: number; d: number };

export function LidarDemo() {
  const [rays, setRays] = useState(240);
  const [showWorld, setShowWorld] = useState(true);
  const [pulse, setPulse] = useState<{ d: number } | null>(null);
  const st = useRef({ t: 0, ang: 0, acc: 0, pts: [] as Pt[], pulse: null as null | { ang: number; d: number; t0: number } });
  const REV = 1.2; // saniyede 1,2 tur

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    s.t += dt;
    const world = makeWorld(s.t);
    // dönen tarayıcı: bu karede kaç ışın atılacak?
    const a0 = s.ang;
    s.ang += Math.PI * 2 * REV * dt;
    s.acc += rays * REV * dt;
    const n = Math.floor(s.acc);
    s.acc -= n;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((s.ang - a0) * (i + 1)) / n;
      const d = cast(world, a);
      if (Number.isFinite(d)) s.pts.push({ x: CAR.x + Math.cos(a) * d, y: CAR.y + Math.sin(a) * d, age: 0, d });
    }
    const life = 1 / REV;
    for (const p of s.pts) p.age += dt;
    s.pts = s.pts.filter((p) => p.age < life);

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    // menzil halkaları
    ctx.strokeStyle = "#2B2D3A";
    ctx.lineWidth = 1;
    for (let r = 100; r <= MAXR; r += 100) {
      ctx.beginPath();
      ctx.arc(CAR.x, CAR.y, r, 0, Math.PI * 2);
      ctx.stroke();
      label(ctx, `${r / S} m`, CAR.x + r + 4, CAR.y - 8, "#3A3C4C", 11);
    }
    if (showWorld) {
      for (const o of world) {
        ctx.fillStyle = o.color;
        ctx.globalAlpha = 0.55;
        if (o.kind === "c") {
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.globalAlpha = 1;
        const lx = o.kind === "c" ? o.x : o.x + o.w / 2;
        const ly = o.kind === "c" ? o.y - o.r - 10 : o.y - 9;
        label(ctx, o.ad, lx, ly, C.muted, 11, "center");
      }
    }
    // tarama ışını
    ctx.strokeStyle = "rgba(185,255,102,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CAR.x, CAR.y);
    ctx.lineTo(CAR.x + Math.cos(s.ang) * MAXR, CAR.y + Math.sin(s.ang) * MAXR);
    ctx.stroke();
    // nokta bulutu
    for (const p of s.pts) {
      const a = 1 - (p.age / life) * 0.7;
      ctx.fillStyle = p.d < 80 ? `rgba(255,107,107,${a})` : `rgba(185,255,102,${a * (1 - 0.5 * (p.d / MAXR))})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    drawCarTop(ctx, CAR.x, CAR.y, 0, 46, 22, C.kara);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(CAR.x, CAR.y, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // tek lazer atışı (milyar kez yavaşlatılmış)
    if (s.pulse) {
      const T = 0.7;
      const el = s.t - s.pulse.t0;
      const d = Number.isFinite(s.pulse.d) ? s.pulse.d : MAXR;
      let r: number;
      if (el < T) r = (el / T) * d;
      else if (el < 2 * T && Number.isFinite(s.pulse.d)) r = (1 - (el - T) / T) * d;
      else r = -1;
      const cx = Math.cos(s.pulse.ang), cy = Math.sin(s.pulse.ang);
      ctx.strokeStyle = "rgba(185,255,102,0.5)";
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(CAR.x, CAR.y);
      ctx.lineTo(CAR.x + cx * d, CAR.y + cy * d);
      ctx.stroke();
      ctx.setLineDash([]);
      if (r >= 0) {
        ctx.fillStyle = C.good;
        ctx.shadowColor = C.good;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(CAR.x + cx * r, CAR.y + cy * r, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      if (Number.isFinite(s.pulse.d)) {
        ctx.strokeStyle = C.good;
        ctx.lineWidth = 2;
        const hx = CAR.x + cx * d, hy = CAR.y + cy * d;
        ctx.beginPath();
        ctx.moveTo(hx - 6, hy - 6);
        ctx.lineTo(hx + 6, hy + 6);
        ctx.moveTo(hx + 6, hy - 6);
        ctx.lineTo(hx - 6, hy + 6);
        ctx.stroke();
      }
    }
    label(ctx, showWorld ? "Tıkla: o yöne tek bir lazer at" : "Aracın gerçekte 'gördüğü' sadece bu noktalar", 14, h - 16, C.muted, 13);
  };

  const shoot = (x: number, y: number) => {
    const s = st.current;
    const ang = Math.atan2(y - CAR.y, x - CAR.x);
    const d = cast(makeWorld(s.t), ang);
    s.pulse = { ang, d, t0: s.t };
    setPulse({ d });
  };

  const dM = pulse && Number.isFinite(pulse.d) ? pulse.d / S : null;
  const tNs = dM !== null ? ((2 * dM) / LIGHT) * 1e9 : null;

  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={400} draw={draw} onDown={shoot} cursor="crosshair" />
      </div>
      <div className="controls">
        <Readout tone={dM !== null ? "good" : undefined}>
          {pulse === null && <>Haritada bir yere tıkla, lazer gitsin-dönsün.</>}
          {pulse !== null && dM === null && <>Işın 40 m içinde bir şeye çarpmadı, geri dönmedi.</>}
          {dM !== null && tNs !== null && (
            <>
              Gidiş-dönüş süresi
              <span className="big">{fmt(tNs, 1)} ns</span>
              <span>
                d = c·t / 2 = <b className="live">{fmt(dM, 1)} m</b>
              </span>
            </>
          )}
        </Readout>
        <p className="note" style={{ marginTop: 0 }}>1 ns = saniyenin milyarda biri. Animasyon yaklaşık 1 milyar kat yavaşlatıldı.</p>
        <Btn on={!showWorld} onClick={() => setShowWorld(!showWorld)}>
          {showWorld ? "Gerçek dünyayı gizle" : "Gerçek dünyayı göster"}
        </Btn>
        <Slider label="Tur başına ışın sayısı" value={rays} min={24} max={900} step={12} onChange={setRays} hint="Az ışın = seyrek nokta, nesneler kaçabilir" />
      </div>
    </div>
    <MathBox>
      <Tex block>{String.raw`d = \frac{c \cdot t}{2}`}</Tex>
      <p><b>c</b> = ışık hızı ≈ 300.000 km/saniye. <b>÷ 2</b> çünkü ışık hem gidiyor hem dönüyor.</p>
      <p>Her ölçüm bir <b>açı</b> ve bir <b>uzaklık</b> verir (kutupsal koordinat). Haritaya koymak için trigonometri:</p>
      <Tex block>{String.raw`x = d\cos\theta, \qquad y = d\sin\theta`}</Tex>
      <p><b>Radar</b> ise hızı da ölçer (Doppler etkisi): yaklaşan cisimden dönen dalganın frekansı artar.</p>
      <Tex block>{String.raw`f_D = \frac{2\,v\,f_0}{c}`}</Tex>
    </MathBox>
    </>
  );
}
