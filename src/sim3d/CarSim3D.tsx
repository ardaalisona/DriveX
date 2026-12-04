import { useEffect, useRef, useState } from "react";
import { useFullscreen } from "../hooks/useFullscreen";
import { drawCockpit, type KokpitNesne } from "./cockpit";
import { Stage, type DrawFn } from "../components/Stage";
import { useTick } from "../components/Controls";
import { View, hex, hash, mathTag, type RGB, type V3 } from "./engine";
import { clamp, fmt } from "../utils/math";
import { ARABA as SUV } from "./arabaModel";

/* =====================================================================
   3B OTONOM SÜRÜŞ SİMÜLATÖRÜ
   - Kavisli 3 şeritli yol, şehir, trafik
   - Takip: IDM (Akıllı Sürücü Modeli)      a = a·[1 − (v/v₀)⁴ − (s* ÷ s)²]
   - Şerit değiştirme kararı: MOBIL (kazanç > eşik ve arkadaki güvende)
   - Şerit değiştirme yolu: 5. derece polinom  q(τ) = 10τ³ − 15τ⁴ + 6τ⁵
   - Direksiyon: Pure Pursuit                δ = atan(2L·sinα / ℓ)
   ===================================================================== */

const W = 1280, H = 720;
const LW = 3.5; // şerit genişliği
const LANES = 3;
const laneD = (i: number) => (i - 1) * LW; // 0: sağ, 1: orta, 2: sol
const RANGE = 95;
const WHEELBASE = 2.8;

// Yolun orta çizgisi (yandan bakınca kıvrılan bir eğri)
const yc = (s: number) => 22 * Math.sin(s / 190) + 9 * Math.sin(s / 70 + 1);
const ycp = (s: number) => (22 / 190) * Math.cos(s / 190) + (9 / 70) * Math.cos(s / 70 + 1);
const psi = (s: number) => Math.atan(ycp(s));
/** Frenet (s, d) → dünya (x, y): yol boyunca s metre, yoldan yana d metre */
const world = (s: number, d: number, z = 0): V3 => {
  const p = psi(s);
  return [s - d * Math.sin(p), yc(s) + d * Math.cos(p), z];
};
/** 5. derece polinom: yumuşak şerit değiştirme (başta ve sonda ivme sıfır) */
const quintic = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * u * (10 - 15 * u + 6 * u * u);
};
/** "Turbo" renk skalası (0 → koyu mor/mavi, 0,5 → yeşil, 1 → kırmızı): LiDAR noktalarını yüksekliğe/uzaklığa göre boyar */
const turbo = (t: number): [number, number, number] => {
  const x = Math.max(0, Math.min(1, t));
  const r = 34.61 + x * (1172.33 - x * (10793.56 - x * (33300.12 - x * (38394.49 - x * 14825.05))));
  const g = 23.31 + x * (557.33 + x * (1225.33 - x * (3574.96 - x * (1073.77 + x * 707.56))));
  const b = 27.2 + x * (3211.1 - x * (15327.97 - x * (27814.0 - x * (22569.18 - x * 6838.66))));
  return [Math.max(0, Math.min(255, r)) | 0, Math.max(0, Math.min(255, g)) | 0, Math.max(0, Math.min(255, b)) | 0];
};

/** Şerit değişirken aracın yola göre gerçek açısı: yanal hız / ileri hız.
 *  d(t) = d0 + Δd·q(τ) → ḋ = Δd·q'(τ)/T, q'(τ) = 30τ² − 60τ³ + 30τ⁴ → açı = atan(ḋ / v) */
const lcYaw = (lc: { d0: number; d1: number; t0: number; T: number } | null, t: number, v: number) => {
  if (!lc) return 0;
  const tau = Math.min(1, Math.max(0, (t - lc.t0) / lc.T));
  const dq = 30 * tau * tau - 60 * tau ** 3 + 30 * tau ** 4;
  return Math.atan(((lc.d1 - lc.d0) * dq) / lc.T / Math.max(v, 4));
};

type LC = { d0: number; d1: number; t0: number; T: number; to: number };
type Car = {
  id: number; s: number; d: number; v: number; v0: number; a: number; lane: number;
  L: number; Wd: number; Ht: number; kind: "car" | "truck" | "stalled" | "cutin"; color: RGB; lc: LC | null; cutAt?: number;
};
type Ped = { id: number; s: number; d: number; state: "bekle" | "yuru" | "bitti"; anim: number; v: number };
type Bird = { s: number; d: number; z: number; state: "yerde" | "uctu"; anim: number };
type Light = { s: number; state: "kirmizi" | "yesil" | "sari"; t: number };
type Box = { s: number; d: number };

export type Scenario = "otoyol" | "yogun" | "yaya" | "isik" | "duran" | "araya" | "kus" | "kutu";
const SCENARIOS: { id: Scenario; ad: string }[] = [
  { id: "otoyol", ad: "Otoyol" },
  { id: "yogun", ad: "Yoğun trafik" },
  { id: "yaya", ad: "Yaya geçidi" },
  { id: "isik", ad: "Kırmızı ışık" },
  { id: "duran", ad: "Duran araç" },
  { id: "araya", ad: "Araya giren" },
  { id: "kus", ad: "Yolda kuş" },
  { id: "kutu", ad: "Yolda kutu" },
];

type Sim = {
  t: number; nextId: number; scenario: Scenario; paused: boolean;
  ego: Car & { steer: number; behave: string; lcCool: number; stopS: number | null; jerk: number };
  cars: Car[]; peds: Ped[]; birds: Bird[]; light: Light | null; boxes: Box[];
  cam: V3 | null; camT: V3 | null;
  score: { safety: number; comfort: number; eff: number; coll: number; dist: number; n: number; aAbs: number; vSum: number };
  tracked: number; pedCount: number; cand: number; planCost: number;
  now: { title: string; formula: string; text: string; short: string };
  focus: { s: number; d: number; z: number } | null;
};

type OBB = { x: number; y: number; z0: number; L: number; Wd: number; Ht: number; h: number; tur: "bina" | "arac" | "insan" | "kutu" | "kus" };
/** Yol kenarındaki binalar (her seferinde aynı şehir çıksın diye sözde-rastgele) */
function binalar(es: number): OBB[] {
  const out: OBB[] = [];
  const k0 = Math.floor((es - 40) / 26), k1 = Math.floor((es + 270) / 26);
  for (let kb = k0; kb <= k1; kb++)
    for (const side of [-1, 1]) {
      const r1 = hash(kb * 2 + (side > 0 ? 1 : 0));
      if (r1 < 0.12) continue;
      const r2 = hash(kb * 7 + side * 3), r3 = hash(kb * 13 + side * 5);
      const sb = kb * 26 + 13;
      const p = world(sb, side * (15 + r2 * 6));
      out.push({ x: p[0], y: p[1], z0: 0, L: 18 + r2 * 4, Wd: 11 + r3 * 4, Ht: 6 + Math.pow(r3, 1.6) * 46, h: psi(sb), tur: "bina" });
    }
  return out;
}

/** Işın – yönlü kutu kesişimi (LiDAR için). Çarpıyorsa uzaklığı döndürür. */
function rayOBB(o: V3, d: V3, b: OBB): number {
  const c = Math.cos(b.h), sn = Math.sin(b.h);
  const ox = o[0] - b.x, oy = o[1] - b.y;
  const lo = [ox * c + oy * sn, -ox * sn + oy * c, o[2] - b.z0];
  const ld = [d[0] * c + d[1] * sn, -d[0] * sn + d[1] * c, d[2]];
  const lim = [[-b.L / 2, b.L / 2], [-b.Wd / 2, b.Wd / 2], [0, b.Ht]];
  let t0 = -Infinity, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (lo[i] < lim[i][0] || lo[i] > lim[i][1]) return Infinity; continue; }
    let a = (lim[i][0] - lo[i]) / ld[i], bb = (lim[i][1] - lo[i]) / ld[i];
    if (a > bb) [a, bb] = [bb, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, bb);
    if (t0 > t1) return Infinity;
  }
  return t0 > 0.3 ? t0 : Infinity;
}

/** IDM: Akıllı Sürücü Modeli — öndeki araca göre ivme */
function idm(v: number, v0: number, gap: number, dv: number) {
  const a = 1.6, b = 2.5, T = 1.3, s0 = 3;
  const sStar = s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(a * b)));
  return { acc: a * (1 - Math.pow(v / Math.max(v0, 0.1), 4) - Math.pow(sStar / Math.max(gap, 0.1), 2)), sStar };
}

const RENK = { ego: hex("#E9FFD0"), egoTop: hex("#FFFFFF"), car: hex("#8A8C99"), truck: hex("#6B6D7A"), stalled: hex("#B4B6C2"), ped: hex("#FFFFFF") };

function newSim(): Sim {
  return {
    t: 0, nextId: 1, scenario: "otoyol", paused: false,
    ego: { id: 0, s: 0, d: 0, v: 18, v0: 22, a: 0, lane: 1, L: 4.6, Wd: 1.9, Ht: 1.4, kind: "car", color: RENK.ego, lc: null, steer: 0, behave: "SEYİR", lcCool: 0, stopS: null, jerk: 0 },
    cars: [], peds: [], birds: [], light: null, boxes: [], cam: null, camT: null,
    score: { safety: 100, comfort: 100, eff: 100, coll: 0, dist: 0, n: 0, aAbs: 0, vSum: 0 },
    tracked: 0, pedCount: 0, cand: 0, planCost: 0,
    now: { title: "", formula: "", text: "", short: "" }, focus: null,
  };
}

export function CarSim3D() {
  useTick(150);
  const [targetKmh, setTarget] = useState(80);
  const [density, setDensity] = useState(12);
  const [tog, setTog] = useState({ bina: true, kutu: true, menzil: true, yol: true, aday: false, mat: true });
  const [camMode, setCamMode] = useState<"takip" | "kus" | "surucu">("takip");
  const [gorunum, setGorunum] = useState<"normal" | "lidar" | "radar" | "kamera">("normal");
  const [gece, setGece] = useState(true);
  const [sis, setSis] = useState(false);
  const [panels, setPanels] = useState(true);
  const [, force] = useState(0);
  const st = useRef<Sim>(newSim());
  const wrap = useRef<HTMLDivElement>(null);
  const tamEkran = useFullscreen(wrap);
  const tamEkranRef = useRef(tamEkran.degistir);
  tamEkranRef.current = tamEkran.degistir;
  const view = useRef(new View(W, H, 60));
  const simit = useRef(0); // direksiyon simidinin yumuşatılmış açısı

  // ---------- senaryo kur ----------
  const kur = (sc: Scenario) => {
    const s = st.current;
    const e = s.ego;
    s.scenario = sc;
    s.cars = [];
    s.peds = [];
    s.birds = [];
    s.boxes = [];
    s.light = null;
    e.lc = null;
    e.lane = 1;
    e.d = laneD(1);
    const n = sc === "yogun" ? 22 : sc === "otoyol" ? density : 6;
    for (let i = 0; i < n; i++) spawnCar(s, e.s - 40 + Math.random() * 260, true);
    const ahead = e.s + 120;
    if (sc === "yaya") {
      s.cars = s.cars.filter((c) => Math.abs(c.s - ahead) > 40);
      for (let k = 0; k < 3; k++) s.peds.push({ id: s.nextId++, s: ahead + k * 1.2, d: 8.5 + k * 0.8, state: "bekle", anim: k, v: 1.2 + k * 0.15 });
    }
    if (sc === "isik") {
      s.cars = s.cars.filter((c) => Math.abs(c.s - ahead) > 25);
      s.light = { s: ahead, state: "kirmizi", t: 0 };
    }
    if (sc === "duran") {
      s.cars = s.cars.filter((c) => !(c.lane === 1 && Math.abs(c.s - ahead) < 40));
      s.cars.push({ id: s.nextId++, s: ahead, d: laneD(1), v: 0, v0: 0, a: 0, lane: 1, L: 4.6, Wd: 1.9, Ht: 1.4, kind: "stalled", color: RENK.stalled, lc: null });
    }
    if (sc === "araya") {
      const l = 2;
      s.cars = s.cars.filter((c) => Math.abs(c.s - e.s) > 30);
      s.cars.push({ id: s.nextId++, s: e.s + 22, d: laneD(l), v: e.v * 0.8, v0: e.v * 0.7, a: 0, lane: l, L: 4.6, Wd: 1.9, Ht: 1.4, kind: "cutin", color: RENK.car, lc: null, cutAt: s.t + 1.8 });
    }
    if (sc === "kus") {
      s.birds.push({ s: e.s + 90, d: laneD(1) + 0.4, z: 0, state: "yerde", anim: 0 }, { s: e.s + 92, d: laneD(1) - 0.6, z: 0, state: "yerde", anim: 1 });
    }
    if (sc === "kutu") {
      s.cars = s.cars.filter((c) => !(c.lane === 1 && Math.abs(c.s - ahead) < 40));
      s.boxes.push({ s: ahead, d: laneD(1) });
    }
    force((x) => x + 1);
  };

  function spawnCar(s: Sim, at: number, init = false) {
    for (let tries = 0; tries < 8; tries++) {
      const lane = Math.floor(Math.random() * LANES);
      const pos = init ? at : at + Math.random() * 40;
      const bos = s.cars.every((c) => c.lane !== lane || Math.abs(c.s - pos) > 16) && (lane !== s.ego.lane || Math.abs(pos - s.ego.s) > 25);
      if (!bos) continue;
      const truck = Math.random() < 0.15;
      const v0 = (targetKmh / 3.6) * (0.72 + Math.random() * 0.3) * (truck ? 0.85 : 1);
      s.cars.push({ id: s.nextId++, s: pos, d: laneD(lane), v: v0, v0, a: 0, lane, L: truck ? 9 : 4.6, Wd: truck ? 2.4 : 1.9, Ht: truck ? 3.2 : 1.4, kind: truck ? "truck" : "car", color: truck ? RENK.truck : RENK.car, lc: null });
      return;
    }
  }

  // bir şeritte, s konumunun önündeki en yakın engel
  function lider(s: Sim, me: { s: number; L: number; id: number }, dLane: number, withEgo: boolean) {
    let best: { gap: number; v: number; s: number; d: number } | null = null;
    const all: { s: number; d: number; v: number; L: number; id: number }[] = [...s.cars];
    if (withEgo) all.push(s.ego);
    for (const c of all) {
      if (c.id === me.id || Math.abs(c.d - dLane) > 2.1 || c.s <= me.s) continue;
      const gap = c.s - me.s - (c.L + me.L) / 2;
      if (!best || gap < best.gap) best = { gap, v: c.v, s: c.s, d: c.d };
    }
    for (const b of s.boxes) {
      if (Math.abs(b.d - dLane) > 2.1 || b.s <= me.s) continue;
      const gap = b.s - me.s - me.L / 2 - 0.5;
      if (!best || gap < best.gap) best = { gap, v: 0, s: b.s, d: b.d };
    }
    return best;
  }

  function takipci(s: Sim, me: Car, dLane: number) {
    let best: Car | null = null;
    for (const c of s.cars) {
      if (Math.abs(c.d - dLane) > 2.1 || c.s >= me.s) continue;
      if (!best || c.s > best.s) best = c;
    }
    return best;
  }

  // ---------- bir zaman adımı ----------
  const step = (dt: number) => {
    const s = st.current;
    const e = s.ego;
    s.t += dt;
    const v0 = targetKmh / 3.6;
    e.v0 = v0;

    // --- trafik ışığı döngüsü ---
    if (s.light) {
      const L = s.light;
      // araç ışıkta durduktan 3 saniye sonra yeşil yanar
      if (L.state === "kirmizi" && e.v < 0.5 && L.s - e.s < 30) L.t += dt;
      if (L.state === "kirmizi" && L.t > 3) { L.state = "yesil"; L.t = 0; }
    }

    // --- yayalar ---
    let pedN = 0;
    for (const p of s.peds) {
      p.anim += dt;
      if (p.state === "bekle" && p.s - e.s < 70) p.state = "yuru";
      if (p.state === "yuru") {
        p.d -= p.v * dt;
        if (p.d < -8.5) p.state = "bitti";
      }
      if (p.state !== "bitti" && Math.abs(p.s - e.s) < RANGE) pedN++;
    }
    // --- kuşlar ---
    for (const b of s.birds) {
      b.anim += dt;
      if (b.state === "yerde" && b.s - e.s < 18) b.state = "uctu";
      if (b.state === "uctu") { b.z += dt * 3; b.d += dt * 5; b.s += dt * 4; }
    }
    s.birds = s.birds.filter((b) => b.z < 25);

    // --- araya giren araç ---
    for (const c of s.cars) {
      if (c.kind === "cutin" && c.cutAt !== undefined && s.t > c.cutAt && !c.lc) {
        c.lc = { d0: c.d, d1: laneD(1), t0: s.t, T: 2.2, to: 1 };
        c.cutAt = undefined;
      }
    }

    // --- trafik (her araç IDM ile önündekini takip eder) ---
    for (const c of s.cars) {
      if (c.kind === "stalled") { c.v = 0; c.a = 0; continue; }
      if (c.lc) {
        const q = quintic((s.t - c.lc.t0) / c.lc.T);
        c.d = c.lc.d0 + (c.lc.d1 - c.lc.d0) * q;
        if (q >= 1) { c.lane = c.lc.to; c.lc = null; }
      }
      const ld = lider(s, c, c.d, true);
      const r = ld ? idm(c.v, c.v0, ld.gap, c.v - ld.v) : idm(c.v, c.v0, 1e4, 0);
      c.a = clamp(r.acc, -8, 2);
      c.v = Math.max(0, c.v + c.a * dt);
      c.s += c.v * dt;
    }
    // uzaklaşanları sil, yenilerini ekle
    const keep = s.scenario === "duran" || s.scenario === "araya";
    s.cars = s.cars.filter((c) => c.s > e.s - 90 && c.s < e.s + 320 || (keep && (c.kind === "stalled" || c.kind === "cutin") && c.s > e.s - 90));
    const hedefSay = s.scenario === "yogun" ? 22 : s.scenario === "otoyol" ? density : 6;
    if (s.cars.length < hedefSay && Math.random() < dt * 3) spawnCar(s, e.s + 200 + Math.random() * 60);

    // ================= BİZİM ARACIN KARARI =================
    let behave = "SEYİR";
    let aCmd = 99;
    let now = { title: "Hız tutma (önü boş)", formula: "", text: "Hedef hıza yaklaştıkça gaz azalır.", short: "" };
    let stopS: number | null = null;
    let focus: Sim["focus"] = null;

    // 1) öndeki araca göre IDM
    const ld = lider(s, e, e.d, false);
    {
      const r = ld ? idm(e.v, v0, ld.gap, e.v - ld.v) : idm(e.v, v0, 1e4, 0);
      aCmd = r.acc;
      if (ld && ld.gap < 80 && r.acc < 0.3) {
        behave = "TAKİP";
        now = {
          title: "Takip (IDM)",
          formula: `s* = 3 + ${fmt(e.v, 1)}·1,3 + … = ${fmt(r.sStar, 1)} m   gerçek s = ${fmt(ld.gap, 1)} m   → a = ${fmt(r.acc, 2)} m/s²`,
          text: "İstenen mesafe s*, gerçek mesafeden büyükse fren, küçükse gaz.",
          short: `s* = ${fmt(r.sStar, 0)} m, s = ${fmt(ld.gap, 0)} m → a = ${fmt(r.acc, 1)}`,
        };
        focus = { s: ld.s, d: ld.d, z: 1.6 };
      } else {
        now = { title: "Hız tutma (IDM, önü boş)", formula: `a = 1,6·[1 − (${fmt(e.v * 3.6, 0)}/${fmt(targetKmh, 0)})⁴] = ${fmt(r.acc, 2)} m/s²`, text: "Hedef hıza yaklaştıkça gaz azalır.", short: `a = 1,6·[1 − (v/v₀)⁴] = ${fmt(r.acc, 2)}` };
      }
    }
    // 2) yaya: yoldaysa veya yola girecekse, önünde dur
    for (const p of s.peds) {
      if (p.state === "bitti" || p.s < e.s) continue;
      const yolda = Math.abs(p.d) < 6.2;
      const yaklasiyor = p.state === "yuru" && p.d > -6.2;
      if ((yolda || yaklasiyor) && p.state === "yuru") {
        const gap = p.s - 3 - e.s - e.L / 2;
        const r = idm(e.v, v0, Math.max(gap, 0.1), e.v);
        if (r.acc < aCmd) {
          aCmd = r.acc;
          behave = e.v < 0.4 ? "BEKLE" : "DUR";
          stopS = p.s - 3;
          const req = (e.v * e.v) / (2 * Math.max(gap, 0.5));
          now = { title: "Yaya: durma hesabı", formula: `a = v²/2d = ${fmt(e.v, 1)}² / (2·${fmt(Math.max(gap, 0), 1)}) = ${fmt(req, 2)} m/s²`, text: "Yaya yoldan çıkana kadar bekler.", short: `a = v²/2d = ${fmt(req, 1)} m/s²` };
          focus = { s: p.s, d: p.d, z: 1.8 };
        }
      }
    }
    // 3) kırmızı ışık
    if (s.light && s.light.state !== "yesil" && s.light.s > e.s) {
      const gap = s.light.s - 2 - e.s - e.L / 2;
      const r = idm(e.v, v0, Math.max(gap, 0.1), e.v);
      if (r.acc < aCmd && gap > -1) {
        aCmd = r.acc;
        behave = e.v < 0.4 ? "BEKLE" : "DUR";
        stopS = s.light.s - 2;
        const req = (e.v * e.v) / (2 * Math.max(gap, 0.5));
        now = { title: "Kırmızı ışık: durma hesabı", formula: `a = v²/2d = ${fmt(e.v, 1)}² / (2·${fmt(Math.max(gap, 0), 1)}) = ${fmt(req, 2)} m/s²`, text: "Durma çizgisinde tam durmak için gereken fren.", short: `a = v²/2d = ${fmt(req, 1)} m/s²` };
        focus = { s: s.light.s, d: -6.8, z: 6 };
      }
    }
    // 4) yoldaki kuş: tam durma, yavaşla (kuş kaçar)
    for (const b of s.birds) {
      if (b.state === "yerde" && b.s > e.s && b.s - e.s < 60 && Math.abs(b.d - e.d) < 2.5) {
        const r = idm(e.v, Math.min(v0, 6), 1e4, 0);
        if (r.acc < aCmd) {
          aCmd = r.acc;
          behave = "YAVAŞLA";
          now = { title: "Kuş: olasılık %95", formula: `hedef hız → 20 km/sa   (şu an ${fmt(e.v * 3.6, 0)} km/sa)`, text: "Kuşlar araç yaklaşınca uçar; tam durmaya gerek yok.", short: "yavaşla → 20 km/sa" };
          focus = { s: b.s, d: b.d, z: 0.6 };
        }
      }
    }

    // 5) MOBIL: şerit değiştirmek kazançlı ve güvenli mi?
    e.lcCool -= dt;
    let candN = 0, bestCost = 0;
    if (!e.lc && e.lcCool <= 0 && !stopS) {
      const mevcut = aCmd;
      let best: { lane: number; gain: number } | null = null;
      for (const nl of [e.lane - 1, e.lane + 1]) {
        if (nl < 0 || nl >= LANES) continue;
        candN++;
        const dn = laneD(nl);
        const on = lider(s, e, dn, false);
        const arka = takipci(s, e, dn);
        const onGap = on ? on.gap : 1e4;
        const arkaGap = arka ? e.s - arka.s - (arka.L + e.L) / 2 : 1e4;
        if (onGap < 10 || arkaGap < 7) continue;
        const aYeni = (on ? idm(e.v, v0, on.gap, e.v - on.v) : idm(e.v, v0, 1e4, 0)).acc;
        const aArka = arka ? idm(arka.v, arka.v0, arkaGap, arka.v - e.v).acc : 0;
        if (aArka < -3) continue; // arkadakini sert frene zorlamak yok
        const gain = aYeni - mevcut + (nl < e.lane ? 0.05 : 0);
        bestCost = Math.max(bestCost, gain);
        if (gain > 0.45 && (!best || gain > best.gain)) best = { lane: nl, gain };
      }
      if (best) {
        e.lc = { d0: e.d, d1: laneD(best.lane), t0: s.t, T: clamp(3.4 - e.v * 0.04, 2.4, 3.4), to: best.lane };
        e.lcCool = 4;
      }
    }
    if (e.lc) {
      const tau = (s.t - e.lc.t0) / e.lc.T;
      const q = quintic(tau);
      e.d = e.lc.d0 + (e.lc.d1 - e.lc.d0) * q;
      behave = "ŞERİT DEĞİŞTİR";
      now = {
        title: "Şerit değiştirme (5. derece polinom)",
        formula: `d(τ) = d₀ + Δd·(10τ³ − 15τ⁴ + 6τ⁵),  τ = ${fmt(clamp(tau, 0, 1), 2)}  →  d = ${fmt(e.d, 2)} m`,
        text: "Yolcu sarsılmasın diye başta ve sonda yan ivme sıfır.",
        short: "q(τ) = 10τ³ − 15τ⁴ + 6τ⁵",
      };
      if (tau >= 1) { e.lane = e.lc.to; e.d = e.lc.d1; e.lc = null; }
    }

    // --- hareket ---
    aCmd = clamp(aCmd, -8, 2.2);
    const aPrev = e.a;
    e.a += clamp(aCmd - e.a, -40 * dt, 12 * dt);
    e.jerk = (e.a - aPrev) / Math.max(dt, 1e-3);
    e.v = Math.max(0, e.v + e.a * dt);
    e.s += e.v * dt;
    e.behave = behave;
    e.stopS = stopS;

    // --- Pure Pursuit direksiyon: ileride yolun üstünde bir noktayı hedefle ---
    const Ld = Math.max(8, e.v * 1.1);
    const tAhead = Ld / Math.max(e.v, 3);
    const dHedef = e.lc ? e.lc.d0 + (e.lc.d1 - e.lc.d0) * quintic((s.t + tAhead - e.lc.t0) / e.lc.T) : e.d;
    const P = world(e.s, e.d), T = world(e.s + Ld, dHedef);
    const head = psi(e.s);
    const alpha = Math.atan2(T[1] - P[1], T[0] - P[0]) - head;
    e.steer = Math.atan((2 * WHEELBASE * Math.sin(alpha)) / Ld);

    // --- puan ---
    const sc = s.score;
    sc.n++;
    sc.aAbs += Math.abs(e.a);
    sc.vSum += e.v;
    sc.dist += e.v * dt;
    if (ld && ld.gap < 1 && e.v > ld.v) { sc.coll++; sc.safety = Math.max(0, sc.safety - 25); }
    if (ld && e.v > ld.v + 0.5 && ld.gap / (e.v - ld.v) < 1.5) sc.safety = Math.max(0, sc.safety - dt * 8);
    sc.safety = Math.min(100, sc.safety + dt * 0.5);
    sc.comfort = clamp(100 - (sc.aAbs / sc.n) * 30 - Math.min(40, Math.abs(e.jerk)) * 0.4, 0, 100);
    sc.eff = clamp(((sc.vSum / sc.n) / v0) * 100, 0, 100);

    // --- algılama sayıları ---
    const ePos = world(e.s, e.d);
    const yakin = (p: V3) => Math.hypot(p[0] - ePos[0], p[1] - ePos[1]) < RANGE;
    s.tracked = s.cars.filter((c) => yakin(world(c.s, c.d))).length + s.peds.filter((p) => p.state !== "bitti" && yakin(world(p.s, p.d))).length + s.birds.length + s.boxes.length;
    s.pedCount = pedN;
    s.cand = 5 + candN * 6;
    s.planCost = Math.max(0.5, 3 - bestCost);
    s.now = now;
    s.focus = focus;
  };

  // ---------- çizim ----------
  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    if (!s.paused) for (let i = 0; i < 3; i++) step(dt / 3);
    const e = s.ego;
    const v = view.current;
    const night = gece;
    const SKY = night ? hex("#22232E") : hex("#E9ECF0");
    v.fogRGB = SKY;
    v.fogStart = sis ? 15 : 80;
    v.fogEnd = sis ? 110 : 280;

    // kamera
    const P = world(e.s, e.d);
    const hd = psi(e.s) + lcYaw(e.lc, s.t, e.v);
    const fx = Math.cos(hd), fy = Math.sin(hd);
    let cp: V3, ct: V3;
    const cm = gorunum === "kamera" ? "surucu" : camMode;
    if (cm === "takip") { cp = [P[0] - fx * 15, P[1] - fy * 15, 6.4]; ct = [P[0] + fx * 26, P[1] + fy * 26, -3.5]; }
    else if (cm === "kus") { cp = [P[0] - fx * 18, P[1] - fy * 18, 70]; ct = [P[0] + fx * 22, P[1] + fy * 22, 0]; }
    else { cp = [P[0] + fx * 0.2, P[1] + fy * 0.2, 1.25]; ct = [P[0] + fx * 30, P[1] + fy * 30, 1.1]; }
    const k = Math.min(1, dt * (cm === "surucu" ? 22 : 6)); // sürücü kamerası araca sabit
    s.cam = s.cam ? (s.cam.map((c, i) => c + (cp[i] - c) * k) as V3) : cp;
    s.camT = s.camT ? (s.camT.map((c, i) => c + (ct[i] - c) * k) as V3) : ct;
    v.look(s.cam, s.camT);

    // gökyüzü + zemin
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (gorunum === "lidar") { g.addColorStop(0, "#020308"); g.addColorStop(0.55, "#05070F"); }
    else if (night) { g.addColorStop(0, "#0D0E14"); g.addColorStop(0.55, "#22232E"); }
    else { g.addColorStop(0, "#C9D3DD"); g.addColorStop(0.55, "#E9ECF0"); }
    g.addColorStop(1, gorunum === "lidar" ? "#05070F" : night ? "#22232E" : "#E9ECF0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const GR = gorunum === "lidar" ? hex("#04050A") : night ? hex("#1B2A1E") : hex("#C9D6BF");
    const R = 700;
    v.poly(ctx, [[P[0] - R, P[1] - R, 0], [P[0] + R, P[1] - R, 0], [P[0] + R, P[1] + R, 0], [P[0] - R, P[1] + R, 0]], GR);

    // yol, kaldırım, çizgiler (uzaktan yakına)
    const ROAD = night ? hex("#2E3038") : hex("#9A9DA6");
    const WALK = night ? hex("#3A3C4C") : hex("#C3C6CE");
    const LINE = night ? hex("#F3F3F3") : hex("#FFFFFF");
    const s0 = e.s - 40, s1 = e.s + 270, ds = 4;
    if (gorunum !== "lidar") for (let q = Math.floor(s1 / ds) * ds; q >= s0; q -= ds) {
      const a = q, b = q + ds;
      v.poly(ctx, [world(a, -10, 0.02), world(b, -10, 0.02), world(b, -6.2, 0.02), world(a, -6.2, 0.02)], WALK);
      v.poly(ctx, [world(a, 6.2, 0.02), world(b, 6.2, 0.02), world(b, 10, 0.02), world(a, 10, 0.02)], WALK);
      v.poly(ctx, [world(a, -6.2, 0.03), world(b, -6.2, 0.03), world(b, 6.2, 0.03), world(a, 6.2, 0.03)], ROAD);
      for (const dl of [-5.25, 5.25]) v.poly(ctx, [world(a, dl - 0.1, 0.05), world(b, dl - 0.1, 0.05), world(b, dl + 0.1, 0.05), world(a, dl + 0.1, 0.05)], LINE, 0.9);
      if (Math.floor(q / ds) % 3 === 0)
        for (const dl of [-1.75, 1.75]) v.poly(ctx, [world(a, dl - 0.08, 0.05), world(a + 3, dl - 0.08, 0.05), world(a + 3, dl + 0.08, 0.05), world(a, dl + 0.08, 0.05)], LINE, 0.75);
    }
    // yaya geçidi
    if (s.peds.length) {
      const cs = s.peds[0].s;
      for (let dd = -5; dd < 5.2; dd += 1.1) v.poly(ctx, [world(cs - 2, dd, 0.06), world(cs + 2, dd, 0.06), world(cs + 2, dd + 0.6, 0.06), world(cs - 2, dd + 0.6, 0.06)], LINE, 0.8);
    }
    // durma çizgisi (ışık)
    if (s.light) v.poly(ctx, [world(s.light.s - 2.3, -5.2, 0.06), world(s.light.s - 1.8, -5.2, 0.06), world(s.light.s - 1.8, 5.2, 0.06), world(s.light.s - 2.3, 5.2, 0.06)], LINE);

    // sensör menzili halkaları
    if (tog.menzil) {
      for (const [r, a] of [[RANGE, 0.35], [50, 0.18]] as const) {
        let prev: V3 | null = null;
        for (let i = 0; i <= 72; i++) {
          const an = (i / 72) * Math.PI * 2;
          const p: V3 = [P[0] + Math.cos(an) * r, P[1] + Math.sin(an) * r, 0.1];
          if (prev) v.line(ctx, prev, p, `rgba(185,255,102,${a})`, 1.5);
          prev = p;
        }
      }
    }

    // aday yollar (planlayıcının denediği yollar)
    if (tog.aday && !e.stopS) {
      for (const dEnd of [-3.5, -1.75, 0, 1.75, 3.5]) {
        const d1 = clamp(e.d + dEnd, -3.5, 3.5);
        let prev: V3 | null = null;
        for (let i = 0; i <= 20; i++) {
          const sq = e.s + i * 2.5;
          const p = world(sq, e.d + (d1 - e.d) * quintic(i / 20), 0.12);
          if (prev) v.line(ctx, prev, p, "rgba(255,255,255,0.28)", 1.2);
          prev = p;
        }
      }
    }

    // planlanan yol şeridi (parlayan şerit)
    if (tog.yol) {
      const bitis = e.stopS !== null ? Math.max(e.s + 2, e.stopS) : e.s + 55;
      const n = 28;
      for (let i = n - 1; i >= 0; i--) {
        const sa = e.s + 2 + ((bitis - e.s - 2) * i) / n, sb = e.s + 2 + ((bitis - e.s - 2) * (i + 1)) / n;
        const dAt = (sq: number) => {
          if (!e.lc) return e.d;
          const tt = (sq - e.s) / Math.max(e.v, 3);
          return e.lc.d0 + (e.lc.d1 - e.lc.d0) * quintic((s.t + tt - e.lc.t0) / e.lc.T);
        };
        const da = dAt(sa), db = dAt(sb);
        const al = 0.55 * (1 - i / n) + 0.06;
        if (gorunum === "lidar") v.poly(ctx, [world(sa, da - 0.15, 0.08), world(sb, db - 0.15, 0.08), world(sb, db + 0.15, 0.08), world(sa, da + 0.15, 0.08)], hex("#FFFFFF"), al * 0.8);
        else v.poly(ctx, [world(sa, da - 1, 0.08), world(sb, db - 1, 0.08), world(sb, db + 1, 0.08), world(sa, da + 1, 0.08)], hex("#B9FF66"), al);
      }
      if (e.stopS !== null) {
        const ds2 = e.stopS;
        v.poly(ctx, [world(ds2 - 0.4, e.d - 1.6, 0.1), world(ds2, e.d - 1.6, 0.1), world(ds2, e.d + 1.6, 0.1), world(ds2 - 0.4, e.d + 1.6, 0.1)], hex("#FF6B6B"));
      }
    }

    // --- 3B nesneler ---
    const lidar = gorunum === "lidar";
    const BINA = binalar(e.s);
    if (tog.bina && !lidar) {
      const BR = night ? hex("#2B2D3A") : hex("#D5D8DE");
      const BT = night ? hex("#3A3C4C") : hex("#F3F3F3");
      for (const b of BINA) v.addBox(b.x, b.y, 0, b.L, b.Wd, b.Ht, b.h, BR, { top: BT, stroke: night ? "rgba(185,255,102,0.10)" : "rgba(25,26,35,0.08)" });
      // sokak lambaları
      for (let kb = Math.floor((e.s - 30) / 35); kb <= Math.floor((e.s + 200) / 35); kb++) {
        const sb = kb * 35;
        const p = world(sb, -7.2);
        v.addBox(p[0], p[1], 0, 0.25, 0.25, 7, 0, hex("#5A5C6E"));
        if (night) v.addBox(p[0], p[1], 6.9, 0.7, 0.7, 0.25, 0, hex("#F3F3F3"), { glow: "#ffffff" });
      }
    }
    // trafik ışığı
    if (s.light) {
      const L = s.light;
      const pole = world(L.s, -6.8);
      v.addBox(pole[0], pole[1], 0, 0.3, 0.3, 6.2, 0, hex("#5A5C6E"));
      const arm = world(L.s, -2.5, 6);
      v.addBox(arm[0], arm[1], 6, 0.25, 8.6, 0.25, psi(L.s), hex("#5A5C6E"));
      const hz = world(L.s, -1.5);
      v.addBox(hz[0], hz[1], 4.6, 0.6, 0.6, 1.5, psi(L.s), hex("#191A23"));
    }
    // kutular
    if (!lidar) for (const b of s.boxes) {
      const p = world(b.s, b.d);
      v.addBox(p[0], p[1], 0, 0.9, 0.9, 0.7, psi(b.s) + 0.4, hex("#A88B5C"), { top: hex("#C4A574") });
    }
    // araçlar
    const carBox = (c: Car, isEgo: boolean) => {
      const p = world(c.s, c.d);
      const hh = psi(c.s) + lcYaw(c.lc, s.t, c.v);
      const body = c.color;
      const top = isEgo ? RENK.egoTop : c.kind === "truck" ? hex("#8A8C99") : hex("#B4B6C2");
      if (isEgo && SUV) {
        // gerçek 3B model (Spline "Car", CC BY 4.0)
        v.addMesh(SUV, p[0], p[1], 0, hh, { parlak: night ? 2.6 : 1.4 });
      } else if (c.kind === "truck") {
        v.addBox(p[0], p[1], 0.3, c.L, c.Wd, c.Ht, hh, body, { top });
      } else {
        v.addBox(p[0], p[1], 0.25, c.L, c.Wd, 0.75, hh, body, { top: body });
        const cam = isEgo ? hex("#5E6B57") : hex("#4A4C5E"); // cam (pencere) rengi
        v.addBox(p[0] - Math.cos(hh) * 0.3, p[1] - Math.sin(hh) * 0.3, 1.0, c.L * 0.52, c.Wd * 0.86, 0.55, hh, cam, { top });
      }
      const frenliyor = c.a < -1.2 || (isEgo && e.a < -0.8) || (c.kind === "stalled" && Math.sin(s.t * 6) > 0);
      if (frenliyor) {
        const bx = -c.L / 2 - 0.02;
        for (const side of [-1, 1]) {
          const ox = bx, oy = side * (c.Wd / 2 - 0.35);
          const cx = p[0] + ox * Math.cos(hh) - oy * Math.sin(hh), cy = p[1] + ox * Math.sin(hh) + oy * Math.cos(hh);
          const col = c.kind === "stalled" ? "#FFFFFF" : "#FF6B6B";
          v.addPoly(
            [[cx, cy - 0.25 * Math.cos(hh), 0.6], [cx, cy + 0.25 * Math.cos(hh), 0.6], [cx, cy + 0.25 * Math.cos(hh), 0.85], [cx, cy - 0.25 * Math.cos(hh), 0.85]],
            col,
            { glow: col, bias: -0.3 },
          );
        }
      }
    };
    if (!lidar) for (const c of s.cars) carBox(c, false);
    if (cm !== "surucu") carBox(e, true); // sürücü kamerasında kendi aracımızı çizme (kamera içinde kalır)
    // yayalar
    if (!lidar) for (const p of s.peds) {
      const q = world(p.s, p.d);
      const sw = p.state === "yuru" ? Math.sin(p.anim * 7) * 0.25 : 0;
      v.addBox(q[0] + sw, q[1] - 0.12, 0, 0.18, 0.18, 0.85, 0, RENK.ped);
      v.addBox(q[0] - sw, q[1] + 0.12, 0, 0.18, 0.18, 0.85, 0, RENK.ped);
      v.addBox(q[0], q[1], 0.85, 0.3, 0.5, 0.65, 0, RENK.ped);
      v.addBox(q[0], q[1], 1.55, 0.24, 0.24, 0.24, 0, RENK.ped);
    }
    // kuşlar
    if (!lidar) for (const b of s.birds) {
      const q = world(b.s, b.d, b.z + 0.15);
      const fl = b.state === "uctu" ? Math.sin(b.anim * 18) * 0.35 : 0.05;
      v.addBox(q[0], q[1], q[2], 0.35, 0.18, 0.18, 0, RENK.ped);
      if (b.state === "uctu") {
        v.addPoly([[q[0], q[1], q[2] + 0.1], [q[0] - 0.15, q[1] - 0.6, q[2] + 0.1 + fl], [q[0] + 0.15, q[1] - 0.6, q[2] + 0.1 + fl]], "#FFFFFF");
        v.addPoly([[q[0], q[1], q[2] + 0.1], [q[0] - 0.15, q[1] + 0.6, q[2] + 0.1 + fl], [q[0] + 0.15, q[1] + 0.6, q[2] + 0.1 + fl]], "#FFFFFF");
      }
    }
    v.flush(ctx);

    // ================= LiDAR GÖRÜNÜMÜ: nokta bulutu =================
    if (lidar) {
      const O: V3 = [P[0], P[1], 1.9];
      const hedefler: OBB[] = [...(tog.bina ? BINA : [])];
      for (const c of s.cars) { const p = world(c.s, c.d); hedefler.push({ x: p[0], y: p[1], z0: 0.25, L: c.L, Wd: c.Wd, Ht: c.Ht, h: psi(c.s), tur: "arac" }); }
      for (const p of s.peds) if (p.state !== "bitti") { const q = world(p.s, p.d); hedefler.push({ x: q[0], y: q[1], z0: 0, L: 0.5, Wd: 0.6, Ht: 1.8, h: 0, tur: "insan" }); }
      for (const b of s.boxes) { const q = world(b.s, b.d); hedefler.push({ x: q[0], y: q[1], z0: 0, L: 0.9, Wd: 0.9, Ht: 0.7, h: 0, tur: "kutu" }); }
      for (const b of s.birds) { const q = world(b.s, b.d, b.z); hedefler.push({ x: q[0], y: q[1], z0: q[2], L: 0.4, Wd: 0.6, Ht: 0.3, h: 0, tur: "kus" }); }
      const yakin = hedefler.filter((b) => Math.hypot(b.x - O[0], b.y - O[1]) < RANGE + 30);
      const sweep = (s.t * 2.2) % (Math.PI * 2);
      const KATLAR = [-15, -12, -9.5, -7.5, -6, -4.8, -3.8, -3, -2.2, -1.5, -0.8, -0.2, 0.6, 1.6, 3, 5, 8];
      const AZ = 400;
      // Hız için: her nesnenin LiDAR'dan hangi açı aralığında göründüğünü önceden bul,
      // her ışın sadece kendi yönündeki nesnelerle test edilsin
      const kova: OBB[][] = Array.from({ length: AZ }, () => []);
      for (const b of yakin) {
        const dx = b.x - O[0], dy = b.y - O[1], dist = Math.hypot(dx, dy);
        const rad = Math.hypot(b.L, b.Wd) / 2 + 0.5;
        if (dist <= rad) { for (const k of kova) k.push(b); continue; }
        const merkez = Math.atan2(dy, dx), yari = Math.asin(Math.min(1, rad / dist));
        const i0 = Math.floor(((merkez - yari) / (Math.PI * 2)) * AZ), i1 = Math.ceil(((merkez + yari) / (Math.PI * 2)) * AZ);
        for (let i = i0; i <= i1; i++) kova[((i % AZ) + AZ) % AZ].push(b);
      }
      const noktalar = new Map<number, number[]>();
      ctx.globalCompositeOperation = "lighter"; // üst üste binen noktalar parlasın
      for (let ai = 0; ai < AZ; ai++) {
        const adaylar = kova[ai];
        const az = (ai / AZ) * Math.PI * 2;
        let fark = sweep - az;
        while (fark < 0) fark += Math.PI * 2;
        const taze = 1 - fark / (Math.PI * 2); // tarayıcı az önce geçtiyse 1
        const ca = Math.cos(az), sa = Math.sin(az);
        for (const el of KATLAR) {
          const er = (el * Math.PI) / 180;
          const ce = Math.cos(er);
          const d: V3 = [ce * ca, ce * sa, Math.sin(er)];
          let t = d[2] < 0 ? -O[2] / d[2] : Infinity; // yere çarpma
          let tur: OBB["tur"] | "yer" = "yer";
          for (const b of adaylar) { const tb = rayOBB(O, d, b); if (tb < t) { t = tb; tur = b.tur; } }
          if (!Number.isFinite(t) || t > RANGE) continue;
          // küresel → kartezyen:  x = d·cosφ·cosθ,  y = d·cosφ·sinθ,  z = d·sinφ
          const hit: V3 = [O[0] + d[0] * t, O[1] + d[1] * t, O[2] + d[2] * t];
          const sp = v.screen(hit);
          if (!sp || sp[0] < -4 || sp[0] > w + 4 || sp[1] < -4 || sp[1] > h + 4) continue;
          // renk: yer noktaları uzaklığa göre (mor → mavi), nesneler yüksekliğe göre (camgöbeği → yeşil → sarı → kırmızı)
          // renkler 32 kademeye, saydamlık 5 kademeye yuvarlanır: aynı renkteki noktalar tek seferde çizilir (hız)
          const tc = Math.round((tur === "yer" ? 0.04 + 0.22 * (t / RANGE) : 0.3 + 0.7 * Math.min(1, hit[2] / 10)) * 32);
          const ak = Math.round((tur === "yer" ? 0.18 + 0.5 * taze : 0.45 + 0.55 * taze) * 5);
          const anahtar = tc * 8 + ak;
          let liste = noktalar.get(anahtar);
          if (!liste) { liste = []; noktalar.set(anahtar, liste); }
          const rr = Math.max(1.1, Math.min(tur === "yer" ? 2.4 : 3.4, 150 / sp[2]));
          liste.push(sp[0] - rr / 2, sp[1] - rr / 2, rr);
        }
      }
      for (const [anahtar, liste] of noktalar) {
        const [cr, cg, cb] = turbo((anahtar >> 3) / 32);
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${((anahtar & 7) / 5).toFixed(2)})`;
        ctx.beginPath();
        for (let i = 0; i < liste.length; i += 3) ctx.rect(liste[i], liste[i + 1], liste[i + 2], liste[i + 2]);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      // tarayıcı ışını ve arkasında sönen iz
      for (let k = 0; k < 10; k++) {
        const an = sweep - k * 0.035;
        v.line(ctx, [O[0], O[1], 0.3], [O[0] + Math.cos(an) * RANGE, O[1] + Math.sin(an) * RANGE, 0.3], `rgba(0,183,255,${(0.5 * (1 - k / 10)).toFixed(2)})`, k === 0 ? 2.2 : 1.2);
      }
      // algılanan nesnelerin kutuları (sınıfa göre renk) + uzaklık
      for (const b of yakin) {
        if (b.tur === "bina") continue;
        const dist = Math.hypot(b.x - O[0], b.y - O[1]);
        if (dist > 70) continue;
        const renk = b.tur === "insan" ? "#FF5C8A" : b.tur === "kus" ? "#FFFFFF" : b.tur === "kutu" ? "#FFC15C" : "#00D4FF";
        v.wireBox(ctx, b.x, b.y, b.z0, b.L, b.Wd, b.Ht, b.h, renk, 1.3);
        const lp = v.screen([b.x, b.y, b.z0 + b.Ht + 0.4]);
        if (lp) {
          const ad = b.tur === "insan" ? "Yaya" : b.tur === "kus" ? "Kuş" : b.tur === "kutu" ? "Kutu" : "Araç";
          ctx.font = "700 11px 'JetBrains Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
          ctx.fillStyle = "rgba(2,3,8,0.75)";
          const metin = `${ad} · ${dist.toFixed(0)} m`;
          const tw = ctx.measureText(metin).width + 10;
          ctx.fillRect(lp[0] - tw / 2, lp[1] - 16, tw, 16);
          ctx.fillStyle = renk; ctx.fillText(metin, lp[0], lp[1] - 2);
          ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
        }
      }
      // renk ölçeği (sol alt): yükseklik
      {
        const x0 = 18, y0 = h - 150, gw = 10, gh = 90;
        for (let i = 0; i < gh; i++) { const [r2, g2, b2] = turbo(0.3 + 0.7 * (1 - i / gh)); ctx.fillStyle = `rgb(${r2},${g2},${b2})`; ctx.fillRect(x0, y0 + i, gw, 1); }
        ctx.font = "700 10px 'JetBrains Mono', monospace"; ctx.fillStyle = "#C9D3E6"; ctx.textAlign = "left";
        ctx.fillText("10 m", x0 + 15, y0 + 8); ctx.fillText("0 m", x0 + 15, y0 + gh);
        ctx.fillText("YÜKSEKLİK", x0, y0 - 8);
      }
      if (tog.mat) mathTag(ctx, v, [O[0] + Math.cos(hd) * 25, O[1] + Math.sin(hd) * 25, 0.2], "LiDAR: küresel → kartezyen", "x = d·cosφ·cosθ,  y = d·cosφ·sinθ,  z = d·sinφ", 1);
    }

    // ================= RADAR GÖRÜNÜMÜ: dalgalar =================
    if (gorunum === "radar") {
      const ld = s.cars.filter((c) => c.s > e.s && Math.abs(c.d - e.d) < 2.1).sort((a, b) => a.s - b.s)[0];
      const ldDist = ld ? ld.s - e.s - (ld.L + e.L) / 2 : Infinity;
      for (let k = 0; k < 5; k++) {
        const faz = ((s.t * 0.9 + k / 5) % 1);
        const R = 4 + faz * 110;
        const alpha = 0.55 * (1 - faz);
        let prev: V3 | null = null;
        for (let i = 0; i <= 24; i++) {
          const an = hd - 0.38 + (0.76 * i) / 24;
          const p: V3 = [P[0] + Math.cos(an) * R, P[1] + Math.sin(an) * R, 0.35];
          if (prev) v.line(ctx, prev, p, `rgba(185,255,102,${alpha})`, 2.4);
          prev = p;
        }
        // arka radar (kısa menzil)
        const Rb = 2 + faz * 35;
        prev = null;
        for (let i = 0; i <= 12; i++) {
          const an = hd + Math.PI - 0.6 + (1.2 * i) / 12;
          const p: V3 = [P[0] + Math.cos(an) * Rb, P[1] + Math.sin(an) * Rb, 0.35];
          if (prev) v.line(ctx, prev, p, `rgba(255,255,255,${alpha * 0.6})`, 1.6);
          prev = p;
        }
      }
      if (ld && ldDist < 110) {
        const lp = world(ld.s, ld.d);
        // yankı: araçtan bize dönen kısa dalga
        const fz = (s.t * 1.8) % 1;
        const back: V3 = [lp[0] + (P[0] - lp[0]) * fz, lp[1] + (P[1] - lp[1]) * fz, 0.8];
        const sp = v.screen(back);
        if (sp) { ctx.fillStyle = "#FFFFFF"; ctx.shadowColor = "#FFFFFF"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(sp[0], sp[1], 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
        v.wireBox(ctx, lp[0], lp[1], 0, ld.L + 0.5, ld.Wd + 0.5, ld.Ht + 0.6, psi(ld.s), "rgba(185,255,102,0.95)", 2);
        const dv = ld.v - e.v;
        if (tog.mat) mathTag(ctx, v, [lp[0], lp[1], ld.Ht + 0.8], "Radar: uzaklık + bağıl hız", `d = c·t/2 = ${fmt(ldDist, 1)} m · Δv = ${dv >= 0 ? "+" : ""}${fmt(dv, 1)} m/s`, 1);
      }
    }

    // ================= KAMERA GÖRÜNÜMÜ: şerit + 2B kutular =================
    if (gorunum === "kamera") {
      // gidilecek şerit yeşil, diğer şeritler soluk
      for (const ln of [0, 1, 2]) {
        const dc = laneD(ln);
        const benim = Math.abs(dc - e.d) < 1.75;
        for (let q = e.s + 7; q < e.s + 80; q += 4) {
          const pts = [world(q, dc - 1.6, 0.06), world(q + 4, dc - 1.6, 0.06), world(q + 4, dc + 1.6, 0.06), world(q, dc + 1.6, 0.06)];
          const sc = pts.map((p) => v.screen(p));
          if (sc.some((x) => !x || x[2] < 4)) continue;
          ctx.fillStyle = benim ? "rgba(185,255,102,0.26)" : "rgba(255,107,107,0.10)";
          ctx.beginPath();
          sc.forEach((x, i) => (i ? ctx.lineTo(x![0], x![1]) : ctx.moveTo(x![0], x![1])));
          ctx.closePath();
          ctx.fill();
          // ok işaretleri (chevron)
          if (benim && Math.floor(q) % 8 < 4) {
            const a = v.screen(world(q + 0.5, dc - 0.9, 0.07)), b = v.screen(world(q + 2.5, dc, 0.07)), c = v.screen(world(q + 0.5, dc + 0.9, 0.07));
            if (a && b && c) { ctx.strokeStyle = "rgba(185,255,102,0.95)"; ctx.lineWidth = Math.max(2, 60 / b[2]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
          }
        }
      }
      // 2B sınırlayıcı kutular: 3B kutunun 8 köşesi ekrana izdüşürülür, en küçük/en büyük alınır
      const kutu2d = (x: number, y: number, z0: number, L: number, Wd: number, Ht: number, h: number, renk: string, yazi: string) => {
        const c = Math.cos(h), sn = Math.sin(h);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zmin = Infinity;
        for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [0, 1]) {
          const lx = (i * L) / 2, ly = (j * Wd) / 2;
          const sp = v.screen([x + lx * c - ly * sn, y + lx * sn + ly * c, z0 + k * Ht]);
          if (!sp) return;
          x0 = Math.min(x0, sp[0]); y0 = Math.min(y0, sp[1]); x1 = Math.max(x1, sp[0]); y1 = Math.max(y1, sp[1]); zmin = Math.min(zmin, sp[2]);
        }
        if (zmin > 90 || zmin < 8 || x1 < 0 || x0 > w || x1 - x0 > w * 0.45) return;
        ctx.fillStyle = renk.replace("1)", "0.12)");
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.strokeStyle = renk;
        ctx.lineWidth = 2;
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        ctx.font = "700 12px 'DM Sans', system-ui";
        const tw = ctx.measureText(yazi).width + 10;
        ctx.fillStyle = renk;
        ctx.fillRect(x0, y0 - 18, tw, 17);
        ctx.fillStyle = "#191A23";
        ctx.textBaseline = "middle";
        ctx.fillText(yazi, x0 + 5, y0 - 9);
      };
      for (const c of s.cars) if (c.s > e.s + 2) { const p = world(c.s, c.d); kutu2d(p[0], p[1], 0.25, c.L, c.Wd, c.Ht, psi(c.s), "rgba(185,255,102,1)", `${c.kind === "truck" ? "kamyon" : "araç"} 0,${Math.round(97 - (c.s - e.s) * 0.1)}`); }
      for (const p of s.peds) if (p.state !== "bitti" && p.s > e.s) { const q = world(p.s, p.d); kutu2d(q[0], q[1], 0, 0.6, 0.6, 1.8, 0, "rgba(255,107,107,1)", `insan 0,${Math.round(98 - (p.s - e.s) * 0.1)}`); }
      for (const b of s.boxes) if (b.s > e.s) { const q = world(b.s, b.d); kutu2d(q[0], q[1], 0, 0.9, 0.9, 0.7, 0, "rgba(255,255,255,1)", "cansız 0,95"); }
      for (const b of s.birds) if (b.s > e.s) { const q = world(b.s, b.d, b.z); kutu2d(q[0], q[1], q[2], 0.6, 0.8, 0.4, 0, "rgba(185,255,102,1)", "kuş 0,94"); }
      // ekran köşesi yazıları (kamera kaydı gibi)
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "600 13px 'DM Sans', system-ui";
      ctx.textBaseline = "top";
      ctx.fillText(`Şerit: ${e.lane + 1}/3   Hız: ${fmt(e.v * 3.6, 0)} km/sa   İvme: ${fmt(e.a, 1)} m/s²`, 300, h - 95);
      ctx.textBaseline = "alphabetic";
      if (tog.mat) mathTag(ctx, v, world(e.s + 45, e.d - 1.2, 0.1), "Kamera matrisi: 3B nokta → piksel", "piksel = K·[R | t]·X   (x' = f·x / z)", -1);
      ctx.textBaseline = "alphabetic";
    }

    // trafik ışığı lambası
    if (s.light) {
      const L = s.light;
      const cols: [string, number][] = [["#FF6B6B", 5.75], ["#FFD166", 5.3], ["#B9FF66", 4.85]];
      for (const [col, z] of cols) {
        const sp = v.screen(world(L.s - 0.35, -1.5, z));
        if (!sp) continue;
        const on = (col === "#FF6B6B" && L.state === "kirmizi") || (col === "#B9FF66" && L.state === "yesil") || (col === "#FFD166" && L.state === "sari");
        const r = Math.max(2, 180 / sp[2]);
        ctx.fillStyle = on ? col : "#2B2D3A";
        if (on) { ctx.shadowColor = col; ctx.shadowBlur = 25; }
        ctx.beginPath();
        ctx.arc(sp[0], sp[1], r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // algılama kutuları
    if (tog.kutu && (gorunum === "normal" || gorunum === "radar")) {
      const etiket = (pos: V3, txt: string, col: string) => {
        const sp = v.screen(pos);
        if (!sp || sp[2] > 75) return;
        ctx.font = "700 12px 'DM Sans', system-ui, sans-serif";
        const tw = ctx.measureText(txt).width + 12;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(sp[0] - tw / 2, sp[1] - 22, tw, 18, 5);
        ctx.fill();
        ctx.fillStyle = "#191A23";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, sp[0], sp[1] - 13);
        ctx.textAlign = "left";
      };
      const ePos = world(e.s, e.d);
      const dist = (p: V3) => Math.hypot(p[0] - ePos[0], p[1] - ePos[1]);
      for (const c of s.cars) {
        const p = world(c.s, c.d);
        const d = dist(p);
        if (d > RANGE || c.s < e.s - 15) continue;
        const col = c.kind === "stalled" ? "#FFFFFF" : "#B9FF66";
        v.wireBox(ctx, p[0], p[1], 0, c.L + 0.4, c.Wd + 0.4, c.Ht + 0.4, psi(c.s), col === "#FFFFFF" ? "rgba(255,255,255,0.9)" : "rgba(185,255,102,0.85)", 1.4);
        if (c.s > e.s) etiket([p[0], p[1], c.Ht + 0.7], `${c.kind === "truck" ? "Kamyon" : c.kind === "stalled" ? "Duran araç" : "Araç"} %${fmt(99 - d * 0.08, 0)} · ${fmt(c.s - e.s, 0)} m`, col);
      }
      for (const p of s.peds) {
        if (p.state === "bitti") continue;
        const q = world(p.s, p.d);
        if (dist(q) > RANGE) continue;
        v.wireBox(ctx, q[0], q[1], 0, 0.9, 0.9, 1.95, 0, "rgba(255,107,107,0.95)", 1.6);
        etiket([q[0], q[1], 2.3], `İnsan %${fmt(98 - dist(q) * 0.1, 0)}`, "#FF6B6B");
      }
      for (const b of s.birds) {
        const q = world(b.s, b.d, b.z);
        if (dist(q) > RANGE) continue;
        v.wireBox(ctx, q[0], q[1], q[2], 0.9, 1.4, 0.7, 0, "rgba(185,255,102,0.9)", 1.4);
        etiket([q[0], q[1], q[2] + 1], `Kuş %${fmt(96 - dist(q) * 0.1, 0)}`, "#B9FF66");
      }
      for (const b of s.boxes) {
        const q = world(b.s, b.d);
        if (dist(q) > RANGE) continue;
        v.wireBox(ctx, q[0], q[1], 0, 1.3, 1.3, 1, 0, "rgba(255,255,255,0.9)", 1.4);
        etiket([q[0], q[1], 1.4], `Cansız nesne %${fmt(97 - dist(q) * 0.1, 0)}`, "#FFFFFF");
      }
    }

    // "Matematik burada" balonları
    if (tog.mat && cm !== "surucu" && gorunum === "normal") {
      const ep = world(e.s, e.d, 1.6);
      mathTag(ctx, v, ep, "Direksiyon: Pure Pursuit", `δ = atan(2L·sinα/ℓ) = ${fmt((e.steer * 180) / Math.PI, 1)}°`, -1);
      if (s.focus) {
        const fp = world(s.focus.s, s.focus.d, s.focus.z);
        mathTag(ctx, v, fp, s.now.title, s.now.short, 1);
      } else if (e.lc) {
        mathTag(ctx, v, world(e.s + 25, e.lc.d1, 0.3), "Yol: 5. derece polinom", "q(τ) = 10τ³ − 15τ⁴ + 6τ⁵", 1);
      } else if (tog.yol) {
        mathTag(ctx, v, world(e.s + 40, e.d, 0.2), "Hız: v ← v + a·Δt", `a = ${fmt(e.a, 2)} m/s²`, 1);
      }
    }
    // ================= SÜRÜCÜ KOKPİTİ (aracın içi) =================
    if (cm === "surucu" && gorunum === "normal") {
      // direksiyon simidi ≈ tekerlek açısı × 15 (direksiyon oranı)
      const hedefSimit = Math.max(-2.6, Math.min(2.6, -e.steer * 15));
      simit.current += (hedefSimit - simit.current) * Math.min(1, dt * 8);
      const onArac = s.cars.filter((c) => c.s > e.s && Math.abs(c.d - e.d) < 2).sort((a, b) => a.s - b.s)[0];
      const onAr = onArac ? { gap: onArac.s - e.s - (onArac.L + e.L) / 2, v: onArac.v } : null;
      const nes: KokpitNesne[] = [];
      for (const c of s.cars) nes.push({ x: c.d - e.d, y: c.s - e.s, L: c.L, W: c.Wd, tur: c.kind === "truck" ? "kamyon" : "arac" });
      for (const p of s.peds) if (p.state !== "bitti") nes.push({ x: p.d - e.d, y: p.s - e.s, L: 0.5, W: 0.6, tur: "yaya" });
      for (const bx of s.boxes) nes.push({ x: bx.d - e.d, y: bx.s - e.s, L: 0.9, W: 0.9, tur: "kutu" });
      for (const bd of s.birds) nes.push({ x: bd.d - e.d, y: bd.s - e.s, L: 0.4, W: 0.4, tur: "kus" });
      if (s.light) nes.push({ x: 0, y: s.light.s - e.s, L: s.light.state === "yesil" ? 0 : 1, W: 0, tur: "isik" });
      drawCockpit(ctx, w, h, {
        v: e.v, a: e.a, hedefKmh: targetKmh, direksiyon: simit.current, tekerAci: e.steer, durum: e.behave,
        serit: e.lane, egoD: e.d, seritDegis: e.lc ? (e.lc.d1 > e.lc.d0 ? 1 : -1) : 0,
        formul: s.now.short || s.now.formula, baslik: s.now.title, nesneler: nes, gece: night, t: s.t,
        yon: hd, onMesafe: onAr ? onAr.gap : null, ttc: onAr && e.v > onAr.v + 0.3 ? onAr.gap / (e.v - onAr.v) : null,
      });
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

  // radar (yukarıdan bakış)
  const drawRadar: DrawFn = (ctx, w, h) => {
    const s = st.current;
    const e = s.ego;
    const cx = w / 2, cy = h / 2, R = w / 2 - 6, k = R / RANGE;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(25,26,35,0.9)";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(185,255,102,0.25)";
    for (const r of [R, R * 0.66, R * 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    const sweep = (performance.now() / 1000) * 2.2;
    const gr = ctx.createConicGradient ? ctx.createConicGradient(sweep, cx, cy) : null;
    if (gr) {
      gr.addColorStop(0, "rgba(185,255,102,0.35)");
      gr.addColorStop(0.12, "rgba(185,255,102,0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }
    const P = world(e.s, e.d), hd = psi(e.s);
    const toR = (q: V3): [number, number] => {
      const dx = q[0] - P[0], dy = q[1] - P[1];
      const fwd = dx * Math.cos(hd) + dy * Math.sin(hd);
      const left = -dx * Math.sin(hd) + dy * Math.cos(hd);
      return [cx - left * k, cy - fwd * k];
    };
    // yol kenarları
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    for (const dd of [-5.25, 5.25]) {
      ctx.beginPath();
      for (let q = e.s - RANGE; q <= e.s + RANGE; q += 5) {
        const [x, y] = toR(world(q, dd));
        if (q === e.s - RANGE) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const dot = (q: V3, col: string, r = 3) => {
      const [x, y] = toR(q);
      if (Math.hypot(x - cx, y - cy) > R) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const c of s.cars) dot(world(c.s, c.d), c.kind === "stalled" ? "#fff" : "#DADBE0", 3);
    for (const p of s.peds) if (p.state !== "bitti") dot(world(p.s, p.d), "#FF6B6B", 3);
    for (const b of s.birds) dot(world(b.s, b.d), "#B9FF66", 2.5);
    for (const b of s.boxes) dot(world(b.s, b.d), "#fff", 3);
    ctx.fillStyle = "#B9FF66";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.closePath();
    ctx.fill();
  };

  useEffect(() => {
    kur("otoyol");
    const onKey = (ev: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input") return;
      if (ev.key === " ") { ev.preventDefault(); st.current.paused = !st.current.paused; }
      if (ev.key.toLowerCase() === "h") setPanels((p) => !p);
      if (ev.key.toLowerCase() === "f") tamEkranRef.current();
      const n = Number(ev.key);
      if (n >= 1 && n <= SCENARIOS.length) kur(SCENARIOS[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = st.current;
  const e = s.ego;
  const sc = s.score;
  const total = Math.round(sc.safety * 0.5 + sc.comfort * 0.25 + sc.eff * 0.25);
  const Toggle = ({ k, ad }: { k: keyof typeof tog; ad: string }) => (
    <label className="sw">
      <span>{ad}</span>
      <input type="checkbox" checked={tog[k]} onChange={() => setTog({ ...tog, [k]: !tog[k] })} />
      <i />
    </label>
  );
  const bar = (v: number) => (
    <span className="hbar"><i style={{ width: `${v}%`, background: v > 70 ? "#B9FF66" : v > 40 ? "#FFD166" : "#FF6B6B" }} /></span>
  );

  return (
    <div className="sim3d" ref={wrap}>
      <Stage width={W} height={H} draw={draw} />

      {panels && (
        <>
          <div className="hud hud-left">
            <div className="hud-brand">
              <span className="dotlive" /> OTONOM SÜRÜŞ <small>3B simülatör</small>
            </div>
            <div className="hud-h">Senaryo <small>(1–8)</small></div>
            <div className="hud-grid">
              {SCENARIOS.map((x) => (
                <button key={x.id} className={"hb" + (s.scenario === x.id ? " on" : "")} onClick={() => kur(x.id)}>{x.ad}</button>
              ))}
            </div>
            <div className="hud-h">Kontroller</div>
            <label className="hs">
              <span>Hedef hız <b>{targetKmh} km/sa</b></span>
              <input type="range" min={30} max={110} step={5} value={targetKmh} onChange={(ev) => setTarget(Number(ev.target.value))} />
            </label>
            <label className="hs">
              <span>Trafik yoğunluğu <b>{density} araç</b></span>
              <input type="range" min={2} max={24} value={density} onChange={(ev) => setDensity(Number(ev.target.value))} />
            </label>
            <Toggle k="bina" ad="Şehir binaları" />
            <Toggle k="kutu" ad="Algılama kutuları" />
            <Toggle k="menzil" ad="Sensör menzili" />
            <Toggle k="yol" ad="Planlanan yol" />
            <Toggle k="aday" ad="Aday yollar" />
            <Toggle k="mat" ad="Matematik burada" />
            <div className="hud-row">
              <button className="hb" onClick={() => { s.paused = !s.paused; force((x) => x + 1); }}>{s.paused ? "Devam" : "Duraklat"}</button>
              <button className="hb" onClick={() => { st.current = newSim(); kur("otoyol"); }}>Sıfırla</button>
            </div>
            <div className="hud-h">Sensör görünümü</div>
            <div className="hud-grid">
              {([["normal", "Normal"], ["lidar", "LiDAR"], ["radar", "Radar"], ["kamera", "Kamera"]] as const).map(([id, ad]) => (
                <button key={id} className={"hb" + (gorunum === id ? " on" : "")} onClick={() => setGorunum(id)}>{ad}</button>
              ))}
            </div>
            <div className="hud-h">Kamera</div>
            <div className="hud-row">
              {([["takip", "Takip"], ["kus", "Kuşbakışı"], ["surucu", "Sürücü"]] as const).map(([id, ad]) => (
                <button key={id} className={"hb" + (camMode === id ? " on" : "")} onClick={() => setCamMode(id)}>{ad}</button>
              ))}
            </div>
            <div className="hud-row">
              <button className={"hb" + (gece ? " on" : "")} onClick={() => setGece(true)}>Gece</button>
              <button className={"hb" + (!gece ? " on" : "")} onClick={() => setGece(false)}>Gündüz</button>
              <button className={"hb" + (sis ? " on" : "")} onClick={() => setSis(!sis)}>Sis</button>
            </div>
          </div>

          <div className="hud hud-radar">
            <div className="hud-h" style={{ textAlign: "center", margin: "0 0 4px" }}>Radar</div>
            <Stage width={150} height={150} draw={drawRadar} />
          </div>

          <div className="hud hud-now">
            <div className="hud-h" style={{ margin: 0 }}>Şu an hesaplanan</div>
            <div className="now-title">{s.now.title}</div>
            <div className="now-formula">{s.now.formula}</div>
            <div className="now-text">{s.now.text}</div>
          </div>

          <div className="hud hud-right">
            <div className="hud-h" style={{ marginTop: 0 }}>Otonom telemetri</div>
            {[
              ["Sürücü", "Klasik (kural + formül)"],
              ["Davranış", e.behave],
              ["Hedef hız", `${targetKmh} km/sa`],
              ["Şerit", `${e.lane + 1} / 3`],
              ["Takip edilen nesne", String(s.tracked)],
              ["Yaya", String(s.pedCount)],
              ["Sensör menzili", `${RANGE} m`],
              ["İvme", `${e.a >= 0 ? "+" : ""}${fmt(e.a, 1)} m/s²`],
              ["Direksiyon", `${fmt((e.steer * 180) / Math.PI, 1)}°`],
              ["Aday yol", String(s.cand)],
              ["Plan maliyeti", fmt(s.planCost, 1)],
              ["Mesafe", `${fmt(sc.dist / 1000, 2)} km`],
            ].map(([a, b]) => (
              <div className="trow" key={a}>
                <span>{a}</span>
                <b className={a === "Davranış" ? (e.behave === "DUR" || e.behave === "BEKLE" ? "red" : "lime") : ""}>{b}</b>
              </div>
            ))}
          </div>

          <div className="hud hud-score" style={(gorunum === "kamera" ? "surucu" : camMode) === "surucu" && gorunum === "normal" ? { display: "none" } : undefined}>
            <div className="hud-h" style={{ marginTop: 0 }}>Sürüş puanı</div>
            <div className="score-big">{total}<small> / 100</small></div>
            <div className="srow"><span>Güvenlik</span>{bar(sc.safety)}<b>{fmt(sc.safety, 0)}</b></div>
            <div className="srow"><span>Konfor</span>{bar(sc.comfort)}<b>{fmt(sc.comfort, 0)}</b></div>
            <div className="srow"><span>Verim</span>{bar(sc.eff)}<b>{fmt(sc.eff, 0)}</b></div>
            <div className="smuted">{sc.coll} çarpışma · ort. {fmt((sc.vSum / Math.max(sc.n, 1)) * 3.6, 0)} km/sa</div>
          </div>
        </>
      )}

      <div className="hud-speed" style={(gorunum === "kamera" ? "surucu" : camMode) === "surucu" && gorunum === "normal" ? { display: "none" } : undefined}>
        <div className="spd">{fmt(e.v * 3.6, 0)}</div>
        <div className="unit">KM / SA</div>
        <div className={"pill" + (e.behave === "DUR" || e.behave === "BEKLE" ? " red" : "")}>
          <span className="dotlive" /> OTONOM SÜRÜŞ · {e.behave}
        </div>
      </div>

      <div className="hud-tools">
        <button className="hb" onClick={() => setPanels(!panels)} title="H">{panels ? "Panelleri gizle" : "Panelleri göster"}</button>
        <button className="hb" onClick={tamEkran.degistir} title="F">{tamEkran.acik ? "Tam ekrandan çık" : "Tam ekran"}</button>
      </div>
    </div>
  );
}
