import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Seg, Slider } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { arrow, label } from "../../utils/draw";
import { deg, fmt, rad } from "../../utils/math";

// Dünya koordinatı: metre, y yukarı. Ekranda 1 m = 1 piksel.
const H = 420;
const A = { x: 90, y: 80 };
const B = { x: 670, y: 330 };
const HIZLANMA = 6; // animasyon 6 kat hızlı
type Mode = "sabit" | "takip" | "vektor";
const MODLAR: { value: Mode; label: string; renk: string }[] = [
  { value: "sabit", label: "Sabit yön (düzeltmesiz)", renk: "#FF6B6B" },
  { value: "takip", label: "Hep hedefe bak", renk: "#FFFFFF" },
  { value: "vektor", label: "Vektörle düzelt", renk: "#B9FF66" },
];
const sx = (x: number) => x;
const sy = (y: number) => H - y;

type V = { x: number; y: number };
type Run = { mode: Mode; pts: V[]; t: number; dist: number; ok: boolean | null };

/** Rüzgâra rağmen tam hedefe gitmek için burnu nereye çevirmeli? */
function duzeltme(va: number, w: V) {
  const d = Math.hypot(B.x - A.x, B.y - A.y);
  const u = { x: (B.x - A.x) / d, y: (B.y - A.y) / d }; // hedef yönü
  const n = { x: -u.y, y: u.x }; // ona dik yön
  const wPar = w.x * u.x + w.y * u.y;
  const wPerp = w.x * n.x + w.y * n.y;
  const s = -wPerp / va; // sin(β)
  if (Math.abs(s) >= 1) return null;
  const c = Math.sqrt(1 - s * s);
  const gs = va * c + wPar; // yer hızı
  if (gs <= 0.1) return null;
  return { h: { x: c * u.x + s * n.x, y: c * u.y + s * n.y }, beta: Math.asin(s), gs, d };
}

export function WindNavDemo() {
  const [ws, setWs] = useState(8);
  const [wd, setWd] = useState(300);
  const [va, setVa] = useState(15);
  const [mode, setMode] = useState<Mode>("vektor");
  const [runs, setRuns] = useState<Run[]>([]);
  const st = useRef({ run: null as Run | null, pos: { ...A }, heading: { x: 1, y: 0 }, parts: Array.from({ length: 40 }, () => ({ x: Math.random() * 760, y: Math.random() * H })) });

  const w: V = { x: ws * Math.cos(rad(wd)), y: ws * Math.sin(rad(wd)) };
  const cor = duzeltme(va, w);

  const ucur = () => {
    const k = st.current;
    const d = Math.hypot(B.x - A.x, B.y - A.y);
    k.pos = { ...A };
    k.heading = { x: (B.x - A.x) / d, y: (B.y - A.y) / d };
    k.run = { mode, pts: [{ ...A }], t: 0, dist: 0, ok: null };
  };

  const draw: DrawFn = (ctx, cw, ch, dt) => {
    const k = st.current;
    // rüzgâr parçacıkları
    for (const p of k.parts) {
      p.x += w.x * dt * 8;
      p.y += w.y * dt * 8;
      if (p.x < 0) p.x += cw;
      if (p.x > cw) p.x -= cw;
      if (p.y < 0) p.y += ch;
      if (p.y > ch) p.y -= ch;
    }
    const r = k.run;
    if (r && r.ok === null) {
      const steps = 10;
      for (let i = 0; i < steps && r.ok === null; i++) {
        const h1 = (dt * HIZLANMA) / steps;
        const toB = { x: B.x - k.pos.x, y: B.y - k.pos.y };
        const dB = Math.hypot(toB.x, toB.y);
        if (r.mode === "takip") k.heading = { x: toB.x / dB, y: toB.y / dB };
        if (r.mode === "vektor") {
          const c = duzeltme(va, w);
          if (c) k.heading = c.h;
        }
        const vg = { x: va * k.heading.x + w.x, y: va * k.heading.y + w.y };
        k.pos.x += vg.x * h1;
        k.pos.y += vg.y * h1;
        r.t += h1;
        r.dist += Math.hypot(vg.x, vg.y) * h1;
        if (Math.hypot(B.x - k.pos.x, B.y - k.pos.y) < 10) r.ok = true;
        else if (k.pos.x < -20 || k.pos.x > cw + 20 || k.pos.y < -20 || k.pos.y > ch + 20 || r.t > 240) r.ok = false;
      }
      if (r.pts.length === 0 || Math.hypot(r.pts[r.pts.length - 1].x - k.pos.x, r.pts[r.pts.length - 1].y - k.pos.y) > 3) r.pts.push({ ...k.pos });
      if (r.ok !== null) {
        const done = { ...r };
        setRuns((old) => [...old.filter((o) => o.mode !== done.mode), done]);
      }
    }

    ctx.fillStyle = "#191A23";
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = "#262834";
    ctx.lineWidth = 1;
    for (let x = 0; x < cw; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let y = 0; y < ch; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.5;
    const wl = Math.max(ws, 0.01);
    for (const p of k.parts) {
      ctx.beginPath();
      ctx.moveTo(p.x, sy(p.y));
      ctx.lineTo(p.x - (w.x / wl) * 14, sy(p.y - (w.y / wl) * 14));
      ctx.stroke();
    }
    // düz çizgi A→B
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx(A.x), sy(A.y));
    ctx.lineTo(sx(B.x), sy(B.y));
    ctx.stroke();
    ctx.setLineDash([]);
    // önceki uçuşlar
    const all = [...runs.filter((o) => !r || o.mode !== r.mode), ...(r ? [r] : [])];
    for (const o of all) {
      ctx.strokeStyle = MODLAR.find((m) => m.value === o.mode)!.renk;
      ctx.lineWidth = o === r ? 3 : 2;
      ctx.globalAlpha = o === r ? 1 : 0.6;
      ctx.beginPath();
      o.pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
      if (o === r) ctx.lineTo(sx(k.pos.x), sy(k.pos.y));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // A ve B
    for (const [p, n, col] of [[A, "A · kalkış", C.hava], [B, "B · teslimat", C.good]] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), 9, 0, Math.PI * 2);
      ctx.fill();
      label(ctx, n, sx(p.x), sy(p.y) + 22, col, 13, "center", 650);
    }
    // drone + hız üçgeni
    const P = r ? k.pos : A;
    const hd = r ? k.heading : cor?.h ?? { x: 1, y: 0 };
    const sc = 5;
    const vaV = { x: va * hd.x, y: va * hd.y };
    const ox = sx(P.x), oy = sy(P.y);
    arrow(ctx, ox, oy, ox + vaV.x * sc, oy - vaV.y * sc, C.hava, 3, 9);
    arrow(ctx, ox + vaV.x * sc, oy - vaV.y * sc, ox + (vaV.x + w.x) * sc, oy - (vaV.y + w.y) * sc, "#8A8C99", 3, 9);
    arrow(ctx, ox, oy, ox + (vaV.x + w.x) * sc, oy - (vaV.y + w.y) * sc, C.good, 3, 9);
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, Math.PI * 2);
    ctx.fill();
    // rüzgâr göstergesi
    const cx = cw - 70, cy = ch - 80;
    ctx.strokeStyle = "#33354A";
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.stroke();
    arrow(ctx, cx - (w.x / wl) * 30, cy + (w.y / wl) * 30, cx + (w.x / wl) * 30, cy - (w.y / wl) * 30, C.hava, 3, 10);
    label(ctx, `rüzgâr ${fmt(ws, 0)} m/s`, cx, cy + 56, C.hava, 12, "center", 600);
    if (r && r.ok === false) label(ctx, "Hedefi kaçırdı!", cw / 2, 30, C.bad, 20, "center", 800);
    if (r && r.ok === true) label(ctx, `Teslim edildi: ${fmt(r.t, 1)} s`, cw / 2, 30, C.good, 20, "center", 800);
  };

  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={H} draw={draw} />
        <div className="legend">
          <span><i style={{ background: C.hava }} />Drone'un havaya göre hızı (burnu nereye bakıyor)</span>
          <span><i style={{ background: "#8A8C99" }} />Rüzgâr</span>
          <span><i style={{ background: C.good }} />Yere göre gerçek hareket = toplam</span>
        </div>
      </div>
      <div className="controls">
        <div className="ctl-title">Pilot stratejisi</div>
        <Seg value={mode} onChange={setMode} options={MODLAR.map((m) => ({ value: m.value, label: m.label }))} />
        <Btn primary onClick={ucur}>Uçur: A → B</Btn>
        <Slider label="Rüzgâr hızı" value={ws} min={0} max={14} step={0.5} digits={1} unit="m/s" onChange={setWs} />
        <Slider label="Rüzgârın estiği yön" value={wd} min={0} max={359} unit="°" onChange={setWd} hint="0° = doğuya, 90° = kuzeye doğru" />
        <Slider label="Drone hava hızı" value={va} min={6} max={20} step={0.5} digits={1} unit="m/s" onChange={setVa} />
        <Readout tone={cor ? "good" : "bad"}>
          {cor ? (
            <>
              Düzeltme açısı<span className="big">{fmt(deg(cor.beta), 1)}°</span>
              Yer hızı {fmt(cor.gs, 1)} m/s · Varış ≈ {fmt(cor.d / cor.gs, 0)} s
            </>
          ) : (
            <>
              <span className="big">İmkânsız</span>Rüzgâr drone'dan güçlü: bu yönde ilerleyemez.
            </>
          )}
        </Readout>
        {runs.length > 0 && (
          <table className="results">
            <thead>
              <tr><th>Strateji</th><th>Süre</th><th>Yol</th><th>Sonuç</th></tr>
            </thead>
            <tbody>
              {MODLAR.map((m) => {
                const o = runs.find((x) => x.mode === m.value);
                return o ? (
                  <tr key={m.value}>
                    <td style={{ color: m.renk }}>{m.label}</td>
                    <td>{fmt(o.t, 0)} s</td>
                    <td>{fmt(o.dist, 0)} m</td>
                    <td>{o.ok ? "" : ""}</td>
                  </tr>
                ) : null;
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
    <MathBox>
      <p>Drone havaya göre uçar ama hava (rüzgâr) da hareket ediyor. Yere göre hareket iki <b>vektörün toplamıdır</b>:</p>
      <Tex block>{String.raw`\vec v_{yer} = \vec v_{hava} + \vec v_{ruzgar}`}</Tex>
      <p>Hedefe dümdüz gitmek için rüzgârın yana iten kısmı (<Tex>{String.raw`w_\perp`}</Tex>) burnu biraz rüzgâra çevirerek sıfırlanır:</p>
      <Tex block>{String.raw`\sin\beta = -\frac{w_\perp}{v_{hava}}, \qquad v_{yer} = v_{hava}\cos\beta + w_\parallel`}</Tex>
      <Tex block>{String.raw`t_{varis} = \frac{d}{v_{yer}}`}</Tex>
      <p>Kargo dronları batarya hesabını da bu süreye göre yapar: karşıdan rüzgâr = daha uzun uçuş = daha çok enerji.</p>
    </MathBox>
    </>
  );
}
