import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C, lime, white, danger } from "../../theme";
import { drawCarTop, label } from "../../utils/draw";
import { clamp, fmt, gauss } from "../../utils/math";

/* =====================================================================
   CANLI SÜRÜŞ SAHNESİ
   Araç gaza basar, yavaşlar, durur, şerit değiştirir. Önüne çıkanın
   insan mı, kuş mu, cansız bir şey mi, araç mı olduğunu OLASILIKLA bulur.
   ===================================================================== */

const W = 1000, H = 380;
const PX = 18; // 1 metre = 18 piksel
const EGO_SX = 180; // aracın ekrandaki sabit yeri
const RANGE = 45; // sensör menzili (m)
const LANE_R = 1.75, LANE_L = -1.75; // şerit merkezleri (m)
const sy = (y: number) => 190 + y * PX;

type Kind = "insan" | "kus" | "kutu" | "direk" | "arac";
export const SINIFLAR = ["İnsan", "Kuş", "Cansız", "Araç"] as const;
const OZELLIK = ["Boy / en", "Hız (m/s)", "Havada mı", "Salınım", "Genişlik (m)"];

// Her sınıfın "tipik" özellikleri (ortalama μ). Bir sınıfın birden fazla hâli olabilir.
const PROTOTIP: { sinif: number; mu: number[]; ad: string }[] = [
  { sinif: 0, mu: [3.2, 1.3, 0, 1.0, 0.5], ad: "yürüyen insan" },
  { sinif: 0, mu: [3.2, 0.0, 0, 0.3, 0.5], ad: "duran insan" },
  { sinif: 1, mu: [0.7, 0.2, 0, 0.8, 0.3], ad: "yerdeki kuş" },
  { sinif: 1, mu: [0.7, 7.0, 1, 0.9, 0.3], ad: "uçan kuş" },
  { sinif: 2, mu: [0.9, 0.0, 0, 0.0, 0.6], ad: "kutu" },
  { sinif: 2, mu: [9.0, 0.0, 0, 0.0, 0.3], ad: "direk" },
  { sinif: 3, mu: [0.35, 10, 0, 0.0, 1.8], ad: "giden araç" },
  { sinif: 3, mu: [0.35, 0.0, 0, 0.0, 1.8], ad: "duran araç" },
];
const SIGMA = [0.9, 2.0, 0.35, 0.35, 0.35];
const GURULTU = [0.6, 0.8, 0.15, 0.25, 0.2];

type Obj = {
  id: number; kind: Kind; x: number; y: number; vx: number; vy: number; z: number;
  t: number; state: string; prob: number[]; feat: number[]; seen: boolean; anim: number;
};

type Log = { t: number; text: string; tip: string };

function trueFeat(o: Obj): number[] {
  const sp = Math.hypot(o.vx, o.vy);
  switch (o.kind) {
    case "insan": return [3.2, sp, 0, o.state === "yuruyor" ? 1 : 0.3, 0.5];
    case "kus": return [0.7, sp, o.z > 0.3 ? 1 : 0, 0.85, 0.3];
    case "kutu": return [0.9, 0, 0, 0, 0.6];
    case "direk": return [9, 0, 0, 0, 0.3];
    case "arac": return [0.35, sp, 0, 0, 1.8];
  }
}

/** Gauss olasılığı ile sınıflandırma: P(sınıf | özellikler) */
export function siniflandir(x: number[]): number[] {
  const L = [0, 0, 0, 0];
  for (const p of PROTOTIP) {
    let d2 = 0;
    for (let i = 0; i < x.length; i++) d2 += ((x[i] - p.mu[i]) / SIGMA[i]) ** 2;
    L[p.sinif] += Math.exp(-0.5 * Math.min(d2, 600));
  }
  const top = L.reduce((a, b) => a + b, 0) || 1;
  return L.map((l) => l / top);
}

const argmax = (a: number[]) => a.indexOf(Math.max(...a));

type Sim = {
  ego: { x: number; y: number; v: number; a: number; ty: number; head: number };
  objs: Obj[]; nextId: number; t: number; lastSpawn: number; queue: number;
  karar: string; tip: string; focus: Obj | null; ttc: number; aReq: number; dSafe: number;
  gas: number; brake: number; logs: Log[]; auto: boolean; paused: boolean;
};

const SIRA: Kind[] = ["insan", "kus", "kutu", "arac", "direk"];

function newSim(): Sim {
  return {
    ego: { x: 0, y: LANE_R, v: 10, a: 0, ty: LANE_R, head: 0 },
    objs: [], nextId: 1, t: 0, lastSpawn: -10, queue: 0,
    karar: "Seyir", tip: "seyir", focus: null, ttc: Infinity, aReq: 0, dSafe: 0,
    gas: 0, brake: 0, logs: [], auto: true, paused: false,
  };
}

function spawn(s: Sim, kind: Kind) {
  const e = s.ego;
  const base = { id: s.nextId++, kind, vx: 0, vy: 0, z: 0, t: 0, prob: [0.25, 0.25, 0.25, 0.25], feat: [0, 0, 0, 0, 0], seen: false, anim: 0 };
  if (kind === "insan") s.objs.push({ ...base, x: e.x + 56, y: -5.2, state: "bekliyor" });
  if (kind === "kus") s.objs.push({ ...base, x: e.x + 56, y: LANE_R + 0.2, state: "yerde" });
  if (kind === "kutu") s.objs.push({ ...base, x: e.x + 56, y: LANE_R, state: "sabit" });
  if (kind === "direk") s.objs.push({ ...base, x: e.x + 56, y: 4.9, state: "sabit" });
  if (kind === "arac") s.objs.push({ ...base, x: e.x + 40, y: LANE_R, vx: Math.max(e.v, 11), state: "seyir" });
  s.lastSpawn = s.t;
}

export function DriveScene() {
  useTick(100);
  const [vLimKmh, setVLim] = useState(50);
  const [overlay, setOverlay] = useState(true);
  const [, force] = useState(0);
  const st = useRef<Sim>(newSim());

  const tetikle = (k: Kind) => {
    const s = st.current;
    s.objs = [];
    s.auto = false;
    s.ego.ty = LANE_R;
    spawn(s, k);
    force((n) => n + 1);
  };

  const step = (dt: number) => {
    const s = st.current;
    const e = s.ego;
    s.t += dt;
    const vLim = vLimKmh / 3.6;

    // ---- 1) Nesneleri hareket ettir ----
    for (const o of s.objs) {
      o.t += dt;
      o.anim += dt;
      const dx = o.x - e.x;
      if (o.kind === "insan") {
        if (o.state === "bekliyor" && dx < 36) o.state = "yuruyor";
        if (o.state === "yuruyor") {
          o.vy = 1.4;
          if (o.y > 5.2) { o.state = "gecti"; o.vy = 0; }
        }
      }
      if (o.kind === "kus") {
        if (o.state === "yerde" && dx < 13) { o.state = "uctu"; o.vx = 6; o.vy = -3.5; }
        if (o.state === "uctu") o.z = Math.min(6, o.z + dt * 2.5);
      }
      if (o.kind === "arac") {
        if (o.t < 3) o.vx += clamp(12 - o.vx, -2, 2) * dt;
        else if (o.t < 6) o.vx = Math.max(2.5, o.vx - 3.5 * dt);
        else if (o.t < 9) o.vx = 2.5;
        else o.vx = Math.min(22, o.vx + 2.5 * dt);
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
    }
    s.objs = s.objs.filter((o) => o.x - e.x > -25 && o.x - e.x < 130 && o.y > -12);

    // ---- 2) Otomatik senaryo ----
    const aktif = s.objs.some((o) => o.kind !== "direk" && o.x - e.x > -6 && !(o.kind === "insan" && o.state === "gecti") && !(o.kind === "kus" && o.state === "uctu"));
    if (s.auto && !aktif && s.t - s.lastSpawn > 3.5) {
      spawn(s, SIRA[s.queue % SIRA.length]);
      s.queue++;
    }

    // ---- 3) ALGILAMA: menzildeki nesneleri ölç ve sınıflandır ----
    for (const o of s.objs) {
      const dx = o.x - e.x;
      const d = Math.hypot(dx, o.y - e.y);
      o.seen = dx > 1 && d < RANGE;
      if (!o.seen) continue;
      const k = 0.3 + 1.7 * (d / RANGE); // uzak → daha gürültülü ölçüm
      const tf = trueFeat(o);
      o.feat = tf.map((v, i) => Math.max(0, v + gauss() * GURULTU[i] * k));
      const pNew = siniflandir(o.feat);
      o.prob = o.prob.map((p, i) => 0.9 * p + 0.1 * pNew[i]); // zamanla yumuşat
    }

    // ---- 4) KARAR: gaz mı, fren mi, şerit mi? ----
    let a = clamp(0.9 * (vLim - e.v), -3, 2.2);
    let karar = "Yol açık: hız limitine kadar gaz", tip = "seyir";
    let focus: Obj | null = null, ttc = Infinity, aReq = 0, dSafe = 0;
    const solBos = !s.objs.some((o) => Math.abs(o.y - LANE_L) < 1.6 && o.x - e.x > -10 && o.x - e.x < 40);
    let engelVar = false;
    for (const o of s.objs) {
      if (!o.seen) continue;
      const dx = o.x - e.x;
      const lat = o.y - e.y;
      const cls = argmax(o.prob);
      const yolda = Math.abs(lat) < 1.7;
      const tVar = dx / Math.max(e.v, 1) + 2; // varış süresi + 2 s güvenlik payı
      const latSonra = lat + o.vy * tVar;
      const girecek = Math.abs(latSonra) < 1.7 || Math.sign(lat) !== Math.sign(latSonra);
      let aO = Infinity, k = "", tp = "";
      if (o.prob[0] > 0.35 && (yolda || (girecek && Math.abs(o.vy) > 0.2))) {
        // İNSAN: güvenlik için %35 bile yeterli → dur
        const durMes = Math.max(dx - 5, 0.4);
        const req = (e.v * e.v) / (2 * durMes);
        aO = e.v < 0.3 ? -2 : -Math.min(9, req * 1.15 + 0.4);
        k = e.v < 0.3 ? "Yaya geçiyor: bekle" : "Yaya algılandı: fren!";
        tp = "insan";
        aReq = req;
      } else if (cls === 1 && o.z < 0.3 && yolda && dx < 35) {
        aO = clamp(1.2 * (5.5 - e.v), -3.5, 1);
        k = "Kuş: yavaşla, kaçmasını bekle"; tp = "kus";
      } else if (cls === 2 && yolda && dx < 38) {
        engelVar = true;
        if (solBos) { e.ty = LANE_L; k = "Cansız engel: şerit değiştir"; tp = "kutu"; aO = clamp(0.9 * (Math.min(vLim, 9) - e.v), -3, 1); }
        else { const durMes = Math.max(dx - 4, 0.4); aO = -Math.min(9, (e.v * e.v) / (2 * durMes) * 1.15); k = "Engel, sol şerit dolu: dur"; tp = "kutu"; }
      } else if (cls === 3 && yolda) {
        dSafe = 5 + 2 * e.v;
        aO = clamp(0.35 * (dx - 4.5 - dSafe) + 0.9 * (o.vx - e.v), -7, 2.2);
        k = "Öndeki araç: 2 saniye kuralı"; tp = "arac";
      } else if (cls === 2 && !yolda && dx < 25 && tip === "seyir") {
        k = "Cansız nesne yol dışında: yok say"; tp = "direk";
        if (!focus) focus = o;
        karar = k; tip = tp;
        continue;
      }
      if (aO < a) {
        a = aO; karar = k; tip = tp; focus = o;
        ttc = e.v > 0.3 ? dx / Math.max(e.v - (o.kind === "arac" ? o.vx : 0), 0.01) : Infinity;
      }
    }
    // engel geçildiyse sağ şeride dön
    if (!engelVar && e.ty === LANE_L) {
      const sagBos = !s.objs.some((o) => Math.abs(o.y - LANE_R) < 1.6 && o.x - e.x > -9 && o.x - e.x < 25);
      if (sagBos) e.ty = LANE_R;
    }
    if (!focus) {
      const yakin = s.objs.filter((o) => o.seen).sort((p, q) => p.x - q.x)[0];
      if (yakin) focus = yakin;
    }

    // ---- 5) HAREKET: v = v + a·Δt, x = x + v·Δt ----
    e.a = a;
    e.v = Math.max(0, e.v + a * dt);
    const vyLat = clamp((e.ty - e.y) * 2.2, -2.6, 2.6);
    e.y += vyLat * dt;
    e.head = Math.atan2(vyLat, Math.max(e.v, 0.5));
    e.x += e.v * dt;
    s.gas = s.gas * 0.8 + (a > 0 ? a / 2.2 : 0) * 0.2;
    s.brake = s.brake * 0.8 + (a < 0 ? Math.min(1, -a / 9) : 0) * 0.2;
    if (tip !== s.tip) s.logs.unshift({ t: s.t, text: karar, tip });
    s.logs = s.logs.slice(0, 6);
    Object.assign(s, { karar, tip, focus, ttc, aReq, dSafe });
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    if (!s.paused) {
      const n = 4;
      for (let i = 0; i < n; i++) step(dt / n);
    }
    const e = s.ego;
    const sx = (x: number) => EGO_SX + (x - e.x) * PX;

    // --- arka plan: binalar, kaldırım, yol ---
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const blok = 14;
    const k0 = Math.floor((e.x - 15) / blok);
    for (let k = k0; k < k0 + 6; k++) {
      const hash = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
      const bx = sx(k * blok);
      const bw = (blok - 3) * PX;
      ctx.fillStyle = "#22232E";
      ctx.fillRect(bx, 0, bw, sy(-6.5) - 10 - hash * 25);
      ctx.fillRect(bx + 20, sy(6.5) + 10 + hash * 20, bw - 30, h);
      ctx.fillStyle = lime(0.12 + hash * 0.15);
      for (let j = 0; j < 4; j++) ctx.fillRect(bx + 14 + j * 52, 14 + (j % 2) * 18, 20, 10);
    }
    // ağaçlar
    for (let k = Math.floor((e.x - 15) / 9); k < Math.floor((e.x - 15) / 9) + 8; k++) {
      const tx = sx(k * 9 + 4);
      ctx.fillStyle = "#2B3A24";
      ctx.beginPath();
      ctx.arc(tx, sy(-6.9), 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#2B2D3A";
    ctx.fillRect(0, sy(-6.5), w, 3 * PX);
    ctx.fillRect(0, sy(3.5), w, 3 * PX);
    ctx.strokeStyle = "#33354A";
    ctx.lineWidth = 1;
    for (let k = Math.floor(e.x / 2) - 12; k < Math.floor(e.x / 2) + 32; k++) {
      ctx.beginPath();
      ctx.moveTo(sx(k * 2), sy(-6.5));
      ctx.lineTo(sx(k * 2), sy(-3.5));
      ctx.moveTo(sx(k * 2), sy(3.5));
      ctx.lineTo(sx(k * 2), sy(6.5));
      ctx.stroke();
    }
    ctx.fillStyle = "#24252F";
    ctx.fillRect(0, sy(-3.5), w, 7 * PX);
    ctx.fillStyle = white(0.85);
    ctx.fillRect(0, sy(-3.5), w, 2);
    ctx.fillRect(0, sy(3.5) - 2, w, 2);
    for (let k = Math.floor(e.x / 6) - 6; k < Math.floor(e.x / 6) + 12; k++) ctx.fillRect(sx(k * 6), sy(0) - 1.5, 3 * PX, 3);

    // yaya geçidi
    for (const o of s.objs) {
      if (o.kind !== "insan") continue;
      ctx.fillStyle = white(0.18);
      for (let j = 0; j < 7; j++) ctx.fillRect(sx(o.x) - 22, sy(-3.3 + j), 44, 0.55 * PX);
    }

    // --- kamera görüş konisi ---
    if (overlay) {
      const fx = sx(e.x) + 40, fy = sy(e.y);
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, RANGE * PX);
      g.addColorStop(0, lime(0.16));
      g.addColorStop(1, lime(0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.arc(fx, fy, RANGE * PX, e.head - 0.42, e.head + 0.42);
      ctx.closePath();
      ctx.fill();
    }

    // --- nesneler ---
    for (const o of s.objs) {
      const ox = sx(o.x), oy = sy(o.y);
      if (o.kind === "insan") {
        const sw = o.state === "yuruyor" ? Math.sin(o.anim * 9) * 6 : 0;
        ctx.strokeStyle = "#FFFFFF";
        ctx.fillStyle = "#FFFFFF";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(ox, oy - 24, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ox, oy - 17);
        ctx.lineTo(ox, oy - 3);
        ctx.moveTo(ox, oy - 3);
        ctx.lineTo(ox - sw, oy + 10);
        ctx.moveTo(ox, oy - 3);
        ctx.lineTo(ox + sw, oy + 10);
        ctx.moveTo(ox - 7 + sw * 0.5, oy - 9);
        ctx.lineTo(ox, oy - 14);
        ctx.lineTo(ox + 7 - sw * 0.5, oy - 9);
        ctx.stroke();
      } else if (o.kind === "kus") {
        const flap = o.state === "uctu" ? Math.sin(o.anim * 18) * 7 : 0;
        const by = oy - o.z * 6;
        if (o.state === "uctu") {
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.beginPath();
          ctx.ellipse(ox, oy + 4, 8, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ox - 12, by - 4 - flap);
        ctx.quadraticCurveTo(ox - 5, by - 6, ox, by);
        ctx.quadraticCurveTo(ox + 5, by - 6, ox + 12, by - 4 - flap);
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.ellipse(ox, by + 1, 4.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        if (o.state === "yerde") {
          ctx.fillRect(ox + 3, by + (Math.sin(o.anim * 6) > 0.6 ? 3 : 0) - 1, 4, 2);
        }
      } else if (o.kind === "kutu") {
        ctx.fillStyle = "#8A8C99";
        ctx.fillRect(ox - 11, oy - 11, 22, 22);
        ctx.strokeStyle = C.bg;
        ctx.lineWidth = 2;
        ctx.strokeRect(ox - 11, oy - 11, 22, 22);
        ctx.beginPath();
        ctx.moveTo(ox - 11, oy);
        ctx.lineTo(ox + 11, oy);
        ctx.stroke();
      } else if (o.kind === "direk") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(ox, oy - 2, 34, 5);
        ctx.fillStyle = "#DADBE0";
        ctx.beginPath();
        ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === "arac") {
        drawCarTop(ctx, ox, oy, 0, 4.5 * PX, 1.9 * PX, "#DADBE0");
        if (o.t > 3 && o.t < 9) {
          ctx.fillStyle = C.danger;
          ctx.shadowColor = C.danger;
          ctx.shadowBlur = 12;
          ctx.fillRect(ox - 2.25 * PX - 1, oy - 13, 4, 7);
          ctx.fillRect(ox - 2.25 * PX - 1, oy + 6, 4, 7);
          ctx.shadowBlur = 0;
        }
      }
    }

    // --- bizim araç ---
    const ex = sx(e.x), ey = sy(e.y);
    if (s.gas > 0.25) {
      ctx.strokeStyle = lime(0.5 * s.gas);
      ctx.lineWidth = 2;
      for (let j = -1; j <= 1; j++) {
        ctx.beginPath();
        ctx.moveTo(ex - 52, ey + j * 10);
        ctx.lineTo(ex - 52 - 30 * s.gas, ey + j * 10);
        ctx.stroke();
      }
    }
    drawCarTop(ctx, ex, ey, e.head, 4.6 * PX, 1.9 * PX, C.lime);
    if (s.brake > 0.05) {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(e.head);
      ctx.fillStyle = danger(0.4 + s.brake * 0.6);
      ctx.shadowColor = C.danger;
      ctx.shadowBlur = 10 + s.brake * 25;
      ctx.fillRect(-2.3 * PX - 2, -14, 5, 8);
      ctx.fillRect(-2.3 * PX - 2, 6, 5, 8);
      ctx.restore();
    }

    // --- algılama kutuları ---
    if (overlay) {
      for (const o of s.objs) {
        if (!o.seen) continue;
        const cls = argmax(o.prob);
        const p = o.prob[cls];
        const ox = sx(o.x), oy = sy(o.y) - (o.kind === "insan" ? 8 : o.kind === "kus" ? o.z * 6 : 0);
        const bw = o.kind === "arac" ? 4.8 * PX : o.kind === "insan" ? 30 : 34;
        const bh = o.kind === "arac" ? 2.3 * PX : o.kind === "insan" ? 50 : 30;
        const isFocus = s.focus === o;
        const col = cls === 0 ? C.danger : C.lime;
        ctx.strokeStyle = col;
        ctx.lineWidth = isFocus ? 2.5 : 1.5;
        const x0 = ox - bw / 2, y0 = oy - bh / 2, cl = 8;
        ctx.beginPath();
        for (const [cx, cy, dx, dy] of [[x0, y0, 1, 1], [x0 + bw, y0, -1, 1], [x0, y0 + bh, 1, -1], [x0 + bw, y0 + bh, -1, -1]]) {
          ctx.moveTo(cx + dx * cl, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * cl);
        }
        ctx.stroke();
        const d = o.x - e.x;
        const txt = `${SINIFLAR[cls]} %${fmt(p * 100, 0)} · ${fmt(d, 1)} m`;
        ctx.font = "600 12px 'DM Sans', system-ui, sans-serif";
        const tw = ctx.measureText(txt).width + 12;
        ctx.fillStyle = col;
        ctx.fillRect(x0, y0 - 20, tw, 18);
        label(ctx, txt, x0 + 6, y0 - 11, C.bg, 12, "left", 700);
        if (isFocus) {
          ctx.strokeStyle = lime(0.4);
          ctx.setLineDash([4, 5]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(ex + 40, ey);
          ctx.lineTo(ox, oy);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // --- HUD ---
    ctx.fillStyle = "rgba(25,26,35,0.85)";
    ctx.beginPath();
    ctx.roundRect(14, h - 58, 230, 44, 12);
    ctx.fill();
    label(ctx, `${fmt(e.v * 3.6, 0)}`, 30, h - 36, C.lime, 26, "left", 800);
    label(ctx, "km/sa", 78, h - 32, C.muted, 12, "left", 600);
    const tag = s.brake > 0.08 ? "FREN" : s.gas > 0.12 ? "GAZ" : e.v < 0.2 ? "DURDU" : "SEYİR";
    ctx.fillStyle = tag === "FREN" ? C.danger : tag === "GAZ" ? C.lime : "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(140, h - 48, 90, 24, 8);
    ctx.fill();
    label(ctx, tag, 185, h - 36, C.bg, 13, "center", 800);
    if (s.paused) label(ctx, "DURAKLATILDI", w / 2, 24, C.white, 16, "center", 800);
  };

  const s = st.current;
  const e = s.ego;
  const f = s.focus;
  const fcls = f ? argmax(f.prob) : -1;
  const kmh = e.v * 3.6;
  const ang = Math.PI * (1 - Math.min(kmh, 80) / 80);

  return (
    <>
      <div className="btnrow" style={{ marginBottom: 14 }}>
        <Btn on={s.auto} onClick={() => { s.auto = true; s.objs = []; s.lastSpawn = -10; force((n) => n + 1); }}>Otomatik senaryo</Btn>
        <Btn onClick={() => tetikle("insan")}>Yaya geçsin</Btn>
        <Btn onClick={() => tetikle("kus")}>Yolda kuş</Btn>
        <Btn onClick={() => tetikle("kutu")}>Yolda kutu</Btn>
        <Btn onClick={() => tetikle("arac")}>Öndeki araç yavaşlasın</Btn>
        <Btn onClick={() => tetikle("direk")}>Yol kenarında direk</Btn>
        <span style={{ flex: 1 }} />
        <Btn on={overlay} onClick={() => setOverlay(!overlay)}>Algılama katmanı</Btn>
        <Btn primary onClick={() => { s.paused = !s.paused; force((n) => n + 1); }}>{s.paused ? "Devam" : "Duraklat"}</Btn>
      </div>
      <Stage width={W} height={H} draw={draw} />

      <div className="dash">
        <div className="w c3">
          <div className="w-title">Hız</div>
          <svg viewBox="0 0 180 110" width="100%">
            <path d="M 15 95 A 75 75 0 0 1 165 95" fill="none" stroke="#F3F3F3" strokeWidth="16" strokeLinecap="round" />
            <path d="M 15 95 A 75 75 0 0 1 165 95" fill="none" stroke="#191A23" strokeWidth="16" strokeLinecap="round" strokeDasharray="236" strokeDashoffset={236 * (1 - Math.min(kmh, 80) / 80)} opacity="0.12" />
            <path d="M 15 95 A 75 75 0 0 1 165 95" fill="none" stroke="#B9FF66" strokeWidth="12" strokeLinecap="round" strokeDasharray="236" strokeDashoffset={236 * (1 - Math.min(kmh, 80) / 80)} />
            <line x1="90" y1="95" x2={90 + Math.cos(ang) * 60} y2={95 - Math.sin(ang) * 60} stroke="#191A23" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="90" cy="95" r="6" fill="#191A23" />
            <text x="90" y="74" textAnchor="middle" fontSize="26" fontWeight="800" fill="#191A23">{fmt(kmh, 0)}</text>
          </svg>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
            <span>km/sa</span>
            <span>limit <b>{vLimKmh}</b></span>
          </div>
        </div>
        <div className="w c3">
          <div className="w-title">Pedallar <span>a = {fmt(e.a, 1)} m/s²</span></div>
          <div className="pedals">
            <div className="pedal">
              <div className="tube"><i style={{ height: `${s.gas * 100}%`, background: "#B9FF66" }} /></div>
              Gaz %{fmt(s.gas * 100, 0)}
            </div>
            <div className="pedal">
              <div className="tube"><i style={{ height: `${s.brake * 100}%`, background: "#FF6B6B" }} /></div>
              Fren %{fmt(s.brake * 100, 0)}
            </div>
          </div>
        </div>
        <div className="w ink c6">
          <div className="w-title">Aracın kararı <span>saniyede 240 kez</span></div>
          <div className="decision" style={{ color: s.tip === "insan" ? "#FF6B6B" : "#B9FF66" }}>{s.karar}</div>
          <div className="formula-live" style={{ marginTop: 10, color: "#DADBE0" }}>
            {f ? (
              <>
                mesafe d = <b>{fmt(f.x - e.x, 1)} m</b> · hız v = <b>{fmt(e.v, 1)} m/s</b>
                <br />
                çarpışmaya kalan süre: <Tex>{String.raw`TTC = \tfrac{d}{v}`}</Tex> = <b>{Number.isFinite(s.ttc) && s.ttc < 99 ? fmt(s.ttc, 1) + " s" : "—"}</b>
                {s.tip === "insan" && <> · gerekli fren: <Tex>{String.raw`a = \tfrac{v^2}{2d}`}</Tex> = <b>{fmt(s.aReq, 1)} m/s²</b></>}
                {s.tip === "arac" && <> · güvenli mesafe: <Tex>{String.raw`d_g = 5 + 2v`}</Tex> = <b>{fmt(s.dSafe, 1)} m</b></>}
              </>
            ) : (
              <>Önü boş. Gaz: <Tex>{String.raw`a = k\,(v_{limit} - v)`}</Tex> = <b>{fmt(e.a, 2)} m/s²</b></>
            )}
          </div>
        </div>
        <div className="w c6">
          <div className="w-title">
            Bu ne? (olasılık) <span>{f ? `${fmt(f.x - e.x, 0)} m ileride` : "menzilde nesne yok"}</span>
          </div>
          {SINIFLAR.map((ad, i) => (
            <div key={ad} className={"prob" + (i === fcls ? " top" : "")}>
              <span>{ad}</span>
              <span className="bar"><i style={{ width: `${f ? f.prob[i] * 100 : 0}%` }} /></span>
              <b>%{f ? fmt(f.prob[i] * 100, 0) : 0}</b>
            </div>
          ))}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            {OZELLIK.map((o, i) => (
              <span key={o} className="chip" style={{ fontSize: 12 }}>
                {o}: <b>{f ? fmt(f.feat[i], 1) : "–"}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="w c6">
          <div className="w-title">Olay günlüğü</div>
          <ul className="loglist">
            {s.logs.map((l) => (
              <li key={l.t}>
                <time>{fmt(l.t, 1)} s</time>
                {l.text}
              </li>
            ))}
            {s.logs.length === 0 && <li>Başlıyor…</li>}
          </ul>
          <div style={{ marginTop: 12 }}>
            <Slider label="Hız limiti" value={vLimKmh} min={30} max={70} step={5} unit="km/sa" onChange={setVLim} />
          </div>
        </div>
      </div>

      <MathBox sub="Algılama olasılığı, çarpışma süresi, fren ve takip formülleri">
        <p><b>1) Bu ne?</b> Kamera ve LiDAR her nesne için 5 sayı ölçer: boy/en oranı, hız, havada mı, salınım (yürüme ya da kanat çırpma), genişlik. Her sınıfın tipik değerleri (μ) bilinir. Ölçüm hangi sınıfa daha yakınsa onun olasılığı yüksek çıkar:</p>
        <Tex block>{String.raw`P(\text{sinif}\mid x) = \frac{L_{\text{sinif}}}{\sum_k L_k}, \qquad L = \exp\!\Big(-\tfrac12\sum_i \big(\tfrac{x_i-\mu_i}{\sigma_i}\big)^2\Big)`}</Tex>
        <p>Uzaktaki nesnenin ölçümü gürültülüdür, o yüzden olasılık önce kararsızdır. Araç yaklaştıkça %90'ın üstüne çıkar. <b>Güvenlik kuralı:</b> İnsan olasılığı %35'i geçerse araç onu insan sayar ve durur.</p>
        <table className="results" style={{ marginBottom: 12 }}>
          <thead><tr><th>Sınıf</th><th>Boy/en</th><th>Hız</th><th>Havada</th><th>Salınım</th><th>Genişlik</th></tr></thead>
          <tbody>
            <tr><td>İnsan</td><td>3,2</td><td>0–1,3</td><td>0</td><td>yüksek</td><td>0,5 m</td></tr>
            <tr><td>Kuş</td><td>0,7</td><td>0 / 7</td><td>0 / 1</td><td>yüksek</td><td>0,3 m</td></tr>
            <tr><td>Cansız (kutu, direk)</td><td>0,9 / 9</td><td>0</td><td>0</td><td>yok</td><td>0,3–0,6 m</td></tr>
            <tr><td>Araç</td><td>0,35</td><td>0–10</td><td>0</td><td>yok</td><td>1,8 m</td></tr>
          </tbody>
        </table>
        <div className="step"><span>2) Çarpışmaya kalan süre</span><Tex>{String.raw`TTC = \dfrac{d}{v}`}</Tex></div>
        <div className="step"><span>3) Durmak için gereken fren</span><Tex>{String.raw`a_{gerekli} = \dfrac{v^2}{2\,d}`}</Tex></div>
        <div className="step"><span>4) Takip mesafesi</span><Tex>{String.raw`d_{guvenli} = 5 + 2v \;\;(\text{2 saniye kurali}),\quad a = k_1(d-d_{guvenli}) + k_2(v_{on}-v)`}</Tex></div>
        <div className="step"><span>5) Hareket (her adımda)</span><Tex>{String.raw`v \leftarrow v + a\,\Delta t, \qquad x \leftarrow x + v\,\Delta t`}</Tex></div>
        <p className="note">Kuş için araç tam durmaz, yavaşlar: kuşlar araç yaklaşınca kaçar. Kutu gibi cansız bir engel için sol şerit boşsa şerit değiştirir, doluysa durur.</p>
      </MathBox>
    </>
  );
}
