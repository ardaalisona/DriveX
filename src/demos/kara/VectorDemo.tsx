import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Readout, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { arrow, drawCarTop, label } from "../../utils/draw";
import { clamp, deg, fmt, rad } from "../../utils/math";

/* Aracın hareketi = vektörler + trigonometri.
   Durum vektörü [x, y, ψ], kontrol girdileri [v, δ]. Bisiklet modeli:
     ẋ = v·cosψ,  ẏ = v·sinψ,  ψ̇ = ω = (v / L)·tanδ                                  */

const W = 900, H = 520;
const PX = 14; // 1 m = 14 piksel
const OX = 90, OY = H - 60; // global eksenlerin başlangıcı (ekranda)
const L = 2.8; // dingil mesafesi
const KONI = { x: 44, y: 22 }; // sabit bir trafik konisi (global koordinat)
const sx = (x: number) => OX + x * PX;
const sy = (y: number) => OY - y * PX;

type Mod = "elle" | "daire" | "sekiz";

export function VectorDemo() {
  useTick(120);
  const [v, setV] = useState(8);
  const [delta, setDelta] = useState(0);
  const [mod, setMod] = useState<Mod>("elle");
  const st = useRef({ x: 12, y: 10, psi: 0.35, t: 0, trail: [] as { x: number; y: number }[], w: 0, d: 0 });

  const sifirla = () => Object.assign(st.current, { x: 12, y: 10, psi: 0.35, trail: [] });

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    s.t += dt;
    // direksiyon: elle ya da otomatik
    let d = rad(delta);
    if (mod === "daire") d = rad(14);
    if (mod === "sekiz") d = rad(16) * Math.sign(Math.sin(s.t * 0.42)) || rad(16);
    const vv = v;
    // bisiklet modeli
    const omega = (vv / L) * Math.tan(d);
    s.x += vv * Math.cos(s.psi) * dt;
    s.y += vv * Math.sin(s.psi) * dt;
    s.psi += omega * dt;
    s.w = omega;
    s.d = d;
    // alan dışına çıkınca karşıdan gir
    const xmax = (w - OX - 20) / PX, ymax = (OY - 20) / PX;
    if (s.x < 0) s.x += xmax; if (s.x > xmax) s.x -= xmax;
    if (s.y < 0) s.y += ymax; if (s.y > ymax) s.y -= ymax;
    s.trail.push({ x: s.x, y: s.y });
    if (s.trail.length > 500) s.trail.shift();

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    // ızgara
    ctx.strokeStyle = "#24252F";
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= xmax; gx += 5) { ctx.beginPath(); ctx.moveTo(sx(gx), 10); ctx.lineTo(sx(gx), OY); ctx.stroke(); }
    for (let gy = 0; gy <= ymax; gy += 5) { ctx.beginPath(); ctx.moveTo(OX, sy(gy)); ctx.lineTo(w - 10, sy(gy)); ctx.stroke(); }
    // global eksenler
    arrow(ctx, OX, OY, w - 14, OY, "#8A8C99", 2, 10);
    arrow(ctx, OX, OY, OX, 14, "#8A8C99", 2, 10);
    label(ctx, "X global", w - 20, OY + 18, "#8A8C99", 13, "right", 700);
    label(ctx, "Y global", OX + 8, 20, "#8A8C99", 13, "left", 700);
    for (let gx = 10; gx <= xmax; gx += 10) label(ctx, `${gx}`, sx(gx), OY + 14, "#5A5C6E", 11, "center");
    for (let gy = 10; gy <= ymax; gy += 10) label(ctx, `${gy}`, OX - 8, sy(gy), "#5A5C6E", 11, "right");
    // iz
    ctx.strokeStyle = "rgba(185,255,102,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.trail.forEach((p, i) => {
      const prev = s.trail[i - 1];
      if (i && prev && Math.hypot(p.x - prev.x, p.y - prev.y) < 5) ctx.lineTo(sx(p.x), sy(p.y));
      else ctx.moveTo(sx(p.x), sy(p.y));
    });
    ctx.stroke();
    // trafik konisi
    ctx.fillStyle = "#FF6B6B";
    ctx.beginPath();
    ctx.moveTo(sx(KONI.x), sy(KONI.y) - 9);
    ctx.lineTo(sx(KONI.x) - 7, sy(KONI.y) + 6);
    ctx.lineTo(sx(KONI.x) + 7, sy(KONI.y) + 6);
    ctx.closePath();
    ctx.fill();
    label(ctx, "koni", sx(KONI.x), sy(KONI.y) + 18, "#FF6B6B", 12, "center", 700);

    const cx = sx(s.x), cy = sy(s.y);
    // araçtan koniye bağlantı
    ctx.strokeStyle = "rgba(255,107,107,0.45)";
    ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx(KONI.x), sy(KONI.y)); ctx.stroke();
    ctx.setLineDash([]);
    // araç
    drawCarTop(ctx, cx, cy, -s.psi, 4.6 * PX, 1.9 * PX, "#DADBE0");
    // araç eksenleri
    const ux = Math.cos(s.psi), uy = Math.sin(s.psi);
    arrow(ctx, cx, cy, cx + ux * 70, cy - uy * 70, C.danger, 2.5, 9);
    label(ctx, "X araç", cx + ux * 84, cy - uy * 84, C.danger, 12, "center", 700);
    arrow(ctx, cx, cy, cx - uy * 55, cy - ux * 55, C.lime, 2.5, 9);
    label(ctx, "Y araç", cx - uy * 68, cy - ux * 68, C.lime, 12, "center", 700);
    // hız vektörü ve bileşenleri
    const k = 15; // 1 m/s = 15 piksel
    const Vx = vv * Math.cos(s.psi), Vy = vv * Math.sin(s.psi);
    const ex = cx + Vx * k, ey = cy - Vy * k;
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    arrow(ctx, cx, cy, ex, ey, "#B9FF66", 3.5, 12);
    label(ctx, `V = ${fmt(vv, 1)} m/s`, ex + 10, ey - 12, "#B9FF66", 13, "left", 800);
    label(ctx, `Vx = V·cosψ = ${fmt(Vx, 1)}`, (cx + ex) / 2, cy + (Vy >= 0 ? 18 : -18), "#FFFFFF", 12, "center", 700);
    label(ctx, `Vy = V·sinψ = ${fmt(Vy, 1)}`, ex + (Vx >= 0 ? 10 : -10), (cy + ey) / 2, "#FFFFFF", 12, Vx >= 0 ? "left" : "right", 700);
    // ψ açısı yayı
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, -s.psi % (Math.PI * 2), s.psi > 0);
    ctx.stroke();
    label(ctx, `ψ = ${fmt(((deg(s.psi) % 360) + 360) % 360, 0)}°`, cx + 34, cy + 6 - Math.sign(Math.sin(s.psi)) * 14, "#FFFFFF", 12, "left", 700);
    // ω (dönüş hızı)
    if (Math.abs(omega) > 0.01) {
      ctx.strokeStyle = "#FFD166";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, -s.psi - 1.2, -s.psi + 1.2, omega < 0);
      ctx.stroke();
      label(ctx, `ω = ${fmt(omega, 2)} rad/s`, cx - 40, cy + 34, "#FFD166", 12, "center", 700);
    }
  };

  const s = st.current;
  // koninin araç koordinatlarındaki yeri: p_araç = Rᵀ · (p_global − p_araç)
  const dx = KONI.x - s.x, dy = KONI.y - s.y;
  const kx = Math.cos(s.psi) * dx + Math.sin(s.psi) * dy;
  const ky = -Math.sin(s.psi) * dx + Math.cos(s.psi) * dy;
  const psiD = ((deg(s.psi) % 360) + 360) % 360;

  return (
    <>
      <div className="demo-grid">
        <div>
          <Stage width={W} height={H} draw={draw} />
          <div className="legend">
            <span><i style={{ background: "#B9FF66" }} />Hız vektörü V</span>
            <span><i style={{ background: "#FFFFFF" }} />Bileşenleri Vx, Vy</span>
            <span><i style={{ background: "#FF6B6B" }} />Aracın kendi ekseni (ileri)</span>
            <span><i style={{ background: "#FFD166" }} />Dönüş hızı ω</span>
          </div>
        </div>
        <div className="controls">
          <div className="ctl-title">Sürüş</div>
          <div className="btnrow">
            <Btn on={mod === "elle"} onClick={() => setMod("elle")}>Elle sür</Btn>
            <Btn on={mod === "daire"} onClick={() => setMod("daire")}>Daire çiz</Btn>
            <Btn on={mod === "sekiz"} onClick={() => setMod("sekiz")}>8 çiz</Btn>
            <Btn onClick={sifirla}>Sıfırla</Btn>
          </div>
          <Slider label="Hız v" value={v} min={0} max={18} step={0.5} digits={1} unit="m/s" onChange={setV} />
          {mod === "elle" && <Slider label="Direksiyon δ" value={delta} min={-30} max={30} unit="°" onChange={setDelta} />}
          <Readout>
            <b>Durum vektörü</b>
            <span className="big" style={{ fontSize: 20 }}>[x, y, ψ] = [{fmt(s.x, 1)}, {fmt(s.y, 1)}, {fmt(psiD, 0)}°]</span>
            Kontrol girdileri [v, δ] = [{fmt(v, 1)} m/s, {fmt(deg(s.d), 0)}°]
          </Readout>
          <Readout tone="good">
            <b>Koni, aracın gözünden</b>
            <span className="big" style={{ fontSize: 20 }}>{fmt(Math.abs(kx), 1)} m {kx >= 0 ? "ileride" : "geride"}</span>
            {fmt(Math.abs(ky), 1)} m {ky >= 0 ? "solda" : "sağda"} · global: ({KONI.x}, {KONI.y})
          </Readout>
        </div>
      </div>
      <MathBox sub="Durum vektörü, hız bileşenleri, bisiklet modeli ve koordinat dönüşümü">
        <div className="step"><span>Hız bileşenleri</span><Tex>{String.raw`V_x = V\cos\psi, \qquad V_y = V\sin\psi`}</Tex></div>
        <div className="step"><span>Konum güncelleme</span><Tex>{String.raw`x \leftarrow x + V\cos\psi\,\Delta t, \qquad y \leftarrow y + V\sin\psi\,\Delta t`}</Tex></div>
        <div className="step"><span>Dönüş hızı</span><Tex>{String.raw`\omega = \dot\psi = \frac{V}{L}\tan\delta`}</Tex></div>
        <div className="step"><span>Global → araç</span><Tex>{String.raw`\begin{bmatrix}x_a\\y_a\end{bmatrix} = \begin{bmatrix}\cos\psi & \sin\psi\\ -\sin\psi & \cos\psi\end{bmatrix}\begin{bmatrix}x_k - x\\ y_k - y\end{bmatrix}`}</Tex></div>
        <p>Araç dünyayı <b>kendi ekseninden</b> görür (sensörler araca bağlı). Harita ise <b>global</b> eksendedir. İkisi arasında geçiş, bir dönme matrisiyle yapılır. Sağdaki "Koni, aracın gözünden" kutusu bu hesabın canlı sonucudur.</p>
      </MathBox>
    </>
  );
}
