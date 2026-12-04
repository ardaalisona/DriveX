import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { arrow, drawCarTop, label } from "../../utils/draw";
import { clamp, deg, fmt } from "../../utils/math";

const V = 15; // araç hızı (m/s) ≈ 54 km/sa
const L = 2.7; // dingil mesafesi (m)
const PX = 28; // 1 m = 28 piksel
const ROAD_H = 270;
const LANE = 3.5;
const CAR_SX = 190; // aracın ekrandaki sabit x konumu
const sy = (y: number) => 200 - y * PX;

const PRESETS = [
  { ad: "Sadece P → zikzak", kp: 1.5, ki: 0, kd: 0 },
  { ad: "P + D → yumuşak", kp: 1.5, ki: 0, kd: 0.6 },
  { ad: "PID → rüzgâra dayanıklı", kp: 1.5, ki: 0.6, kd: 0.7 },
  { ad: "Zayıf P → tembel", kp: 0.3, ki: 0, kd: 0.3 },
];

export function PIDDemo() {
  useTick(150);
  const [kp, setKp] = useState(1.5);
  const [ki, setKi] = useState(0);
  const [kd, setKd] = useState(0.6);
  const [wind, setWind] = useState(false);
  const st = useRef({ X: 0, y: 0.8, th: 0, I: 0, t: 0, yRef: 0, hist: [] as { t: number; e: number }[], trail: [] as { X: number; y: number }[], off: 0, delta: 0, e: 0, de: 0 });

  const reset = () => {
    const k = st.current;
    Object.assign(k, { y: 0.8 + k.yRef, th: 0, I: 0, off: 0 });
    k.trail = [];
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    const k = st.current;
    // fizik: küçük adımlarla hesapla
    const N = 8;
    for (let i = 0; i < N; i++) {
      const h1 = dt / N;
      const e = k.y - k.yRef; // hata: şerit merkezinden sapma
      const de = V * Math.sin(k.th); // hatanın değişim hızı (türev)
      k.I = clamp(k.I + e * h1, -5, 5); // hatanın birikimi (integral)
      const delta = clamp(-0.1 * (kp * e + ki * k.I + kd * de), -0.5, 0.5); // direksiyon açısı
      k.th += ((V / L) * Math.tan(delta) + (wind ? 0.3 : 0)) * h1;
      k.y += V * Math.sin(k.th) * h1;
      k.X += V * Math.cos(k.th) * h1;
      k.t += h1;
      k.delta = delta;
      k.e = e;
      k.de = de;
    }
    k.hist.push({ t: k.t, e: k.e });
    while (k.hist.length && k.hist[0].t < k.t - 8) k.hist.shift();
    k.trail.push({ X: k.X, y: k.y });
    if (k.trail.length > 240) k.trail.shift();
    if (k.y < -LANE / 2 - 0.6 || k.y > LANE * 1.5 + 0.6) {
      k.off += dt;
      if (k.off > 1.2) reset();
    }

    // YOL
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#20222C";
    ctx.fillRect(0, 0, w, ROAD_H);
    ctx.fillStyle = C.road;
    ctx.fillRect(0, sy(LANE * 1.5), w, LANE * 2 * PX);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, sy(LANE * 1.5), w, 3);
    ctx.fillRect(0, sy(-LANE / 2) - 3, w, 3);
    const dash = 9 * PX;
    const off = (k.X * PX) % dash;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let x = -off; x < w; x += dash) ctx.fillRect(x, sy(LANE / 2) - 1.5, 4.5 * PX, 3);
    // hedef çizgisi
    ctx.strokeStyle = "rgba(185,255,102,0.55)";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, sy(k.yRef));
    ctx.lineTo(w, sy(k.yRef));
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, "hedef: şerit ortası", w - 10, sy(k.yRef) - 12, C.good, 12, "right");
    // iz
    ctx.strokeStyle = "rgba(185,255,102,0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    k.trail.forEach((p, i) => {
      const x = CAR_SX + (p.X - k.X) * PX;
      if (i) ctx.lineTo(x, sy(p.y));
      else ctx.moveTo(x, sy(p.y));
    });
    ctx.stroke();
    if (wind) {
      const t = performance.now() / 1000;
      for (let i = 0; i < 9; i++) {
        const x = (i * 97 + t * 60) % w;
        arrow(ctx, x, ROAD_H - 14, x, ROAD_H - 40, "rgba(255,255,255,0.55)", 2, 7);
      }
      label(ctx, "yan rüzgâr aracı sürekli itiyor", 12, 26, C.hava, 13);
    }
    drawCarTop(ctx, CAR_SX, sy(k.y), -k.th, 4.5 * PX * 0.85, 1.8 * PX, C.kara);
    // tekerlek yönü göstergesi
    arrow(ctx, CAR_SX + 1.6 * PX, sy(k.y), CAR_SX + 1.6 * PX + Math.cos(-k.th - k.delta) * 42, sy(k.y) + Math.sin(-k.th - k.delta) * 42, C.warn, 2.5, 8);
    // hata oku
    if (Math.abs(k.e) > 0.08) {
      arrow(ctx, CAR_SX - 85, sy(k.yRef), CAR_SX - 85, sy(k.y), C.bad, 2, 7);
      label(ctx, `e = ${fmt(k.e, 2)} m`, CAR_SX - 92, (sy(k.yRef) + sy(k.y)) / 2, C.bad, 13, "right", 600);
    }
    if (k.off > 0) label(ctx, "Yoldan çıktı!", w / 2, 30, C.bad, 24, "center", 800);

    // GRAFİK: hata zamanla
    const gy0 = ROAD_H + 20, gy1 = h - 14, gmid = (gy0 + gy1) / 2, gs = (gy1 - gy0) / 2 / 2; // ±2 m
    ctx.strokeStyle = "#2B2D3A";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, gmid);
    ctx.lineTo(w - 10, gmid);
    ctx.stroke();
    label(ctx, "Hata e(t), son 8 saniye", 40, gy0 - 6, C.muted, 12);
    label(ctx, "0", 30, gmid, C.muted, 11, "right");
    label(ctx, "+2 m", 34, gy0 + 6, C.muted, 10, "right");
    label(ctx, "−2 m", 34, gy1 - 6, C.muted, 10, "right");
    ctx.strokeStyle = C.kara;
    ctx.lineWidth = 2;
    ctx.beginPath();
    k.hist.forEach((p, i) => {
      const x = 40 + ((p.t - (k.t - 8)) / 8) * (w - 50);
      const y = gmid - clamp(p.e, -2, 2) * gs;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  };

  const k = st.current;
  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={420} draw={draw} />
        <div className="readout" style={{ marginTop: 12 }}>
          δ = −0,1 · ( {fmt(kp, 2)}·<span style={{ color: C.bad }}>{fmt(k.e, 2)}</span> + {fmt(ki, 2)}·{fmt(k.I, 2)} + {fmt(kd, 2)}·{fmt(k.de, 2)} )
          = <b className="live">{fmt(deg(k.delta), 1)}°</b> direksiyon
        </div>
      </div>
      <div className="controls">
        <div className="ctl-title">Hazır ayarlar</div>
        <div className="btnrow">
          {PRESETS.map((p) => (
            <Btn
              key={p.ad}
              onClick={() => {
                setKp(p.kp);
                setKi(p.ki);
                setKd(p.kd);
                if (p.ki > 0) setWind(true);
                // aracı şerit ortasından 1,2 m kaydırıp bırak: tepkisini izle
                Object.assign(st.current, { I: 0, th: 0, y: st.current.yRef + 1.2, off: 0 });
              }}
            >
              {p.ad}
            </Btn>
          ))}
        </div>
        <Slider label="Kp: şimdiki hata (P)" value={kp} min={0} max={3} step={0.05} digits={2} onChange={setKp} hint="Ne kadar uzaktaysan o kadar çevir" />
        <Slider label="Ki: birikmiş hata (I)" value={ki} min={0} max={1.5} step={0.05} digits={2} onChange={setKi} hint="Uzun süre kaydıysan ekstra düzelt" />
        <Slider label="Kd: hatanın hızı (D)" value={kd} min={0} max={1.5} step={0.05} digits={2} onChange={setKd} hint="Hızla yaklaşıyorsan erkenden frenle" />
        <div className="btnrow">
          <Btn onClick={() => (st.current.yRef = st.current.yRef === 0 ? LANE : 0)}>↕ Şerit değiştir</Btn>
          <Btn onClick={() => (st.current.th += 0.12)}>Arabayı it</Btn>
          <Btn on={wind} onClick={() => setWind(!wind)}>Yan rüzgâr</Btn>
        </div>
        <Readout>
          Şu anki sapma
          <span className="big">{fmt(Math.abs(k.e) * 100, 0)} cm</span>
        </Readout>
      </div>
    </div>
    <MathBox>
      <Tex block>{String.raw`\delta(t) = -\Big(K_p\,e(t) + K_i\!\int_0^t\! e\,d\tau + K_d\,\frac{de}{dt}\Big)`}</Tex>
      <div className="step"><span>P · şimdi</span><span>Hata büyükse çok çevir. Tek başına <b>salınım</b> yapar, sürekli hedefin üstünden geçer.</span></div>
      <div className="step"><span>I · geçmiş</span><span>Hatanın <b>integrali</b>. Rüzgâr gibi sürekli bir itme varsa küçük kalan hatayı biriktirip siler.</span></div>
      <div className="step"><span>D · gelecek</span><span>Hatanın <b>türevi</b>. Hedefe hızla yaklaşıyorsan erkenden yavaşlatır, salınımı söndürür.</span></div>
      <p>Kodda bu toplam 0,1 ile çarpılıp radyana çevrilir. Aracın hareketi de basit bir bisiklet modeliyle hesaplanır: <Tex>{String.raw`\dot\theta = \tfrac{v}{L}\tan\delta`}</Tex></p>
    </MathBox>
    </>
  );
}
