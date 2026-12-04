import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { drawCarTop, label } from "../../utils/draw";
import { fmt, gauss } from "../../utils/math";

const SC = 8.5; // 1 m = 8,5 piksel
const CX = 380, CY = 200; // pistin merkezi
const A = 40, B = 18; // elips yarıçapları (metre)
const OMEGA = 0.17; // pistte dönme hızı (rad/s)
const GPS_HZ = 5;
const ODO_NOISE = 0.4; // hız ölçer gürültüsü (m/s)

type P2 = { x: number; y: number };
const toPx = (p: P2) => ({ x: CX + p.x * SC, y: CY - p.y * SC });

export function KalmanDemo() {
  useTick(250);
  const [sigma, setSigma] = useState(5);
  const [filterOn, setFilterOn] = useState(true);
  const st = useRef({
    t: 0,
    s: 0,
    est: { x: A, y: 0 },
    P: 4,
    K: 0,
    gpsAcc: 0,
    gps: [] as (P2 & { age: number })[],
    trailTrue: [] as P2[],
    trailEst: [] as P2[],
    tunnelUntil: -1,
    errGps: 0,
    errEst: 0,
  });

  const truePos = (s: number) => ({ x: A * Math.cos(s), y: B * Math.sin(s) });
  const trueVel = (s: number) => ({ x: -A * Math.sin(s) * OMEGA, y: B * Math.cos(s) * OMEGA });

  const draw: DrawFn = (ctx, w, h, dt) => {
    const k = st.current;
    k.t += dt;
    k.s += OMEGA * dt;
    const tp = truePos(k.s);
    const tv = trueVel(k.s);
    const tunnel = k.t < k.tunnelUntil;

    // 1) TAHMİN: hız ölçerden gelen (gürültülü) hızla konumu ilerlet
    const vx = tv.x + gauss() * ODO_NOISE;
    const vy = tv.y + gauss() * ODO_NOISE;
    k.est.x += vx * dt;
    k.est.y += vy * dt;
    k.P += (ODO_NOISE * ODO_NOISE + 0.25) * dt; // belirsizlik büyür

    // 2) ÖLÇÜM: GPS saniyede 5 kez gelir
    k.gpsAcc += dt;
    if (k.gpsAcc >= 1 / GPS_HZ) {
      k.gpsAcc = 0;
      if (!tunnel) {
        const z = { x: tp.x + gauss() * sigma, y: tp.y + gauss() * sigma };
        k.gps.push({ ...z, age: 0 });
        const R = sigma * sigma;
        k.K = k.P / (k.P + R); // Kalman kazancı
        k.est.x += k.K * (z.x - k.est.x); // düzeltme
        k.est.y += k.K * (z.y - k.est.y);
        k.P = (1 - k.K) * k.P;
        const eg = Math.hypot(z.x - tp.x, z.y - tp.y);
        k.errGps = k.errGps * 0.95 + eg * 0.05;
      }
    }
    const shown = filterOn ? k.est : k.gps.length ? k.gps[k.gps.length - 1] : k.est;
    k.errEst = k.errEst * 0.98 + Math.hypot(shown.x - tp.x, shown.y - tp.y) * 0.02;
    for (const g of k.gps) g.age += dt;
    k.gps = k.gps.filter((g) => g.age < 6);
    k.trailTrue.push(tp);
    k.trailEst.push({ ...shown });
    if (k.trailTrue.length > 400) k.trailTrue.shift();
    if (k.trailEst.length > 400) k.trailEst.shift();

    // ÇİZİM
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = C.road;
    ctx.lineWidth = 7 * SC;
    ctx.beginPath();
    ctx.ellipse(CX, CY, A * SC, B * SC, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 12]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (tunnel) {
      ctx.fillStyle = "rgba(25,26,35,0.55)";
      ctx.fillRect(0, 0, w, h);
      label(ctx, "TÜNEL: GPS sinyali yok!", w / 2, 40, C.warn, 20, "center", 700);
    }
    // GPS noktaları
    for (const g of k.gps) {
      const p = toPx(g);
      ctx.fillStyle = `rgba(255,107,107,${1 - g.age / 6})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // tahmin izi
    ctx.strokeStyle = filterOn ? C.good : C.bad;
    ctx.lineWidth = filterOn ? 3 : 2;
    ctx.beginPath();
    k.trailEst.forEach((q, i) => {
      const p = toPx(q);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.stroke();
    // gerçek araç
    const tpx = toPx(tp);
    drawCarTop(ctx, tpx.x, tpx.y, Math.atan2(-tv.y, tv.x), 34, 17, "#FFFFFF");
    // tahmin + belirsizlik dairesi
    if (filterOn) {
      const ep = toPx(k.est);
      const r = 2 * Math.sqrt(k.P) * SC;
      ctx.fillStyle = "rgba(185,255,102,0.12)";
      ctx.strokeStyle = "rgba(185,255,102,0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, Math.max(r, 4), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.good;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    label(ctx, "Beyaz araç = gerçek konum (araç bunu bilmiyor!)", 14, h - 16, C.muted, 13);
  };

  const k = st.current;
  const tunnel = k.t < k.tunnelUntil;
  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={400} draw={draw} />
        <div className="legend">
          <span><i style={{ background: "#FFFFFF" }} />Gerçek araç</span>
          <span><i style={{ background: C.bad }} />Ham GPS ölçümü</span>
          <span><i style={{ background: C.good }} />Kalman tahmini + belirsizlik dairesi</span>
        </div>
      </div>
      <div className="controls">
        <Btn primary on={filterOn} onClick={() => setFilterOn(!filterOn)}>
          {filterOn ? "Kalman filtresi AÇIK" : "Kalman filtresi KAPALI"}
        </Btn>
        <Slider label="GPS hatası (σ)" value={sigma} min={1} max={10} step={0.5} digits={1} unit="m" onChange={setSigma} hint="Şehirde binalar GPS'i birkaç metre şaşırtabilir" />
        <Btn onClick={() => (st.current.tunnelUntil = st.current.t + 4)}>Tünele gir (4 s GPS yok)</Btn>
        <div className="row2">
          <Readout tone="bad">
            GPS hatası
            <span className="big">{fmt(k.errGps, 1)} m</span>
          </Readout>
          <Readout tone={filterOn ? "good" : "bad"}>
            {filterOn ? "Filtre hatası" : "Gösterilen hata"}
            <span className="big">{fmt(k.errEst, 1)} m</span>
          </Readout>
        </div>
        <Readout>
          Kalman kazancı K = <b className="live">{fmt(k.K, 2)}</b>
          <br />
          <small>{tunnel ? "GPS yok: sadece tahminle gidiyor, daire büyüyor" : "K küçük → \"GPS'e az güven, tahminime güven\""}</small>
        </Readout>
      </div>
    </div>
    <MathBox>
      <p>Araç iki kaynaktan bilgi alır: <b>kendi hesabı</b> (hız × zaman) ve <b>GPS</b>. İkisi de hatalı. Kalman filtresi ikisinin <b>akıllı ağırlıklı ortalamasını</b> alır.</p>
      <div className="step"><span>1. Tahmin et</span><Tex>{String.raw`\hat{x}^- = \hat{x} + v\,\Delta t`}</Tex></div>
      <div className="step"><span>2. Belirsizlik büyür</span><Tex>{String.raw`P^- = P + Q`}</Tex></div>
      <div className="step"><span>3. Kime güveneyim?</span><Tex>{String.raw`K = \dfrac{P^-}{P^- + R}`}</Tex></div>
      <div className="step"><span>4. Düzelt</span><Tex>{String.raw`\hat{x} = \hat{x}^- + K\,(z - \hat{x}^-)`}</Tex></div>
      <div className="step"><span>5. Belirsizlik küçülür</span><Tex>{String.raw`P = (1-K)\,P^-`}</Tex></div>
      <p><b>R</b> = GPS'in hatası (σ²), <b>P</b> = kendi tahminimin belirsizliği. GPS kötüleşince R büyür, K küçülür, araç GPS'e daha az güvenir.</p>
    </MathBox>
    </>
  );
}
