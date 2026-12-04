import { useEffect, useRef, useState } from "react";
import { useFullscreen } from "../hooks/useFullscreen";
import { Stage, type DrawFn } from "../components/Stage";
import { useTick } from "../components/Controls";
import { View, add, cross, hash, hex, len, mathTag, mul, norm, sub, type V3 } from "./engine";
import { clamp, fmt } from "../utils/math";

/* =====================================================================
   3B OTONOM UÇUŞ SİMÜLATÖRÜ — şehir üstünde teslimat drone'u
   - Rota planı: binaların en az 12 m üstünden geçen irtifa profili
   - Kontrol: hedef noktaya hız komutu → ivme → itki vektörü  T = m·(a + g)
   - Kaçınma: çarpışmaya kalan süre TTC = d / v_yaklaşma < 6 s → tırman
   - Rüzgâr: yere göre hız = havaya göre hız + rüzgâr
   - İniş: yere yaklaştıkça yavaşla  v_z = −k·h
   ===================================================================== */

const W = 1280, H = 720;
const G = 9.81;
const BLOK = 40, SOKAK = 12;
const A: V3 = [0, 0, 0];
const B: V3 = [480, 120, 0];
const DIR = norm(sub(B, A));
const ROTA_L = len(sub(B, A));

/** (x, y) noktasındaki binanın yüksekliği (yoksa 0) */
function binaH(x: number, y: number) {
  const i = Math.floor(x / BLOK), j = Math.floor(y / BLOK);
  const lx = x - i * BLOK, ly = y - j * BLOK;
  if (lx < 9 || lx > 31 || ly < 9 || ly > 31) return 0;
  return binaHucre(i, j);
}
function binaHucre(i: number, j: number) {
  if (hash(i * 31 + j * 17) < 0.1) return 0;
  return 8 + Math.pow(hash(i * 13 + j * 7 + 3), 1.6) * 70;
}

/** Rota irtifa profili: binaların 12 m üstü, en az 35 m, eğim sınırlı */
const PROFIL: number[] = (() => {
  const n = Math.ceil(ROTA_L / 2) + 1;
  const z = new Array(n).fill(35);
  const nx = -DIR[1], ny = DIR[0];
  for (let i = 0; i < n; i++) {
    const u = i * 2;
    for (let du = -10; du <= 10; du += 2)
      for (let lat = -10; lat <= 10; lat += 2) {
        const x = A[0] + DIR[0] * (u + du) + nx * lat, y = A[1] + DIR[1] * (u + du) + ny * lat;
        z[i] = Math.max(z[i], binaH(x, y) + 12);
      }
  }
  for (let i = n - 2; i >= 0; i--) z[i] = Math.max(z[i], z[i + 1] - 1.2);
  for (let i = 1; i < n; i++) z[i] = Math.max(z[i], z[i - 1] - 1.2);
  return z;
})();
const profil = (u: number) => {
  const f = clamp(u, 0, ROTA_L) / 2;
  const i = Math.floor(f), t = f - i;
  return PROFIL[Math.min(i, PROFIL.length - 1)] * (1 - t) + PROFIL[Math.min(i + 1, PROFIL.length - 1)] * t;
};
const rota = (u: number): V3 => {
  const uu = clamp(u, 0, ROTA_L);
  return [A[0] + DIR[0] * uu, A[1] + DIR[1] * uu, profil(uu)];
};

type Faz = "hazir" | "kalkis" | "seyir" | "kacinma" | "inis" | "teslim" | "acil";
type Ucan = { p: V3; v: V3; anim: number; tur: "kus" | "drone" };
export type DScenario = "teslimat" | "kus" | "drone" | "ruzgar" | "batarya" | "agir";
const SENARYO: { id: DScenario; ad: string }[] = [
  { id: "teslimat", ad: "Normal" },
  { id: "kus", ad: "Kuş sürüsü" },
  { id: "drone", ad: "Karşı drone" },
  { id: "ruzgar", ad: "Rüzgâr" },
  { id: "batarya", ad: "Batarya az" },
  { id: "agir", ad: "Ağır paket" },
];

type Sim = {
  t: number; faz: Faz; p: V3; v: V3; up: V3; head: V3; T: number; m: number; bat: number; u: number;
  avoidUntil: number; paket: boolean; doneAt: number; scenario: DScenario; paused: boolean; spawned: boolean;
  flyers: Ucan[]; logs: { t: number; text: string }[]; minClear: number; startBat: number;
  now: { title: string; formula: string; text: string; short: string };
  focus: V3 | null; cam: V3 | null; camT: V3 | null; trail: V3[]; landXY: [number, number] | null;
};

function newSim(sc: DScenario, payload: number): Sim {
  const bat = sc === "batarya" ? 0.2 : 1;
  return {
    t: 0, faz: "hazir", p: [A[0], A[1], 0], v: [0, 0, 0], up: [0, 0, 1], head: [DIR[0], DIR[1], 0], T: 0, m: 1.8 + payload, bat, u: 0,
    avoidUntil: -1, paket: true, doneAt: -1, scenario: sc, paused: false, spawned: false,
    flyers: [], logs: [{ t: 0, text: "Görev yüklendi: A → B teslimat" }], minClear: 99, startBat: bat,
    now: { title: "", formula: "", text: "", short: "" }, focus: null, cam: null, camT: null, trail: [], landXY: null,
  };
}

export function DroneSim3D() {
  useTick(150);
  const [hiz, setHiz] = useState(11);
  const [yuk, setYuk] = useState(0.8);
  const [ruzgar, setRuzgar] = useState(0);
  const [tog, setTog] = useState({ bina: true, kutu: true, rota: true, mat: true });
  const [camMode, setCamMode] = useState<"takip" | "kus" | "fpv">("takip");
  const [gece, setGece] = useState(true);
  const [panels, setPanels] = useState(true);
  const [, force] = useState(0);
  const st = useRef<Sim>(newSim("teslimat", 0.8));
  const wrap = useRef<HTMLDivElement>(null);
  const tamEkran = useFullscreen(wrap);
  const tamEkranRef = useRef(tamEkran.degistir);
  tamEkranRef.current = tamEkran.degistir;
  const view = useRef(new View(W, H, 62));

  const kur = (sc: DScenario) => {
    const payload = sc === "agir" ? 2.4 : yuk;
    if (sc === "agir") setYuk(2.4);
    setRuzgar(sc === "ruzgar" ? 9 : 0);
    st.current = newSim(sc, payload);
    force((x) => x + 1);
  };
  const log = (s: Sim, text: string) => {
    if (s.logs[0]?.text !== text) s.logs.unshift({ t: s.t, text });
    s.logs = s.logs.slice(0, 5);
  };

  const windVec = (t: number): V3 => {
    if (ruzgar <= 0) return [0, 0, 0];
    const gust = 1 + 0.35 * Math.sin(t * 0.9) + 0.2 * Math.sin(t * 2.3);
    return [0, -ruzgar * gust, 0]; // kuzeyden güneye esiyor
  };

  const step = (dt: number) => {
    const s = st.current;
    s.t += dt;
    if (s.paket) s.m = 1.8 + (s.scenario === "agir" ? 2.4 : yuk);
    if (s.faz === "teslim") {
      s.T = 0;
      if (s.t - s.doneAt > 6) {
        const yeni = newSim(s.scenario, yuk);
        st.current = yeni;
      }
      return;
    }

    // --- engeller (kuş sürüsü, diğer drone) ---
    if (!s.spawned && s.faz === "seyir" && s.u > 60) {
      s.spawned = true;
      const nx = -DIR[1], ny = DIR[0];
      if (s.scenario === "kus") {
        const c = rota(s.u + 100);
        for (let k = 0; k < 7; k++)
          // kuşlar yandan gelir; drone'la aynı anda rotaya varacak şekilde (≈ 100 m / hız) yerleştirilir
          s.flyers.push({ p: [c[0] - nx * (7 * (100 / hiz) + k * 2.5) + DIR[0] * (k % 3) * 3, c[1] - ny * (7 * (100 / hiz) + k * 2.5) + DIR[1] * (k % 3) * 3, c[2] + (k % 2) * 1.5], v: [nx * 7, ny * 7, 0], anim: k, tur: "kus" });
        log(s, "Kuş sürüsü menzile girdi");
      }
      if (s.scenario === "drone") {
        const c = rota(s.u + 130);
        s.flyers.push({ p: [c[0], c[1], profil(s.u + 60)], v: [-DIR[0] * 9, -DIR[1] * 9, 0], anim: 0, tur: "drone" });
        log(s, "Başka bir drone algılandı");
      }
    }
    for (const f of s.flyers) {
      f.anim += dt;
      f.p = add(f.p, mul(f.v, dt));
    }
    s.flyers = s.flyers.filter((f) => len(sub(f.p, s.p)) < 260);

    // --- algılama + kaçınma kararı ---
    let focus: V3 | null = null;
    let tehlike: { ttc: number; d: number; tur: string } | null = null;
    for (const f of s.flyers) {
      const rel = sub(f.p, s.p);
      const d = len(rel);
      s.minClear = Math.min(s.minClear, d);
      if (d > 90) continue;
      const relv = sub(f.v, s.v);
      const yaklas = -(rel[0] * relv[0] + rel[1] * relv[1] + rel[2] * relv[2]) / Math.max(d, 0.1);
      const ttc = yaklas > 0.2 ? d / yaklas : Infinity;
      if (!tehlike || ttc < tehlike.ttc) tehlike = { ttc, d, tur: f.tur };
      if (!focus || d < len(sub(focus, s.p))) focus = f.p;
      // en yakın yaklaşma: t* = −(r·v)/|v|²,  kaçırma mesafesi = |r + v·t*|
      const vv = relv[0] ** 2 + relv[1] ** 2 + relv[2] ** 2;
      const tStar = vv > 0.01 ? -(rel[0] * relv[0] + rel[1] * relv[1] + rel[2] * relv[2]) / vv : Infinity;
      const miss = Number.isFinite(tStar) ? len(add(rel, mul(relv, tStar))) : d;
      const tehlikeli = tStar > 0 && tStar < 7 && miss < 14;
      if (tehlikeli && (!tehlike || tStar < tehlike.ttc)) tehlike = { ttc: tStar, d, tur: f.tur };
      if (tehlikeli && s.avoidUntil < s.t + 1) {
        if (s.avoidUntil < s.t) log(s, f.tur === "kus" ? "Kuş sürüsü: üstünden geç (+14 m)" : "Drone: dikey ayrılma (+14 m)");
        s.avoidUntil = s.t + 4;
      }
    }

    // --- görev aşaması ve hedef nokta ---
    const hedefZ = profil(s.u);
    let pt: V3 = rota(s.u);
    let vff: V3 = [0, 0, 0];
    let vzInis: number | null = null;
    const kacin = s.t < s.avoidUntil;
    if (s.faz === "hazir") {
      pt = [A[0], A[1], 0];
      if (s.t > 1) { s.faz = "kalkis"; log(s, "Kalkış: T > m·g"); }
    } else if (s.faz === "kalkis") {
      pt = [A[0], A[1], hedefZ];
      if (s.p[2] > hedefZ - 1.5) { s.faz = "seyir"; log(s, `Seyir: ${fmt(hedefZ, 0)} m irtifa`); }
    } else if (s.faz === "seyir" || s.faz === "kacinma") {
      if (len(sub(rota(s.u), s.p)) < 18 && s.u < ROTA_L) s.u = Math.min(ROTA_L, s.u + hiz * dt);
      pt = rota(s.u);
      if (s.u < ROTA_L) vff = [DIR[0] * hiz, DIR[1] * hiz, 0];
      if (kacin) pt = [pt[0], pt[1], pt[2] + 14];
      s.faz = kacin ? "kacinma" : "seyir";
      const yatay = Math.hypot(B[0] - s.p[0], B[1] - s.p[1]);
      if (s.u >= ROTA_L && yatay < 2 && Math.hypot(s.v[0], s.v[1]) < 0.8) { s.faz = "inis"; log(s, "Hedefin üstünde: iniş"); }
      if (s.bat < 0.12) {
        s.faz = "acil";
        s.landXY = [Math.round(s.p[0] / BLOK) * BLOK, Math.round(s.p[1] / BLOK) * BLOK];
        log(s, "Batarya kritik: en yakın sokağa acil iniş");
      }
    } else if (s.faz === "inis" || s.faz === "acil") {
      const xy = s.faz === "acil" && s.landXY ? s.landXY : [B[0], B[1]];
      const yatay = Math.hypot(xy[0] - s.p[0], xy[1] - s.p[1]);
      pt = [xy[0], xy[1], s.p[2]];
      if (yatay < 3) vzInis = -clamp(0.4 * s.p[2], 0.4, 3);
      if (s.p[2] <= 0.05 && yatay < 3) {
        if (s.faz === "inis") { s.faz = "teslim"; s.paket = false; s.doneAt = s.t; log(s, "Paket teslim edildi!"); }
        else { s.faz = "teslim"; s.doneAt = s.t; log(s, "Güvenli acil iniş yapıldı"); }
        s.v = [0, 0, 0];
        return;
      }
    }

    // --- kontrol: hız komutu → ivme → itki ---
    const ex = pt[0] - s.p[0], ey = pt[1] - s.p[1];
    let vdx = vff[0] + 1.0 * ex, vdy = vff[1] + 1.0 * ey;
    const vmax = hiz + 4;
    const vh = Math.hypot(vdx, vdy);
    if (vh > vmax) { vdx *= vmax / vh; vdy *= vmax / vh; }
    const vdz = vzInis !== null ? vzInis : clamp(1.2 * (pt[2] - s.p[2]), -5, 7);
    if (s.faz === "hazir") { s.T = 0; return; }
    let aCmd: V3 = [2.2 * (vdx - s.v[0]), 2.2 * (vdy - s.v[1]), 2.4 * (vdz - s.v[2])];
    const aL = len(aCmd);
    if (aL > 6) aCmd = mul(aCmd, 6 / aL);
    const thrustVec: V3 = mul(add(aCmd, [0, 0, G]), s.m); // T = m·(a + g)
    s.T = len(thrustVec);
    s.up = norm(thrustVec);
    const w = windVec(s.t);
    const aDrag: V3 = [0.3 * (w[0] - s.v[0]), 0.3 * (w[1] - s.v[1]), -0.3 * s.v[2]];
    const aReal = add(aCmd, aDrag);
    s.v = add(s.v, mul(aReal, dt));
    s.p = add(s.p, mul(s.v, dt));
    if (s.p[2] < 0) { s.p[2] = 0; s.v[2] = Math.max(0, s.v[2]); }
    const hv = Math.hypot(s.v[0], s.v[1]);
    // Burun yönü hız yönüne YUMUŞAKÇA döner (rüzgâr esintisinde kamera sallanmasın)
    if (hv > 1.5) {
      const kh = Math.min(1, dt * 2.2);
      const hx = s.head[0] + (s.v[0] / hv - s.head[0]) * kh, hy = s.head[1] + (s.v[1] / hv - s.head[1]) * kh;
      const hl = Math.hypot(hx, hy) || 1;
      s.head = [hx / hl, hy / hl, 0];
    }
    s.bat = Math.max(0, s.bat - s.T * dt * 0.0002);
    if (Math.floor(s.t * 4) !== Math.floor((s.t - dt) * 4)) {
      s.trail.push([...s.p] as V3);
      if (s.trail.length > 400) s.trail.shift();
    }

    // --- "şu an hesaplanan" ---
    const mg = s.m * G;
    if (s.faz === "kalkis") s.now = { title: "Kalkış: itki ağırlığı yenmeli", formula: `T = ${fmt(s.T, 1)} N  >  m·g = ${fmt(s.m, 1)}·9,81 = ${fmt(mg, 1)} N`, text: "Net kuvvet yukarı olduğu için drone yükselir.", short: `T = ${fmt(s.T, 0)} N > m·g = ${fmt(mg, 0)} N` };
    else if ((s.faz === "kacinma" || s.t < s.avoidUntil) && tehlike) s.now = { title: tehlike.tur === "kus" ? "Kaçınma: kuş sürüsü" : "Kaçınma: başka drone", formula: `uzaklık ${fmt(tehlike.d, 0)} m · ${Number.isFinite(tehlike.ttc) && tehlike.ttc > 0 ? `karşılaşmaya ${fmt(tehlike.ttc, 1)} s (< 7 s) → +14 m tırman` : "engel geçiyor, güvenli irtifada bekle"}`, text: "En yakın yaklaşma anı t* = −(r·v)/|v|² hesaplanır; çok yakınsa irtifa değiştirilir.", short: Number.isFinite(tehlike.ttc) && tehlike.ttc > 0 ? `t* = −(r·v)/|v|² = ${fmt(tehlike.ttc, 1)} s` : "engel geçiyor" };
    else if (s.faz === "inis" || s.faz === "acil") s.now = { title: s.faz === "acil" ? "Acil iniş" : "Yumuşak iniş", formula: `v_z = −k·h = −0,4·${fmt(s.p[2], 1)} = ${fmt(-clamp(0.4 * s.p[2], 0.4, 3), 2)} m/s`, text: "Yere yaklaştıkça iniş hızı azalır.", short: `v_z = −k·h = ${fmt(-clamp(0.4 * s.p[2], 0.4, 3), 1)} m/s` };
    else if (ruzgar > 0) {
      const gs = Math.hypot(s.v[0], s.v[1]);
      const air = Math.hypot(s.v[0] - w[0], s.v[1] - w[1]);
      s.now = { title: "Rüzgâr: vektör toplama", formula: `v_yer = v_hava + v_rüzgâr →  ${fmt(gs, 1)} m/s yer hızı, ${fmt(air, 1)} m/s hava hızı`, text: "Drone burnunu biraz rüzgâra çevirerek rotada kalır.", short: `v_yer = v_hava + v_rüzgâr` };
    } else s.now = { title: "Seyir: rota planı", formula: `irtifa = max(35 m, bina + 12 m) = ${fmt(hedefZ, 0)} m    T ≈ m·g = ${fmt(mg, 1)} N`, text: "Rota, altındaki en yüksek binanın 12 m üstünden geçer.", short: `irtifa = bina + 12 m = ${fmt(hedefZ, 0)} m` };
    s.focus = focus;
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    let s = st.current;
    if (!s.paused) {
      for (let i = 0; i < 3; i++) step(dt / 3);
      s = st.current;
    }
    const v = view.current;
    const night = gece;
    v.fogRGB = night ? hex("#22232E") : hex("#E9ECF0");
    v.fogStart = 120;
    v.fogEnd = 420;
    // kamera
    const f = s.head;
    let cp: V3, ct: V3;
    if (camMode === "takip") { cp = [s.p[0] - f[0] * 14, s.p[1] - f[1] * 14, s.p[2] + 5]; ct = [s.p[0] + f[0] * 12, s.p[1] + f[1] * 12, s.p[2] - 2.5]; }
    else if (camMode === "kus") { cp = [s.p[0] - f[0] * 50, s.p[1] - f[1] * 50, s.p[2] + 110]; ct = [s.p[0] + f[0] * 25, s.p[1] + f[1] * 25, s.p[2] * 0.3]; }
    else { cp = [s.p[0] + f[0] * 0.6, s.p[1] + f[1] * 0.6, s.p[2] - 0.2]; ct = [s.p[0] + f[0] * 30, s.p[1] + f[1] * 30, s.p[2] - 9]; }
    if (cp[2] < 1.2) cp[2] = 1.2;
    const k = Math.min(1, dt * (camMode === "fpv" ? 14 : 5));
    s.cam = s.cam ? (s.cam.map((c, i) => c + (cp[i] - c) * k) as V3) : cp;
    s.camT = s.camT ? (s.camT.map((c, i) => c + (ct[i] - c) * k) as V3) : ct;
    v.look(s.cam, s.camT);

    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (night) { g.addColorStop(0, "#0D0E14"); g.addColorStop(0.6, "#22232E"); g.addColorStop(1, "#22232E"); }
    else { g.addColorStop(0, "#C3D0DC"); g.addColorStop(0.6, "#E9ECF0"); g.addColorStop(1, "#E9ECF0"); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const c0 = s.cam;
    const GR = night ? hex("#1F2229") : hex("#CDD3CB");
    const ST = night ? hex("#2E3038") : hex("#9A9DA6");
    v.poly(ctx, [[c0[0] - 900, c0[1] - 900, 0], [c0[0] + 900, c0[1] - 900, 0], [c0[0] + 900, c0[1] + 900, 0], [c0[0] - 900, c0[1] + 900, 0]], GR);
    // sokaklar (ızgara)
    const R = 320;
    const i0 = Math.floor((c0[0] - R) / BLOK), i1 = Math.floor((c0[0] + R) / BLOK);
    const j0 = Math.floor((c0[1] - R) / BLOK), j1 = Math.floor((c0[1] + R) / BLOK);
    for (let i = i0; i <= i1 + 1; i++) {
      const x = i * BLOK;
      v.poly(ctx, [[x - SOKAK / 2, j0 * BLOK, 0.02], [x + SOKAK / 2, j0 * BLOK, 0.02], [x + SOKAK / 2, (j1 + 1) * BLOK, 0.02], [x - SOKAK / 2, (j1 + 1) * BLOK, 0.02]], ST);
    }
    for (let j = j0; j <= j1 + 1; j++) {
      const y = j * BLOK;
      v.poly(ctx, [[i0 * BLOK, y - SOKAK / 2, 0.03], [(i1 + 1) * BLOK, y - SOKAK / 2, 0.03], [(i1 + 1) * BLOK, y + SOKAK / 2, 0.03], [i0 * BLOK, y + SOKAK / 2, 0.03]], ST);
    }
    // iniş pistleri (H)
    for (const pad of [A, B]) {
      const [x, y] = pad;
      v.poly(ctx, [[x - 4, y - 4, 0.06], [x + 4, y - 4, 0.06], [x + 4, y + 4, 0.06], [x - 4, y + 4, 0.06]], hex("#B9FF66"));
      const I = hex("#191A23");
      v.poly(ctx, [[x - 2, y - 2.2, 0.07], [x - 1.3, y - 2.2, 0.07], [x - 1.3, y + 2.2, 0.07], [x - 2, y + 2.2, 0.07]], I);
      v.poly(ctx, [[x + 1.3, y - 2.2, 0.07], [x + 2, y - 2.2, 0.07], [x + 2, y + 2.2, 0.07], [x + 1.3, y + 2.2, 0.07]], I);
      v.poly(ctx, [[x - 1.3, y - 0.35, 0.07], [x + 1.3, y - 0.35, 0.07], [x + 1.3, y + 0.35, 0.07], [x - 1.3, y + 0.35, 0.07]], I);
    }
    // planlanan rota
    if (tog.rota) {
      const step2 = 6;
      for (let u = 0; u < ROTA_L; u += step2) {
        const a = rota(u), b = rota(Math.min(ROTA_L, u + step2));
        const gecti = u < s.u;
        v.line(ctx, a, b, gecti ? "rgba(255,255,255,0.25)" : "rgba(185,255,102,0.9)", gecti ? 2 : 3.5);
        if (Math.round(u) % 30 === 0) v.line(ctx, a, [a[0], a[1], 0], "rgba(185,255,102,0.16)", 1);
      }
      v.line(ctx, [A[0], A[1], 0], rota(0), "rgba(185,255,102,0.6)", 2);
      v.line(ctx, rota(ROTA_L), [B[0], B[1], 0], "rgba(185,255,102,0.6)", 2);
      for (let i = 1; i < s.trail.length; i++) v.line(ctx, s.trail[i - 1], s.trail[i], "rgba(255,255,255,0.35)", 1.5);
    }
    // binalar
    if (tog.bina) {
      const BR = night ? hex("#2B2D3A") : hex("#D5D8DE");
      const BT = night ? hex("#3A3C4C") : hex("#F3F3F3");
      const RB = 230;
      for (let i = Math.floor((s.p[0] - RB) / BLOK); i <= Math.floor((s.p[0] + RB) / BLOK); i++)
        for (let j = Math.floor((s.p[1] - RB) / BLOK); j <= Math.floor((s.p[1] + RB) / BLOK); j++) {
          const hgt = binaHucre(i, j);
          if (hgt <= 0) continue;
          v.addBox(i * BLOK + 20, j * BLOK + 20, 0, 22, 22, hgt, 0, BR, { top: BT, stroke: night ? "rgba(185,255,102,0.12)" : "rgba(25,26,35,0.1)" });
        }
    }
    // drone çizimi (yatabilen gövde)
    const drawDrone = (p: V3, up: V3, hd: V3, body: string, spin: number) => {
      let fw = sub(hd, mul(up, hd[0] * up[0] + hd[1] * up[1] + hd[2] * up[2]));
      fw = norm(len(fw) < 0.01 ? [1, 0, 0] : fw);
      const rt = norm(cross(fw, up));
      const a1 = norm(add(fw, rt)), a2 = norm(sub(fw, rt));
      v.addFrameBox(p, fw, rt, up, 0.62, 0.48, 0.22, hex(body), { top: hex(body) });
      v.addFrameBox(add(p, mul(up, 0.05)), a1, cross(up, a1), up, 1.6, 0.08, 0.08, hex("#DADBE0"));
      v.addFrameBox(add(p, mul(up, 0.05)), a2, cross(up, a2), up, 1.6, 0.08, 0.08, hex("#DADBE0"));
      for (const sgn of [1, -1])
        for (const ax of [a1, a2]) {
          const c = add(add(p, mul(ax, 0.8 * sgn)), mul(up, 0.16));
          const b2 = cross(up, ax);
          const pts: V3[] = [];
          for (let q = 0; q < 14; q++) {
            const an = (q / 14) * Math.PI * 2;
            pts.push(add(c, add(mul(ax, Math.cos(an) * 0.4), mul(b2, Math.sin(an) * 0.4))));
          }
          v.addPoly(pts, `rgba(255,255,255,${0.18 + 0.3 * spin})`);
        }
    };
    const spin = s.T > 0 ? Math.abs(Math.sin(performance.now() / 30)) : 0;
    for (const fl of s.flyers) {
      if (fl.tur === "kus") {
        const fl2 = Math.sin(fl.anim * 14) * 0.6;
        const d = norm(fl.v), side = norm(cross(d, [0, 0, 1]));
        const c = fl.p;
        v.addPoly([add(c, mul(d, 0.25)), add(add(c, mul(side, 1.1)), [0, 0, fl2]), add(c, mul(d, -0.25))], "#FFFFFF");
        v.addPoly([add(c, mul(d, 0.25)), add(add(c, mul(side, -1.1)), [0, 0, fl2]), add(c, mul(d, -0.25))], "#FFFFFF");
      } else drawDrone(fl.p, [0, 0, 1], norm(fl.v), "#8A8C99", 1);
    }
    drawDrone(s.p, s.up, s.head, "#B9FF66", spin);
    if (s.paket) v.addBox(s.p[0], s.p[1], s.p[2] - 1.15, 0.45, 0.45, 0.4, 0, hex("#A88B5C"), { top: hex("#C4A574") });
    if (!s.paket) v.addBox(B[0] + 1.5, B[1], 0, 0.45, 0.45, 0.4, 0, hex("#A88B5C"), { top: hex("#C4A574") });
    v.flush(ctx);
    if (s.paket) v.line(ctx, s.p, [s.p[0], s.p[1], s.p[2] - 0.75], "rgba(255,255,255,0.6)", 1);

    // rüzgâr çizgileri
    if (ruzgar > 0) {
      const wv = windVec(s.t);
      for (let q = 0; q < 46; q++) {
        const rx = (hash(q * 3.1) - 0.5) * 70, rz = (hash(q * 5.7) - 0.5) * 30;
        const ry = (((hash(q * 7.3) * 90 - s.t * ruzgar * 1.4) % 90) + 90) % 90 - 45;
        const p0: V3 = [s.p[0] + rx, s.p[1] + ry, Math.max(1, s.p[2] + rz)];
        v.line(ctx, p0, add(p0, mul(wv, 0.35)), "rgba(255,255,255,0.22)", 1.2);
      }
    }

    // algılama kutuları
    if (tog.kutu) {
      for (const fl of s.flyers) {
        const d = len(sub(fl.p, s.p));
        if (d > 90) continue;
        const kus = fl.tur === "kus";
        v.wireBox(ctx, fl.p[0], fl.p[1], fl.p[2] - (kus ? 0.6 : 0.5), kus ? 2.4 : 2, kus ? 2.4 : 2, kus ? 1.6 : 1, 0, "rgba(185,255,102,0.9)", 1.4);
        const sp = v.screen([fl.p[0], fl.p[1], fl.p[2] + 1.4]);
        if (sp && sp[2] < 95) {
          const txt = `${kus ? "Kuş" : "Drone"} %${fmt((kus ? 95 : 97) - d * 0.05, 0)} · ${fmt(d, 0)} m`;
          ctx.font = "700 12px 'DM Sans', system-ui";
          const tw = ctx.measureText(txt).width + 12;
          ctx.fillStyle = "#B9FF66";
          ctx.beginPath();
          ctx.roundRect(sp[0] - tw / 2, sp[1] - 20, tw, 18, 5);
          ctx.fill();
          ctx.fillStyle = "#191A23";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, sp[0], sp[1] - 11);
          ctx.textAlign = "left";
        }
      }
    }
    // itki ve ağırlık okları (drone'un üstünde)
    if (camMode !== "fpv" && s.T > 0) {
      const top = add(s.p, mul(s.up, Math.min(2, s.T / 16)));
      v.line(ctx, add(s.p, mul(s.up, 0.3)), top, "#B9FF66", 3);
      v.line(ctx, [s.p[0] + 0.15, s.p[1], s.p[2] - 0.3], [s.p[0] + 0.15, s.p[1], s.p[2] - 0.3 - Math.min(2, (s.m * G) / 16)], "#FF6B6B", 3);
    }
    // matematik balonları
    if (tog.mat && camMode !== "fpv") {
      mathTag(ctx, v, add(s.p, [0, 0, 0.4]), s.faz === "kalkis" ? "Kalkış: F = m·a" : "İtki ve ağırlık", `T = ${fmt(s.T, 1)} N ${s.T > s.m * G * 1.04 ? ">" : s.T < s.m * G * 0.96 ? "<" : "≈"} m·g = ${fmt(s.m * G, 1)} N`, -1);
      if (s.focus) mathTag(ctx, v, s.focus, s.now.title, s.now.short, 1);
      else if ((s.faz === "inis" || s.faz === "acil") && s.p[2] > 0.5) mathTag(ctx, v, [s.p[0], s.p[1], 0], s.now.title, s.now.short, 1);
      else if (tog.rota && s.faz !== "teslim") mathTag(ctx, v, rota(Math.min(ROTA_L, s.u + 45)), s.now.title, s.now.short, 1);
    }
    if (s.faz === "teslim") {
      ctx.fillStyle = "rgba(25,26,35,0.82)";
      ctx.beginPath();
      ctx.roundRect(w / 2 - 230, 90, 460, 56, 14);
      ctx.fill();
      ctx.fillStyle = "#B9FF66";
      ctx.font = "800 22px 'DM Sans', system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.paket ? "Güvenli iniş · görev yeniden başlıyor" : "Paket teslim edildi · yeni görev birazdan", w / 2, 118);
      ctx.textAlign = "left";
    }
    if (s.paused) {
      ctx.fillStyle = "rgba(25,26,35,0.7)";
      ctx.fillRect(w / 2 - 110, h / 2 - 26, 220, 52);
      ctx.fillStyle = "#fff";
      ctx.font = "800 20px 'DM Sans', system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("DURAKLATILDI", w / 2, h / 2);
      ctx.textAlign = "left";
    }
  };

  // harita (yukarıdan)
  const drawMap: DrawFn = (ctx, w, h) => {
    const s = st.current;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(25,26,35,0.9)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 10);
    ctx.fill();
    const k = (w - 20) / (B[0] - A[0] + 80);
    const mx = (x: number) => 10 + (x - A[0] + 40) * k;
    const my = (y: number) => h / 2 + 10 - (y - (A[1] + B[1]) / 2) * k;
    for (let i = -1; i <= 13; i++)
      for (let j = -2; j <= 5; j++) {
        const hg = binaHucre(i, j);
        if (hg <= 0) continue;
        ctx.fillStyle = `rgba(255,255,255,${0.06 + (hg / 78) * 0.3})`;
        ctx.fillRect(mx(i * BLOK + 9), my(j * BLOK + 31), 22 * k, 22 * k);
      }
    ctx.strokeStyle = "rgba(185,255,102,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx(A[0]), my(A[1]));
    ctx.lineTo(mx(B[0]), my(B[1]));
    ctx.stroke();
    for (const fl of s.flyers) {
      ctx.fillStyle = fl.tur === "kus" ? "#fff" : "#8A8C99";
      ctx.beginPath();
      ctx.arc(mx(fl.p[0]), my(fl.p[1]), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#B9FF66";
    ctx.fillRect(mx(B[0]) - 4, my(B[1]) - 4, 8, 8);
    ctx.beginPath();
    ctx.arc(mx(s.p[0]), my(s.p[1]), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8A8C99";
    ctx.font = "600 10px 'DM Sans', system-ui";
    ctx.fillText("A", mx(A[0]) - 3, my(A[1]) + 14);
    ctx.fillText("B", mx(B[0]) - 3, my(B[1]) + 16);
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input") return;
      if (ev.key === " ") { ev.preventDefault(); st.current.paused = !st.current.paused; }
      if (ev.key.toLowerCase() === "h") setPanels((p) => !p);
      if (ev.key.toLowerCase() === "f") tamEkranRef.current();
      const n = Number(ev.key);
      if (n >= 1 && n <= SENARYO.length) kur(SENARYO[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = st.current;
  const mg = s.m * G;
  const FAZ_AD: Record<Faz, string> = { hazir: "HAZIR", kalkis: "KALKIŞ", seyir: "SEYİR", kacinma: "KAÇINMA", inis: "İNİŞ", teslim: "TESLİM", acil: "ACİL İNİŞ" };
  const asamalar: Faz[] = ["kalkis", "seyir", "kacinma", "inis", "teslim"];
  const sira = { hazir: 0, kalkis: 0, seyir: 1, kacinma: 2, inis: 3, acil: 3, teslim: 4 }[s.faz];
  const guv = clamp(s.minClear > 15 ? 100 : (s.minClear / 15) * 100, 0, 100);
  const enerji = clamp(100 - ((s.startBat - s.bat) / 0.45) * 100, 0, 100);
  const ilerleme = clamp((s.u / ROTA_L) * 100, 0, 100);
  const Toggle = ({ k, ad }: { k: keyof typeof tog; ad: string }) => (
    <label className="sw">
      <span>{ad}</span>
      <input type="checkbox" checked={tog[k]} onChange={() => setTog({ ...tog, [k]: !tog[k] })} />
      <i />
    </label>
  );
  const bar = (v: number) => <span className="hbar"><i style={{ width: `${v}%`, background: v > 70 ? "#B9FF66" : v > 40 ? "#FFD166" : "#FF6B6B" }} /></span>;
  const kirmizi = s.faz === "kacinma" || s.faz === "acil";

  return (
    <div className="sim3d" ref={wrap}>
      <Stage width={W} height={H} draw={draw} />
      {panels && (
        <>
          <div className="hud hud-left">
            <div className="hud-brand"><span className="dotlive" /> OTONOM UÇUŞ <small>3B simülatör</small></div>
            <div className="hud-h">Senaryo <small>(1–6)</small></div>
            <div className="hud-grid">
              {SENARYO.map((x) => (
                <button key={x.id} className={"hb" + (s.scenario === x.id ? " on" : "")} onClick={() => kur(x.id)}>{x.ad}</button>
              ))}
            </div>
            <div className="hud-h">Kontroller</div>
            <label className="hs"><span>Seyir hızı <b>{hiz} m/s</b></span><input type="range" min={6} max={16} value={hiz} onChange={(ev) => setHiz(Number(ev.target.value))} /></label>
            <label className="hs"><span>Paket ağırlığı <b>{fmt(yuk, 1)} kg</b></span><input type="range" min={0} max={2.5} step={0.1} value={yuk} onChange={(ev) => setYuk(Number(ev.target.value))} /></label>
            <label className="hs"><span>Rüzgâr <b>{ruzgar} m/s</b></span><input type="range" min={0} max={12} value={ruzgar} onChange={(ev) => setRuzgar(Number(ev.target.value))} /></label>
            <Toggle k="bina" ad="Şehir binaları" />
            <Toggle k="kutu" ad="Algılama kutuları" />
            <Toggle k="rota" ad="Planlanan rota" />
            <Toggle k="mat" ad="Matematik burada" />
            <div className="hud-row">
              <button className="hb" onClick={() => { s.paused = !s.paused; force((x) => x + 1); }}>{s.paused ? "Devam" : "Duraklat"}</button>
              <button className="hb" onClick={() => kur(s.scenario)}>Yeniden</button>
            </div>
            <div className="hud-h">Kamera</div>
            <div className="hud-row">
              {([["takip", "Takip"], ["kus", "Kuşbakışı"], ["fpv", "Drone gözü"]] as const).map(([id, ad]) => (
                <button key={id} className={"hb" + (camMode === id ? " on" : "")} onClick={() => setCamMode(id)}>{ad}</button>
              ))}
            </div>
            <div className="hud-row">
              <button className={"hb" + (gece ? " on" : "")} onClick={() => setGece(true)}>Gece</button>
              <button className={"hb" + (!gece ? " on" : "")} onClick={() => setGece(false)}>Gündüz</button>
            </div>
          </div>

          <div className="hud hud-radar" style={{ width: 210 }}>
            <div className="hud-h" style={{ textAlign: "center", margin: "0 0 4px" }}>Rota haritası</div>
            <Stage width={190} height={110} draw={drawMap} />
          </div>

          <div className="hud hud-now" style={{ left: 458 }}>
            <div className="hud-h" style={{ margin: 0 }}>Şu an hesaplanan</div>
            <div className="now-title">{s.now.title}</div>
            <div className="now-formula">{s.now.formula}</div>
            <div className="now-text">{s.now.text}</div>
          </div>

          <div className="hud hud-right">
            <div className="hud-h" style={{ marginTop: 0 }}>Uçuş telemetrisi</div>
            {[
              ["Aşama", FAZ_AD[s.faz]],
              ["İrtifa", `${fmt(s.p[2], 1)} m`],
              ["Yer hızı", `${fmt(Math.hypot(s.v[0], s.v[1]), 1)} m/s`],
              ["Dikey hız", `${fmt(s.v[2], 1)} m/s`],
              ["İtki T", `${fmt(s.T, 1)} N`],
              ["Ağırlık m·g", `${fmt(mg, 1)} N`],
              ["Eğim", `${fmt((Math.acos(clamp(s.up[2], -1, 1)) * 180) / Math.PI, 1)}°`],
              ["Batarya", `%${fmt(s.bat * 100, 0)}`],
              ["Rüzgâr", ruzgar ? `${ruzgar} m/s kuzeyden` : "yok"],
              ["Hedefe", `${fmt(Math.hypot(B[0] - s.p[0], B[1] - s.p[1]), 0)} m`],
              ["Takip edilen nesne", String(s.flyers.filter((fl) => len(sub(fl.p, s.p)) < 90).length)],
            ].map(([a, b]) => (
              <div className="trow" key={a}>
                <span>{a}</span>
                <b className={a === "Aşama" ? (kirmizi ? "red" : "lime") : a === "Batarya" && s.bat < 0.15 ? "red" : ""}>{b}</b>
              </div>
            ))}
          </div>

          <div className="hud hud-score">
            <div className="hud-h" style={{ marginTop: 0 }}>Görev</div>
            <div className="score-big">%{fmt(ilerleme, 0)}<small> rota</small></div>
            <div className="srow"><span>Güvenlik</span>{bar(guv)}<b>{fmt(guv, 0)}</b></div>
            <div className="srow"><span>Enerji</span>{bar(enerji)}<b>{fmt(enerji, 0)}</b></div>
            <div className="srow"><span>Batarya</span>{bar(s.bat * 100)}<b>{fmt(s.bat * 100, 0)}</b></div>
            <div className="smuted" style={{ display: "flex", flexWrap: "wrap", rowGap: 2 }}>
              {asamalar.map((a, i) => (
                <span key={a} style={{ color: i < sira ? "#fff" : i === sira ? "#B9FF66" : "#5a5c6e", marginRight: 6 }}>{i + 1}·{FAZ_AD[a]}</span>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="hud-speed">
        <div className="spd">{fmt(s.p[2], 0)}</div>
        <div className="unit">METRE İRTİFA</div>
        <div className={"pill" + (kirmizi ? " red" : "")}>
          <span className="dotlive" /> OTONOM UÇUŞ · {FAZ_AD[s.faz]}
        </div>
      </div>
      <div className="hud-tools">
        <button className="hb" onClick={() => setPanels(!panels)}>{panels ? "Panelleri gizle" : "Panelleri göster"}</button>
        <button className="hb" onClick={tamEkran.degistir} title="F">{tamEkran.acik ? "Tam ekrandan çık" : "Tam ekran"}</button>
      </div>
    </div>
  );
}
