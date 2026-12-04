import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Seg, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { label } from "../../utils/draw";
import { clamp, fmt, gauss } from "../../utils/math";

const HZ = 100; // sensörler saniyede 100 kez okunuyor
const WIN = 10; // grafikte son 10 saniye

type Sample = { t: number; gercek: number; gyro: number; acc: number; fuz: number };

function miniDrone(ctx: CanvasRenderingContext2D, x: number, y: number, angDeg: number, color: string, title: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-angDeg * Math.PI) / 180);
  ctx.fillStyle = "#DADBE0";
  ctx.fillRect(-38, -2.5, 76, 5);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-11, -7, 22, 13, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(-48, -10, 20, 3);
  ctx.fillRect(28, -10, 20, 3);
  ctx.restore();
  label(ctx, title, x, y + 34, color, 13, "center", 650);
  label(ctx, `${fmt(angDeg, 1)}°`, x, y + 52, C.text, 14, "center", 700);
}

export function SensorFusionDemo() {
  useTick(250);
  const [alpha, setAlpha] = useState(0.98);
  const [bias, setBias] = useState(2);
  const [vib, setVib] = useState(8);
  const [mode, setMode] = useState<"oto" | "elle">("oto");
  const [hand, setHand] = useState(0);
  const st = useRef({ t: 0, acc: 0, gercek: 0, gyro: 0, fuz: 0, accAng: 0, hist: [] as Sample[], err: { gyro: 0, acc: 0, fuz: 0 } });

  const reset = () => {
    const k = st.current;
    Object.assign(k, { gyro: k.gercek, fuz: k.gercek, accAng: k.gercek, err: { gyro: 0, acc: 0, fuz: 0 } });
    k.hist = [];
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    const k = st.current;
    k.acc += dt;
    const h1 = 1 / HZ;
    while (k.acc >= h1) {
      k.acc -= h1;
      k.t += h1;
      const prev = k.gercek;
      if (mode === "oto") k.gercek = 25 * Math.sin(0.8 * k.t) + 10 * Math.sin(2.1 * k.t);
      else k.gercek += (hand - k.gercek) * clamp(4 * h1, 0, 1);
      const omega = (k.gercek - prev) / h1; // gerçek açısal hız (°/s)
      // Jiroskop: açısal hızı ölçer, ama sabit bir kayması (bias) var
      const omegaOlculen = omega + bias + gauss() * 0.5;
      k.gyro += omegaOlculen * h1; // integral → hata birikir
      // İvmeölçer: yerçekimine bakarak açıyı bulur, ama motor titreşimi yüzünden çok gürültülü
      k.accAng = k.gercek + gauss() * vib;
      // Tamamlayıcı filtre
      k.fuz = alpha * (k.fuz + omegaOlculen * h1) + (1 - alpha) * k.accAng;
      k.hist.push({ t: k.t, gercek: k.gercek, gyro: k.gyro, acc: k.accAng, fuz: k.fuz });
      const e = k.err;
      e.gyro = e.gyro * 0.995 + Math.abs(k.gyro - k.gercek) * 0.005;
      e.acc = e.acc * 0.995 + Math.abs(k.accAng - k.gercek) * 0.005;
      e.fuz = e.fuz * 0.995 + Math.abs(k.fuz - k.gercek) * 0.005;
    }
    while (k.hist.length && k.hist[0].t < k.t - WIN) k.hist.shift();

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    // üstte 4 mini drone
    const items: [number, string, string][] = [
      [k.gercek, "#FFFFFF", "Gerçek"],
      [k.gyro, C.gray, "Jiroskop"],
      [k.accAng, C.bad, "İvmeölçer"],
      [k.fuz, C.good, "Füzyon"],
    ];
    items.forEach(([a, col, nm], i) => miniDrone(ctx, 95 + i * 190, 50, a, col, nm));
    // grafik
    const gx0 = 50, gx1 = w - 12, gy0 = 140, gy1 = h - 20;
    const ymax = 60;
    const py = (v: number) => (gy0 + gy1) / 2 - (clamp(v, -ymax, ymax) / ymax) * ((gy1 - gy0) / 2);
    const pxT = (t: number) => gx0 + ((t - (k.t - WIN)) / WIN) * (gx1 - gx0);
    ctx.strokeStyle = "#2B2D3A";
    ctx.lineWidth = 1;
    for (const v of [-60, -30, 0, 30, 60]) {
      ctx.beginPath();
      ctx.moveTo(gx0, py(v));
      ctx.lineTo(gx1, py(v));
      ctx.stroke();
      label(ctx, `${v}°`, gx0 - 6, py(v), C.muted, 11, "right");
    }
    const series: [keyof Sample, string, number][] = [
      ["acc", "rgba(255,107,107,0.55)", 1],
      ["gyro", C.gray, 2],
      ["gercek", "#FFFFFF", 2],
      ["fuz", C.good, 2.5],
    ];
    for (const [key, col, lw] of series) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      k.hist.forEach((s, i) => {
        const x = pxT(s.t), y = py(s[key]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
    }
    label(ctx, "Eğim açısı, son 10 saniye", gx0, gy0 - 14, C.muted, 12);
  };

  const e = st.current.err;
  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={420} draw={draw} />
        <div className="legend">
          <span><i style={{ background: "#FFFFFF" }} />Gerçek açı</span>
          <span><i style={{ background: C.gray }} />Jiroskop (kayıyor)</span>
          <span><i style={{ background: C.bad }} />İvmeölçer (titriyor)</span>
          <span><i style={{ background: C.good }} />Füzyon (ikisinin iyi yanı)</span>
        </div>
      </div>
      <div className="controls">
        <Seg
          value={mode}
          onChange={setMode}
          options={[
            { value: "oto", label: "Otomatik uçuş" },
            { value: "elle", label: "Elle eğ" },
          ]}
        />
        {mode === "elle" && <Slider label="Drone'u eğ" value={hand} min={-50} max={50} unit="°" onChange={setHand} />}
        <Slider label="α: jiroskopa güven" value={alpha} min={0.5} max={0.999} step={0.001} digits={3} onChange={setAlpha} hint="1'e yakın: jiroskop · 0,5: ivmeölçer ağırlıklı" />
        <Slider label="Jiroskop kayması (bias)" value={bias} min={0} max={6} step={0.5} digits={1} unit="°/s" onChange={setBias} />
        <Slider label="Motor titreşimi" value={vib} min={0} max={20} step={1} unit="°" onChange={setVib} />
        <Btn onClick={reset}>↺ Sensörleri sıfırla</Btn>
        <table className="results">
          <thead>
            <tr><th>Sensör</th><th>Ortalama hata</th></tr>
          </thead>
          <tbody>
            <tr><td style={{ color: C.gray }}>Sadece jiroskop</td><td>{fmt(e.gyro, 1)}°</td></tr>
            <tr><td style={{ color: C.bad }}>Sadece ivmeölçer</td><td>{fmt(e.acc, 1)}°</td></tr>
            <tr><td style={{ color: C.good }}><b>Füzyon</b></td><td><b>{fmt(e.fuz, 1)}°</b></td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <MathBox>
      <div className="step"><span>Jiroskop</span><span>Dönme hızını ölçer. Açıyı bulmak için <b>integral</b> alınır: <Tex>{String.raw`\theta_g = \int \omega\,dt`}</Tex>. Küçük hata her adımda birikir ve açı yavaş yavaş kayar.</span></div>
      <div className="step"><span>İvmeölçer</span><span>Yerçekiminin yönüne bakar: <Tex>{String.raw`\theta_a = \arctan\frac{a_y}{a_z}`}</Tex>. Kaymaz ama titreşimde çok gürültülüdür.</span></div>
      <div className="step"><span>Tamamlayıcı filtre</span><Tex>{String.raw`\theta = \alpha\,(\theta + \omega\,\Delta t) + (1-\alpha)\,\theta_a`}</Tex></div>
      <p>Kısa vadede jiroskopa, uzun vadede ivmeölçere güvenir. Kara ekibinin <b>Kalman filtresiyle aynı fikir</b>: iki kusurlu ölçümü birleştirip iyi bir sonuç çıkarmak.</p>
    </MathBox>
    </>
  );
}
