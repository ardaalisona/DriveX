import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { arrow, label } from "../../utils/draw";
import { clamp, deg, fmt, gauss } from "../../utils/math";

const G = 9.81;
const ARM = 0.25; // motorun merkeze uzaklığı (m)
const INERTIA = 0.03; // eylemsizlik momenti
const TMAX = 25; // her motorun en büyük itkisi (N)
const PX = 60; // 1 m = 60 piksel
const GROUND = 370;

type S = {
  x: number; z: number; vx: number; vz: number; phi: number; w: number;
  xr: number; zr: number; T1: number; T2: number; crashed: boolean; gust: number; t: number;
  trail: { x: number; z: number }[];
};

const fresh = (): S => ({ x: 6, z: 0, vx: 0, vz: 0, phi: 0, w: 0, xr: 6, zr: 3, T1: 0, T2: 0, crashed: false, gust: 0, t: 0, trail: [] });

export function DroneHoverDemo() {
  useTick(150);
  const [pid, setPid] = useState(true);
  const [mass, setMass] = useState(1.5);
  const [kAtt, setKAtt] = useState(60);
  const [wind, setWind] = useState(false);
  const st = useRef<S>(fresh());

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    const N = 10;
    for (let i = 0; i < N && !s.crashed; i++) {
      const h1 = dt / N;
      s.t += h1;
      let T1: number, T2: number;
      if (pid) {
        // 1) Yükseklik kontrolü: toplam itki
        const az = 6 * (s.zr - s.z) - 4 * s.vz;
        const T = (mass * (G + az)) / Math.max(0.5, Math.cos(s.phi));
        // 2) Yatay konum kontrolü: ne kadar eğilmeliyim?
        const phiRef = clamp((-1.2 * (s.xr - s.x) + 1.8 * s.vx) / G, -0.45, 0.45);
        // 3) Açı kontrolü (PID'nin PD kısmı): tork
        const kd = 2 * 0.7 * Math.sqrt(kAtt);
        const tau = INERTIA * (kAtt * (phiRef - s.phi) - kd * s.w);
        T1 = T / 2 - tau / (2 * ARM);
        T2 = T / 2 + tau / (2 * ARM);
      } else {
        // Kontrol yok: motorlar sabit güçte, küçük farklar düzeltilmez
        T1 = (mass * G) / 2 * (1 + 0.006 * Math.sin(s.t * 0.7));
        T2 = (mass * G) / 2;
      }
      T1 = clamp(T1, 0, TMAX);
      T2 = clamp(T2, 0, TMAX);
      s.T1 = T1;
      s.T2 = T2;
      let fx = 0, torque = 0;
      if (wind) {
        fx += 3 + gauss() * 2.5;
        torque += gauss() * 0.04;
      }
      if (s.gust > 0) {
        fx += 9;
        torque += 0.35;
        s.gust -= h1;
      }
      const T = T1 + T2;
      const ax = (-T * Math.sin(s.phi) + fx - 0.3 * s.vx) / mass;
      const azz = (T * Math.cos(s.phi) - mass * G - 0.3 * s.vz) / mass;
      const alpha = ((T2 - T1) * ARM + torque) / INERTIA;
      s.vx += ax * h1;
      s.vz += azz * h1;
      s.w += alpha * h1;
      s.x += s.vx * h1;
      s.z += s.vz * h1;
      s.phi += s.w * h1;
      if (s.z <= 0) {
        if (s.vz < -2.5 || Math.abs(s.phi) > 0.7) s.crashed = true;
        s.z = 0;
        s.vz = Math.max(0, s.vz);
        s.vx *= 0.9;
        if (Math.abs(s.phi) < 0.7) {
          s.phi *= 0.8;
          s.w *= 0.5;
        }
      }
      if (s.x < 0.3 || s.x > 12.4) {
        s.x = clamp(s.x, 0.3, 12.4);
        s.vx = 0;
      }
    }
    s.trail.push({ x: s.x, z: s.z });
    if (s.trail.length > 200) s.trail.shift();

    // ÇİZİM
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, "#1E1F2A");
    g.addColorStop(1, "#191A23");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#22232E";
    ctx.fillRect(0, GROUND, w, h - GROUND);
    for (let m = 1; m <= 6; m++) label(ctx, `${m} m`, 8, GROUND - m * PX, "#3A3C4C", 11);
    if (wind) {
      const t = performance.now() / 1000;
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const y = 20 + ((i * 53) % 330);
        const x = ((i * 131 + t * 220) % (w + 80)) - 80;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 50, y);
        ctx.stroke();
      }
    }
    // hedef
    const tx = s.xr * PX, ty = GROUND - s.zr * PX;
    ctx.strokeStyle = "rgba(185,255,102,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 14, 0, Math.PI * 2);
    ctx.moveTo(tx - 22, ty);
    ctx.lineTo(tx + 22, ty);
    ctx.moveTo(tx, ty - 22);
    ctx.lineTo(tx, ty + 22);
    ctx.stroke();
    // iz
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.trail.forEach((p, i) => (i ? ctx.lineTo(p.x * PX, GROUND - p.z * PX) : ctx.moveTo(p.x * PX, GROUND - p.z * PX)));
    ctx.stroke();
    // drone
    const dx = s.x * PX, dy = GROUND - s.z * PX - 10;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(-s.phi);
    const arm = 46;
    ctx.fillStyle = "#DADBE0";
    ctx.fillRect(-arm, -3, arm * 2, 6);
    ctx.fillStyle = C.hava;
    ctx.beginPath();
    ctx.roundRect(-14, -9, 28, 16, 5);
    ctx.fill();
    const spin = Math.abs(Math.sin(performance.now() / 30));
    [-1, 1].forEach((side) => {
      const T = side < 0 ? s.T1 : s.T2;
      ctx.fillStyle = "#8A8C99";
      ctx.fillRect(side * arm - 3, -12, 6, 10);
      ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.4 * spin})`;
      ctx.beginPath();
      ctx.ellipse(side * arm, -13, 22 * (0.4 + 0.6 * spin), 3, 0, 0, Math.PI * 2);
      ctx.fill();
      arrow(ctx, side * arm, -16, side * arm, -16 - T * 3.2, C.good, 3, 8);
    });
    ctx.restore();
    // ağırlık oku
    arrow(ctx, dx, dy + 10, dx, dy + 10 + mass * G * 3.2, C.bad, 3, 8);
    label(ctx, "m·g", dx + 8, dy + 4 + mass * G * 3.2, C.bad, 12);
    if (s.crashed) label(ctx, "Düştü! Dengeyi kimse düzeltmedi.", w / 2, 40, C.bad, 22, "center", 800);
    else if (!pid && s.z > 0.2) label(ctx, "Kontrol kapalı: küçük bir hata bile büyüyor", w / 2, 40, C.warn, 16, "center", 700);
    label(ctx, "Tıkla: drone oraya gitsin", w - 12, h - 14, C.muted, 12, "right");
  };

  const onDown = (x: number, y: number) => {
    st.current.xr = clamp(x / PX, 0.6, 12);
    st.current.zr = clamp((GROUND - y) / PX, 0.5, 5.6);
  };

  const s = st.current;
  const total = s.T1 + s.T2;
  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={400} draw={draw} onDown={onDown} cursor="crosshair" />
        <div className="legend">
          <span><i style={{ background: C.good }} />Motor itkileri</span>
          <span><i style={{ background: C.bad }} />Ağırlık (yerçekimi)</span>
          <span><i style={{ background: C.hava }} />Gidilen yol</span>
        </div>
      </div>
      <div className="controls">
        <Btn primary on={pid} onClick={() => setPid(!pid)}>
          {pid ? "Denge sistemi (PID) AÇIK" : "Denge sistemi KAPALI"}
        </Btn>
        <div className="btnrow">
          <Btn onClick={() => (st.current.gust = 0.35)}>Ani esinti</Btn>
          <Btn on={wind} onClick={() => setWind(!wind)}>Sürekli rüzgâr</Btn>
          <Btn onClick={() => (st.current = fresh())}>↺ Yeniden başlat</Btn>
        </div>
        <Slider label="Drone + yük kütlesi" value={mass} min={0.8} max={3.5} step={0.1} digits={1} unit="kg" onChange={setMass} />
        <Slider label="Denge kazancı (Kp açı)" value={kAtt} min={4} max={150} step={1} onChange={setKAtt} hint="Düşük: sallanır · Yüksek: sert ve hızlı düzeltir" />
        <div className="row2">
          <Readout>
            Sol motor<span className="big">{fmt(s.T1, 1)} N</span>
          </Readout>
          <Readout>
            Sağ motor<span className="big">{fmt(s.T2, 1)} N</span>
          </Readout>
        </div>
        <Readout tone={Math.abs(total - mass * G) < 1 ? "good" : "warn"}>
          Toplam itki {fmt(total, 1)} N &nbsp;vs&nbsp; ağırlık m·g = {fmt(mass * G, 1)} N
          <br />
          Eğim: <b className="live">{fmt(deg(s.phi), 1)}°</b>
        </Readout>
      </div>
    </div>
    <MathBox>
      <p>Drone'un elinde sadece <b>motor hızları</b> var. Her şeyi Newton'un ikinci yasasıyla (F = m·a) yapar:</p>
      <div className="step"><span>Havada durmak</span><Tex>{String.raw`T_1 + T_2 = m\,g`}</Tex></div>
      <div className="step"><span>Yukarı / aşağı</span><Tex>{String.raw`m\ddot z = (T_1+T_2)\cos\varphi - m g`}</Tex></div>
      <div className="step"><span>İleri / geri</span><Tex>{String.raw`m\ddot x = -(T_1+T_2)\sin\varphi`}</Tex></div>
      <div className="step"><span>Dönme (tork)</span><Tex>{String.raw`I\ddot\varphi = (T_2 - T_1)\,\ell`}</Tex></div>
      <p>Yani drone <b>gitmek için eğilir</b>. Eğilmek için de bir tarafın motorunu hızlandırır. Bunu saniyede yüzlerce kez yapan şey yine <b>PID</b> (kara ekibinin direksiyonundaki formülün aynısı):</p>
      <Tex block>{String.raw`\tau = K_p(\varphi_{hedef} - \varphi) - K_d\,\dot\varphi`}</Tex>
    </MathBox>
    </>
  );
}
