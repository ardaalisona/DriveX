import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C, lime, white } from "../../theme";
import { arrow, label } from "../../utils/draw";
import { clamp, deg, fmt, gauss } from "../../utils/math";

/* =====================================================================
   CANLI UÇUŞ SAHNESİ (yandan görünüş)
   Kalkış → seyir → bina / kuş / başka drone algıla ve kaçın → iniş → teslimat
   ===================================================================== */

const W = 1000, H = 400;
const PX = 6; // 1 metre = 6 piksel
const GROUND = 368;
const DRONE_SX = 330;
const G = 9.81;
const M_BOS = 1.6; // paketsiz drone kütlesi (kg)
const B_X = 300; // teslimat noktası (m)
const SEYIR = 30; // seyir irtifası (m)
const RANGE = 50;
const sy = (z: number) => GROUND - z * PX;

const BINALAR = [
  { x0: 38, x1: 58, h: 16 },
  { x0: 105, x1: 132, h: 42 },
  { x0: 175, x1: 195, h: 22 },
  { x0: 228, x1: 250, h: 26 },
  { x0: 330, x1: 352, h: 18 },
];

export const HAVA_SINIF = ["Kuş", "Drone", "Bina"] as const;
// özellikler: [hız (m/s), kanat çırpma, boyut (m), yere bağlı]
const PROTO = [
  { s: 0, mu: [6, 1, 0.5, 0] },
  { s: 1, mu: [10, 0, 0.6, 0] },
  { s: 2, mu: [0, 0, 20, 1] },
];
const SIG = [3, 0.35, 2, 0.3];
const NOISE = [1.5, 0.25, 0.4, 0.1];

function sinifla(x: number[]) {
  const L = [0, 0, 0];
  for (const p of PROTO) {
    let d2 = 0;
    for (let i = 0; i < 4; i++) d2 += ((x[i] - p.mu[i]) / SIG[i]) ** 2;
    L[p.s] += Math.exp(-0.5 * Math.min(d2, 600));
  }
  const t = L.reduce((a, b) => a + b, 0) || 1;
  return L.map((l) => l / t);
}
const argmax = (a: number[]) => a.indexOf(Math.max(...a));

type Flyer = { id: number; kind: "kus" | "drone"; x: number; z: number; vx: number; anim: number; prob: number[]; seen: boolean };
type Faz = "hazir" | "kalkis" | "seyir" | "engel" | "inis" | "teslim";
type Sim = {
  x: number; z: number; vx: number; vz: number; phi: number; T: number; m: number; bat: number; t: number;
  faz: Faz; zt: number; karar: string; flyers: Flyer[]; nextId: number; gust: number; birdSent: boolean;
  doneAt: number; paket: boolean; trail: { x: number; z: number }[]; logs: { t: number; text: string }[];
  focus: { ad: string; prob: number[]; d: number; ttc: number } | null; paused: boolean;
};

const newSim = (yuk: number): Sim => ({
  x: 0, z: 0, vx: 0, vz: 0, phi: 0, T: 0, m: M_BOS + yuk, bat: 1, t: 0,
  faz: "hazir", zt: SEYIR, karar: "Motorlar ısınıyor", flyers: [], nextId: 1, gust: 0, birdSent: false,
  doneAt: -1, paket: true, trail: [], logs: [], focus: null, paused: false,
});

export function FlightScene() {
  useTick(100);
  const [yuk, setYuk] = useState(0.8);
  const [overlay, setOverlay] = useState(true);
  const [, force] = useState(0);
  const st = useRef<Sim>(newSim(0.8));

  const log = (s: Sim, text: string) => {
    if (s.logs[0]?.text !== text) s.logs.unshift({ t: s.t, text });
    s.logs = s.logs.slice(0, 6);
  };
  const gonder = (kind: "kus" | "drone") => {
    const s = st.current;
    s.flyers.push({ id: s.nextId++, kind, x: s.x + 75, z: s.z + (kind === "kus" ? 1 : -1), vx: kind === "kus" ? -6 : -10, anim: 0, prob: [1 / 3, 1 / 3, 1 / 3], seen: false });
  };

  const step = (dt: number) => {
    const s = st.current;
    s.t += dt;
    if (s.faz === "teslim") {
      if (s.t - s.doneAt > 4) {
        const yeni = newSim(yuk);
        yeni.logs = [{ t: 0, text: "Yeni görev başladı" }];
        st.current = yeni;
      }
      return;
    }
    if (s.paket) s.m = M_BOS + yuk;

    // --- otomatik kuş: görevin ortasında bir kuş çıkar ---
    if (!s.birdSent && s.x > 150) {
      s.birdSent = true;
      gonder("kus");
    }
    for (const f of s.flyers) {
      f.x += f.vx * dt;
      f.anim += dt;
      if (f.kind === "kus") f.z += Math.sin(f.anim * 2) * 0.6 * dt;
    }
    s.flyers = s.flyers.filter((f) => f.x - s.x > -40);

    // --- ALGILAMA ---
    let zt = SEYIR, karar = "Seyir: 30 m irtifada hedefe ilerle", faz: Faz = "seyir";
    let focus: Sim["focus"] = null;
    // 1) Binalar (sabit engel): çatının 8 m üstü "taban" olur
    let taban = 0;
    if (s.faz !== "kalkis" && s.faz !== "hazir") {
      for (const b of BINALAR) {
        const dx = b.x0 - s.x;
        if (dx < 45 && s.x < b.x1 + 6 && b.h + 8 > taban) {
          taban = b.h + 8;
          if (taban > SEYIR) {
            faz = "engel";
            karar = `Bina (${b.h} m) algılandı: üstünden geç`;
            focus = { ad: "bina", prob: [0.02, 0.03, 0.95], d: Math.max(dx, 0), ttc: s.vx > 0.1 ? Math.max(dx, 0) / s.vx : Infinity };
          }
        }
      }
    }
    zt = Math.max(SEYIR, taban);
    // 2) Kuşlar ve diğer dronlar (hareketli engel)
    for (const f of s.flyers) {
      const dx = f.x - s.x, d = Math.hypot(dx, f.z - s.z);
      f.seen = dx > 0 && d < RANGE;
      if (!f.seen) continue;
      const k = 0.3 + 1.7 * (d / RANGE);
      const tf = f.kind === "kus" ? [Math.abs(f.vx), 1, 0.5, 0] : [Math.abs(f.vx), 0, 0.6, 0];
      const x = tf.map((v, i) => Math.max(0, v + gauss() * NOISE[i] * k));
      const pn = sinifla(x);
      f.prob = f.prob.map((p, i) => 0.9 * p + 0.1 * pn[i]);
      const vRel = s.vx - f.vx;
      const ttc = vRel > 0.1 ? dx / vRel : Infinity;
      const cls = argmax(f.prob);
      focus = { ad: f.kind, prob: f.prob, d, ttc };
      if (ttc < 6 && Math.abs(f.z - s.z) < 12) {
        faz = "engel";
        if (cls === 0) {
          const alt = f.z - 12;
          if (alt >= Math.max(taban, 8)) { zt = alt; karar = "Kuş algılandı: altından geç"; }
          else { zt = f.z + 12; karar = "Kuş algılandı, altı dolu: üstünden geç"; }
        } else {
          zt = Math.max(f.z + 12, taban);
          karar = "Başka drone: yukarı çık (ayrılma kuralı)";
        }
      }
    }

    // --- GÖREV AŞAMALARI ---
    let vxT = 12;
    let vzT: number | null = null;
    if (s.faz === "hazir") {
      vxT = 0;
      zt = 0;
      faz = "hazir";
      karar = "Motorlar ısınıyor";
      if (s.t > 1.2) s.faz = "kalkis";
    } else if (s.faz === "kalkis") {
      vxT = 0;
      faz = "kalkis";
      karar = "Kalkış: T > m·g, dikey tırmanış";
      if (s.z > SEYIR - 3) s.faz = "seyir";
    } else {
      const kalan = B_X - s.x;
      if (kalan < 45) {
        vxT = clamp(0.35 * kalan, 0, 12);
        if (faz !== "engel") { faz = "inis"; karar = "Hedefe yaklaş: yavaşla"; }
        if (Math.abs(kalan) < 1.2 && Math.abs(s.vx) < 0.8) {
          faz = "inis";
          vzT = -clamp(0.4 * s.z, 0.4, 3);
          karar = "İniş: yere yaklaştıkça yavaşla (v = k·h)";
        }
      }
      s.faz = faz;
    }
    s.zt = zt;
    s.karar = karar;
    s.focus = focus;
    if (s.logs[0]?.text !== karar) log(s, karar);

    // --- KONTROL + FİZİK ---
    let az = vzT !== null ? 2.5 * (vzT - s.vz) : 1.6 * (zt - s.z) - 2.2 * s.vz;
    az = clamp(az, -4, 5);
    let ax = clamp(1.2 * (vxT - s.vx), -4, 4);
    if (s.gust > 0) {
      ax -= 6;
      s.gust -= dt;
    }
    s.phi = s.phi + (Math.atan2(ax, G) - s.phi) * Math.min(1, dt * 8); // ileri gitmek için öne eğil
    const motorAcik = s.faz !== "hazir" || s.t > 0.6;
    s.T = motorAcik ? (s.m * (G + az)) / Math.cos(s.phi) : 0;
    const azGercek = (s.T * Math.cos(s.phi)) / s.m - G;
    s.vz += azGercek * dt;
    s.vx += ax * dt;
    s.z += s.vz * dt;
    s.x += s.vx * dt;
    if (s.z <= 0) {
      s.z = 0;
      s.vz = Math.max(0, s.vz);
      if (s.faz === "inis" && Math.abs(B_X - s.x) < 2) {
        s.faz = "teslim";
        s.paket = false;
        s.doneAt = s.t;
        s.T = 0;
        s.vx = 0;
        log(s, "Paket teslim edildi!");
      }
    }
    s.bat = Math.max(0, s.bat - s.T * dt * 0.00022);
    s.trail.push({ x: s.x, z: s.z });
    if (s.trail.length > 900) s.trail.shift();
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    let s = st.current;
    if (!s.paused) {
      for (let i = 0; i < 4; i++) step(dt / 4);
      s = st.current;
    }
    const sx = (x: number) => DRONE_SX + (x - s.x) * PX;

    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, "#191A23");
    g.addColorStop(1, "#262833");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // irtifa çizgileri
    for (let z = 10; z <= 60; z += 10) {
      ctx.strokeStyle = white(0.05);
      ctx.beginPath();
      ctx.moveTo(0, sy(z));
      ctx.lineTo(w, sy(z));
      ctx.stroke();
      label(ctx, `${z} m`, 8, sy(z) - 7, "#4A4C5E", 11);
    }
    // bulutlar (yavaş kayan)
    for (let k = 0; k < 6; k++) {
      const cx = ((k * 230 - s.x * PX * 0.3) % (w + 300) + w + 300) % (w + 300) - 150;
      ctx.fillStyle = white(0.04);
      ctx.beginPath();
      ctx.ellipse(cx, 40 + (k % 3) * 30, 80, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // binalar
    for (const b of BINALAR) {
      const x0 = sx(b.x0), x1 = sx(b.x1);
      if (x1 < 0 || x0 > w) continue;
      ctx.fillStyle = "#2B2D3A";
      ctx.fillRect(x0, sy(b.h), x1 - x0, b.h * PX);
      ctx.strokeStyle = "#3A3C4C";
      ctx.strokeRect(x0, sy(b.h), x1 - x0, b.h * PX);
      ctx.fillStyle = lime(0.18);
      for (let yy = sy(b.h) + 8; yy < GROUND - 10; yy += 16)
        for (let xx = x0 + 8; xx < x1 - 10; xx += 16) ctx.fillRect(xx, yy, 7, 7);
    }
    // zemin
    ctx.fillStyle = "#22232E";
    ctx.fillRect(0, GROUND, w, h - GROUND);
    ctx.fillStyle = white(0.7);
    ctx.fillRect(0, GROUND, w, 2);
    // pistler
    for (const [px0, ad] of [[0, "Kalkış"], [B_X, "Teslimat"]] as const) {
      const p = sx(px0);
      ctx.fillStyle = C.lime;
      ctx.fillRect(p - 30, GROUND - 4, 60, 6);
      label(ctx, ad, p, GROUND + 18, C.lime, 12, "center", 700);
    }
    if (!s.paket) {
      ctx.fillStyle = "#8A8C99";
      ctx.fillRect(sx(B_X) - 8, GROUND - 18, 16, 14);
    }
    // hedef irtifa
    if (s.faz !== "teslim" && s.faz !== "hazir") {
      ctx.strokeStyle = lime(0.45);
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(DRONE_SX - 60, sy(s.zt));
      ctx.lineTo(w, sy(s.zt));
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, `hedef irtifa ${fmt(s.zt, 0)} m`, w - 10, sy(s.zt) - 9, C.lime, 12, "right", 700);
    }
    // iz
    ctx.strokeStyle = white(0.25);
    ctx.setLineDash([3, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.trail.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.z)) : ctx.moveTo(sx(p.x), sy(p.z))));
    ctx.stroke();
    ctx.setLineDash([]);

    // kuşlar ve diğer dronlar
    for (const f of s.flyers) {
      const fx = sx(f.x), fy = sy(f.z);
      if (f.kind === "kus") {
        const fl = Math.sin(f.anim * 14) * 8;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(fx - 14, fy - 4 - fl);
        ctx.quadraticCurveTo(fx - 6, fy - 6, fx, fy);
        ctx.quadraticCurveTo(fx + 6, fy - 6, fx + 14, fy - 4 - fl);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#DADBE0";
        ctx.fillRect(fx - 14, fy - 3, 28, 6);
        ctx.fillRect(fx - 4, fy - 6, 8, 6);
        ctx.fillStyle = white(0.4);
        ctx.fillRect(fx - 22, fy - 8, 14, 2);
        ctx.fillRect(fx + 8, fy - 8, 14, 2);
      }
      if (overlay && f.seen) {
        const cls = argmax(f.prob);
        ctx.strokeStyle = C.lime;
        ctx.lineWidth = 2;
        ctx.strokeRect(fx - 22, fy - 20, 44, 32);
        const txt = `${HAVA_SINIF[cls]} %${fmt(f.prob[cls] * 100, 0)}`;
        ctx.fillStyle = C.lime;
        ctx.fillRect(fx - 22, fy - 38, txt.length * 7 + 10, 17);
        label(ctx, txt, fx - 17, fy - 29, C.bg, 12, "left", 700);
      }
    }

    // DRONE
    const dx = DRONE_SX, dy = sy(s.z) - 12;
    if (overlay && s.faz !== "teslim") {
      ctx.fillStyle = lime(0.05);
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.arc(dx, dy, RANGE * PX, -0.5, 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(s.phi);
    if (s.paket) {
      ctx.strokeStyle = "#8A8C99";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, 18);
      ctx.stroke();
      ctx.fillStyle = "#8A8C99";
      ctx.fillRect(-8, 18, 16, 14);
    }
    ctx.fillStyle = "#DADBE0";
    ctx.fillRect(-34, -3, 68, 5);
    ctx.fillStyle = C.lime;
    ctx.beginPath();
    ctx.roundRect(-13, -8, 26, 14, 5);
    ctx.fill();
    const spin = s.T > 0 ? Math.abs(Math.sin(performance.now() / 25)) : 0.2;
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#8A8C99";
      ctx.fillRect(side * 32 - 2, -10, 4, 8);
      ctx.fillStyle = white(0.3 + 0.4 * spin);
      ctx.beginPath();
      ctx.ellipse(side * 32, -11, 18 * (0.35 + 0.65 * spin), 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (s.T > 0) arrow(ctx, dx, dy - 14, dx + Math.sin(s.phi) * s.T * 1.6, dy - 14 - Math.cos(s.phi) * s.T * 1.6, C.lime, 3, 9);
    arrow(ctx, dx + 3, dy + 10, dx + 3, dy + 10 + s.m * G * 1.6, C.danger, 3, 9);

    // HUD
    ctx.fillStyle = "rgba(25,26,35,0.88)";
    ctx.beginPath();
    ctx.roundRect(14, 14, 250, 46, 12);
    ctx.fill();
    label(ctx, `${fmt(s.z, 1)} m`, 28, 37, C.lime, 22, "left", 800);
    const tag = { hazir: "HAZIR", kalkis: "KALKIŞ", seyir: "SEYİR", engel: "KAÇINMA", inis: "İNİŞ", teslim: "TESLİM" }[s.faz];
    ctx.fillStyle = s.faz === "engel" ? C.danger : C.lime;
    ctx.beginPath();
    ctx.roundRect(150, 25, 104, 24, 8);
    ctx.fill();
    label(ctx, tag, 202, 37, C.bg, 13, "center", 800);
    if (s.faz === "teslim") label(ctx, "Paket teslim edildi · yeni görev birazdan", w / 2, 90, C.lime, 20, "center", 800);
    if (s.paused) label(ctx, "DURAKLATILDI", w / 2, 120, C.white, 16, "center", 800);
  };

  const s = st.current;
  const mg = s.m * G;
  const asama = ["Kalkış", "Seyir", "Engel", "İniş", "Teslim"];
  const idx = { hazir: 0, kalkis: 0, seyir: 1, engel: 2, inis: 3, teslim: 4 }[s.faz];
  const maxF = Math.max(40, s.T, mg) * 1.05;
  const durum = s.T === 0 ? "Motorlar kapalı" : s.T > mg * 1.03 ? "T > m·g → net kuvvet yukarı" : s.T < mg * 0.97 ? "T < m·g → net kuvvet aşağı" : "T ≈ m·g → dengede (asılı)";
  const fc = s.focus;
  const fcls = fc ? argmax(fc.prob) : -1;

  return (
    <>
      <div className="btnrow" style={{ marginBottom: 14 }}>
        <Btn primary onClick={() => { st.current = newSim(yuk); force((n) => n + 1); }}>Görevi baştan başlat</Btn>
        <Btn onClick={() => gonder("kus")}>Kuş gönder</Btn>
        <Btn onClick={() => gonder("drone")}>Başka drone gönder</Btn>
        <Btn onClick={() => (st.current.gust = 0.8)}>Rüzgâr esintisi</Btn>
        <span style={{ flex: 1 }} />
        <Btn on={overlay} onClick={() => setOverlay(!overlay)}>Algılama katmanı</Btn>
        <Btn onClick={() => { s.paused = !s.paused; force((n) => n + 1); }}>{s.paused ? "Devam" : "Duraklat"}</Btn>
      </div>
      <Stage width={W} height={H} draw={draw} />

      <div className="dash">
        <div className="w c12">
          <div className="w-title">Görev aşaması</div>
          <div className="stepper">
            {asama.map((a, i) => (
              <div key={a} className={"st" + (i < idx ? " done" : i === idx ? " cur" : "")}>
                <span className="dot">{i < idx ? "✓" : i + 1}</span>
                {a}
              </div>
            ))}
          </div>
        </div>
        <div className="w lime c5">
          <div className="w-title">Kuvvet dengesi <span>F = m·a</span></div>
          {[["İtki T", s.T, "#191A23"], ["Ağırlık m·g", mg, "#FF6B6B"]].map(([ad, v, col]) => (
            <div key={ad as string} className="prob" style={{ gridTemplateColumns: "92px 1fr 62px" }}>
              <span>{ad}</span>
              <span className="bar" style={{ background: "#fff" }}><i style={{ width: `${((v as number) / maxF) * 100}%`, background: col as string }} /></span>
              <b>{fmt(v as number, 1)} N</b>
            </div>
          ))}
          <div className="decision" style={{ fontSize: 20, marginTop: 8 }}>{durum}</div>
          <div className="formula-live">
            <Tex>{String.raw`a_z = \frac{T\cos\varphi - m g}{m}`}</Tex> = ({fmt(s.T * Math.cos(s.phi), 1)} − {fmt(mg, 1)}) / {fmt(s.m, 1)} = <b>{fmt((s.T * Math.cos(s.phi) - mg) / s.m, 2)} m/s²</b>
          </div>
        </div>
        <div className="w c3">
          <div className="w-title">Telemetri</div>
          <div className="kpi">{fmt(s.z, 1)}<small>m irtifa</small></div>
          <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.8 }}>
            Yatay hız <b>{fmt(s.vx * 3.6, 0)} km/sa</b><br />
            Dikey hız <b>{fmt(s.vz, 1)} m/s</b><br />
            Eğim <b>{fmt(deg(s.phi), 1)}°</b><br />
            Hedefe <b>{fmt(Math.max(0, B_X - s.x), 0)} m</b>
          </div>
        </div>
        <div className="w c4">
          <div className="w-title">Batarya <span>yük {fmt(s.paket ? yuk : 0, 1)} kg</span></div>
          <div className="kpi">%{fmt(s.bat * 100, 0)}</div>
          <div className="bar" style={{ height: 14, borderRadius: 99, border: "1px solid #191A23", background: "#F3F3F3", overflow: "hidden", marginTop: 10 }}>
            <i style={{ display: "block", height: "100%", width: `${s.bat * 100}%`, background: "#B9FF66" }} />
          </div>
          <div style={{ marginTop: 12 }}>
            <Slider label="Paket ağırlığı" value={yuk} min={0} max={1.6} step={0.1} digits={1} unit="kg" onChange={setYuk} hint="Ağır paket → daha fazla itki → batarya hızlı biter" />
          </div>
        </div>
        <div className="w ink c6">
          <div className="w-title">Algılama: bu ne? <span>{fc ? `${fmt(fc.d, 0)} m` : "menzil boş"}</span></div>
          {HAVA_SINIF.map((ad, i) => (
            <div key={ad} className={"prob" + (i === fcls ? " top" : "")}>
              <span>{ad}</span>
              <span className="bar"><i style={{ width: `${fc ? fc.prob[i] * 100 : 0}%` }} /></span>
              <b>%{fc ? fmt(fc.prob[i] * 100, 0) : 0}</b>
            </div>
          ))}
          <div className="decision" style={{ fontSize: 20, marginTop: 10, color: s.faz === "engel" ? "#FF6B6B" : "#B9FF66" }}>{s.karar}</div>
          <div style={{ fontSize: 13.5, color: "#a7a9b4", marginTop: 4 }}>
            Karşılaşmaya kalan süre: <b style={{ color: "#fff" }}>{fc && Number.isFinite(fc.ttc) && fc.ttc < 99 ? fmt(fc.ttc, 1) + " s" : "—"}</b>
          </div>
        </div>
        <div className="w c6">
          <div className="w-title">Uçuş günlüğü</div>
          <ul className="loglist">
            {s.logs.map((l) => (
              <li key={l.t + l.text}>
                <time>{fmt(l.t, 1)} s</time>
                {l.text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <MathBox sub="Kalkış, havada durma, iniş, kaçınma ve sınıflandırma formülleri">
        <div className="step"><span>Kalkış</span><Tex>{String.raw`T > m g \;\Rightarrow\; a_z = \tfrac{T - mg}{m} > 0`}</Tex></div>
        <div className="step"><span>Havada asılı kalma</span><Tex>{String.raw`T = m g`}</Tex></div>
        <div className="step"><span>İleri uçmak</span><span>Drone öne eğilir. İtkinin yatay parçası onu ileri iter: <Tex>{String.raw`a_x = \tfrac{T\sin\varphi}{m}, \quad \varphi = \arctan\tfrac{a_x}{g}`}</Tex></span></div>
        <div className="step"><span>Yumuşak iniş</span><span>Yere yaklaştıkça iniş hızı azalır: <Tex>{String.raw`v_z = -k\,h`}</Tex>. Yerden 5 m yüksekte 2 m/s, 1 m yüksekte 0,4 m/s.</span></div>
        <div className="step"><span>Kaçınma kararı</span><Tex>{String.raw`TTC = \frac{d}{v_{drone} - v_{engel}} < 6\,\text{s} \Rightarrow \text{irtifa degistir}`}</Tex></div>
        <div className="step"><span>Bu ne?</span><span>Hız, kanat çırpma, boyut ve yere bağlı olma ölçülür. Kara bölümündeki gibi Gauss olasılığıyla sınıflandırılır: kanat çırpıyorsa kuş, sabit hızlı ve çırpmıyorsa drone, yere bağlı ve büyükse bina.</span></div>
        <div className="step"><span>Batarya</span><Tex>{String.raw`E \approx \int T\,dt \;\;\Rightarrow\;\; \text{agir paket} = \text{daha cok enerji}`}</Tex></div>
      </MathBox>
    </>
  );
}
