import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Seg, Slider } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { label } from "../../utils/draw";
import { fmt } from "../../utils/math";

const G = 9.81;
const ZEMIN = [
  { ad: "Kuru asfalt", mu: 0.8 },
  { ad: "Islak asfalt", mu: 0.5 },
  { ad: "Kar", mu: 0.25 },
  { ad: "Buz", mu: 0.1 },
];
const TEPKI = [
  { ad: "İnsan sürücü", t: 1.5 },
  { ad: "Otonom sistem", t: 0.5 },
];

const durmaMesafesi = (v: number, t: number, mu: number) => v * t + (v * v) / (2 * mu * G);
/** Bu mesafede durabileceğin en yüksek hız (ikinci derece denklemin çözümü) */
const maxHiz = (D: number, t: number, mu: number) => mu * G * (-t + Math.sqrt(t * t + (2 * D) / (mu * G)));

function drawCarSide(ctx: CanvasRenderingContext2D, xFront: number, yBase: number, len: number, color: string) {
  const x = xFront - len;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, yBase - len * 0.3, len, len * 0.22, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x + len * 0.22, yBase - len * 0.46, len * 0.5, len * 0.2, 8);
  ctx.fill();
  ctx.fillStyle = "rgba(25,26,35,0.7)";
  ctx.fillRect(x + len * 0.3, yBase - len * 0.42, len * 0.16, len * 0.12);
  ctx.fillRect(x + len * 0.5, yBase - len * 0.42, len * 0.16, len * 0.12);
  ctx.fillStyle = "#111";
  for (const wx of [x + len * 0.22, x + len * 0.78]) {
    ctx.beginPath();
    ctx.arc(wx, yBase - len * 0.08, len * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPerson(ctx: CanvasRenderingContext2D, x: number, yBase: number, color: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, yBase - 44, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, yBase - 37);
  ctx.lineTo(x, yBase - 18);
  ctx.moveTo(x, yBase - 18);
  ctx.lineTo(x - 7, yBase);
  ctx.moveTo(x, yBase - 18);
  ctx.lineTo(x + 7, yBase);
  ctx.moveTo(x - 9, yBase - 30);
  ctx.lineTo(x + 9, yBase - 30);
  ctx.stroke();
}

export function BrakeDemo() {
  const [kmh, setKmh] = useState(70);
  const [zi, setZi] = useState(0);
  const [ti, setTi] = useState(0);
  const [D, setD] = useState(45);
  const [sonuc, setSonuc] = useState<null | { dur: boolean; kalan: number; carpma: number }>(null);
  const sim = useRef({ on: false, t: 0, x: 0, v: 0 });

  const mu = ZEMIN[zi].mu;
  const tr = TEPKI[ti].t;
  const v0 = kmh / 3.6;
  const dTepki = v0 * tr;
  const dFren = (v0 * v0) / (2 * mu * G);
  const dToplam = dTepki + dFren;
  const vMax = maxHiz(D, tr, mu) * 3.6;

  const baslat = () => {
    sim.current = { on: true, t: 0, x: 0, v: v0 };
    setSonuc(null);
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = sim.current;
    if (s.on) {
      const N = 6;
      for (let i = 0; i < N && s.on; i++) {
        const h1 = dt / N;
        s.t += h1;
        if (s.t > tr) s.v = Math.max(0, s.v - mu * G * h1);
        s.x += s.v * h1;
        if (s.x >= D) {
          s.on = false;
          s.x = D;
          setSonuc({ dur: false, kalan: 0, carpma: s.v * 3.6 });
        } else if (s.v <= 0) {
          s.on = false;
          setSonuc({ dur: true, kalan: D - s.x, carpma: 0 });
        }
      }
    }
    const Xmax = Math.max(D + 12, dToplam + 8, 60);
    const X0 = 70, X1 = w - 30;
    const mx = (m: number) => X0 + (m / Xmax) * (X1 - X0);
    const yRoad = 150;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const zc = ["#2A2C38", "#30343F", "#4A4C5E", "#5E6470"][zi];
    ctx.fillStyle = zc;
    ctx.fillRect(0, yRoad, w, 26);
    // ölçek
    for (let m = 0; m <= Xmax; m += 10) {
      ctx.fillStyle = "#3A3C4C";
      ctx.fillRect(mx(m), yRoad + 26, 1, 6);
      label(ctx, `${m}`, mx(m), yRoad + 40, C.muted, 11, "center");
    }
    label(ctx, "(m)", X0 - 14, yRoad + 40, C.muted, 11, "right");
    // tahmini mesafe çubukları
    const by = 220;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(mx(0), by, mx(dTepki) - mx(0), 16);
    ctx.fillStyle = "rgba(255,107,107,0.8)";
    ctx.fillRect(mx(dTepki), by, Math.max(0, mx(Math.min(dToplam, Xmax)) - mx(dTepki)), 16);
    label(ctx, `tepki: ${fmt(dTepki, 1)} m`, mx(0), by + 30, C.warn, 13, "left", 600);
    label(ctx, `fren: ${fmt(dFren, 1)} m`, Math.min(mx(dTepki) + 6, w - 120), by + 48, C.bad, 13, "left", 600);
    // yaya çizgisi
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(mx(D), 30);
    ctx.lineTo(mx(D), by + 18);
    ctx.stroke();
    ctx.setLineDash([]);
    drawPerson(ctx, mx(D) + 10, yRoad, C.warn);
    label(ctx, `yaya: ${D} m`, mx(D) + 10, 46, C.warn, 13, "center", 600);
    // araç
    const carLen = Math.max(56, (4.5 / Xmax) * (X1 - X0));
    drawCarSide(ctx, mx(s.on || sonuc ? s.x : 0), yRoad, carLen, C.kara);
    if (s.on && s.t <= tr) label(ctx, "algılıyor / karar veriyor…", mx(s.x) - carLen / 2, 92, C.warn, 13, "center", 600);
    if (s.on && s.t > tr) label(ctx, "FREN!", mx(s.x) - carLen / 2, 92, C.bad, 15, "center", 800);
    if (sonuc) {
      label(
        ctx,
        sonuc.dur ? `Durdu! Yayaya ${fmt(sonuc.kalan, 1)} m kala` : `Duramadı: ${fmt(sonuc.carpma, 0)} km/sa hızla ulaştı`,
        w / 2,
        22,
        sonuc.dur ? C.good : C.bad,
        19,
        "center",
        800,
      );
    }
  };

  // durma mesafesi – hız grafiği
  const drawChart: DrawFn = (ctx, w, h) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const x0 = 56, x1 = w - 16, y0 = 18, y1 = h - 34;
    const vMaxKmh = 140, dMax = 200;
    const px = (k: number) => x0 + (k / vMaxKmh) * (x1 - x0);
    const py = (d: number) => y1 - (Math.min(d, dMax) / dMax) * (y1 - y0);
    ctx.strokeStyle = "#2B2D3A";
    ctx.lineWidth = 1;
    for (let d = 0; d <= dMax; d += 50) {
      ctx.beginPath();
      ctx.moveTo(x0, py(d));
      ctx.lineTo(x1, py(d));
      ctx.stroke();
      label(ctx, `${d} m`, x0 - 6, py(d), C.muted, 11, "right");
    }
    for (let k = 0; k <= vMaxKmh; k += 20) label(ctx, `${k}`, px(k), y1 + 14, C.muted, 11, "center");
    label(ctx, "hız (km/sa)", x1, y1 + 28, C.muted, 11, "right");
    TEPKI.forEach((tp, i) => {
      ctx.strokeStyle = i === 0 ? "#8A8C99" : C.lime;
      ctx.lineWidth = i === ti ? 3 : 1.5;
      ctx.beginPath();
      for (let k = 0; k <= vMaxKmh; k += 2) {
        const d = durmaMesafesi(k / 3.6, tp.t, mu);
        if (k) ctx.lineTo(px(k), py(d));
        else ctx.moveTo(px(k), py(d));
      }
      ctx.stroke();
    });
    ctx.strokeStyle = C.warn;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x0, py(D));
    ctx.lineTo(x1, py(D));
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, "yayaya mesafe", x0 + 6, py(D) - 9, C.warn, 11);
    ctx.fillStyle = C.kara;
    ctx.beginPath();
    ctx.arc(px(kmh), py(dToplam), 7, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, "gri: insan · yeşil: otonom sistem", x0 + 8, y0 + 4, C.muted, 11, "left");
  };

  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={290} draw={draw} />
        <div style={{ marginTop: 12 }}>
          <Stage width={760} height={230} draw={drawChart} />
        </div>
      </div>
      <div className="controls">
        <Slider label="Hız" value={kmh} min={20} max={140} step={5} unit="km/sa" onChange={setKmh} />
        <Slider label="Yaya ne kadar ileride?" value={D} min={15} max={100} step={1} unit="m" onChange={setD} />
        <div className="ctl-title">Yol</div>
        <Seg value={zi} onChange={setZi} options={ZEMIN.map((z, i) => ({ value: i, label: `${z.ad} (μ=${fmt(z.mu, 2)})` }))} />
        <div className="ctl-title">Kim tepki veriyor?</div>
        <Seg value={ti} onChange={setTi} options={TEPKI.map((t, i) => ({ value: i, label: `${t.ad} · ${fmt(t.t, 1)} s` }))} />
        <Btn primary onClick={baslat}>▶ Başlat: yaya aniden çıktı!</Btn>
        <Readout tone={dToplam <= D ? "good" : "bad"}>
          Toplam durma mesafesi
          <span className="big">{fmt(dToplam, 1)} m</span>
          Bu koşulda en fazla <b>{fmt(vMax, 0)} km/sa</b> ile durabilirsin.
        </Readout>
      </div>
    </div>
    <MathBox>
      <div className="step"><span>Tepki mesafesi</span><Tex>{String.raw`d_1 = v \cdot t_{tepki}`}</Tex></div>
      <div className="step"><span>Fren mesafesi</span><Tex>{String.raw`d_2 = \dfrac{v^2}{2\,\mu\,g}`}</Tex></div>
      <p><b>v²</b> yüzünden: hız 2 katına çıkınca fren mesafesi <b>4 katına</b> çıkar. μ (sürtünme) yarıya inerse fren mesafesi 2 katına çıkar.</p>
      <p>En yüksek güvenli hız, ikinci derece denklemin kökü:</p>
      <Tex block>{String.raw`v\,t + \frac{v^2}{2\mu g} = D \;\Rightarrow\; v_{max} = \mu g\left(-t + \sqrt{t^2 + \tfrac{2D}{\mu g}}\right)`}</Tex>
      <p className="note">Tepki süreleri örnek değerlerdir. Gerçek değerler sürücüye ve sisteme göre değişir.</p>
    </MathBox>
    </>
  );
}
