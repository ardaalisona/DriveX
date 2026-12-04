/* =====================================================================
   MİNİ 3B MOTOR — hiçbir kütüphane kullanmadan, sadece matematikle.
   Dünyadaki bir noktayı ekrana taşımak = perspektif izdüşüm:
       ekran_x = f · X / Z      ekran_y = f · Y / Z
   (Z: kameraya uzaklık. Uzaktaki şey küçük görünür çünkü Z'ye bölünür.)
   Koordinatlar: x ileri, y sol, z yukarı (metre).
   ===================================================================== */

export type V3 = [number, number, number];
export type RGB = [number, number, number];
/** Üçgen modeli: v köşeler (cm), t üçgen indeksleri, c üçgen renkleri (RGB) */
export type Mesh = { v: number[]; t: number[]; c: number[] };

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const NEAR = 0.4;
const LIGHT = norm([0.35, 0.55, 0.75]);

type Face = { sp: number[]; depth: number; fill: string; stroke?: string; lw?: number; glow?: string };

export class View {
  W: number;
  H: number;
  F: number;
  pos: V3 = [0, 0, 0];
  fwd: V3 = [1, 0, 0];
  right: V3 = [0, -1, 0];
  up: V3 = [0, 0, 1];
  fogRGB: RGB = [25, 26, 35];
  fogStart = 70;
  fogEnd = 260;
  faces: Face[] = [];

  constructor(W: number, H: number, fovDeg = 62) {
    this.W = W;
    this.H = H;
    this.F = W / 2 / Math.tan((fovDeg * Math.PI) / 360);
  }

  /** Kamerayı `pos` noktasına koy, `target` noktasına baktır */
  look(pos: V3, target: V3) {
    this.pos = pos;
    this.fwd = norm(sub(target, pos));
    let r = cross(this.fwd, [0, 0, 1]);
    if (len(r) < 1e-4) r = [0, -1, 0];
    this.right = norm(r);
    this.up = cross(this.right, this.fwd);
  }

  /** Dünya noktası → kamera koordinatı (X sağ, Y yukarı, Z ileri) */
  cam(p: V3): V3 {
    const d = sub(p, this.pos);
    return [dot(d, this.right), dot(d, this.up), dot(d, this.fwd)];
  }

  /** Kamera koordinatı → ekran pikseli (perspektif izdüşüm) */
  proj(c: V3): [number, number] {
    return [this.W / 2 + (this.F * c[0]) / c[2], this.H / 2 - (this.F * c[1]) / c[2]];
  }

  /** Dünya noktasının ekrandaki yeri (kameranın arkasındaysa null) */
  screen(p: V3): [number, number, number] | null {
    const c = this.cam(p);
    if (c[2] < NEAR) return null;
    const s = this.proj(c);
    return [s[0], s[1], c[2]];
  }

  /** Uzaklaştıkça renk sise karışır */
  fog(rgb: RGB, z: number, alpha = 1, k = 1): string {
    const t = Math.max(0, Math.min(1, (z - this.fogStart) / (this.fogEnd - this.fogStart)));
    const m = (a: number, b: number) => Math.min(255, Math.round((a * k) * (1 - t) + b * t));
    const r = m(rgb[0], this.fogRGB[0]), g = m(rgb[1], this.fogRGB[1]), b = m(rgb[2], this.fogRGB[2]);
    // Hız için: aynı renk metni tekrar tekrar üretilmez, önbellekten alınır
    const al = Math.round(alpha * (1 - t * 0.15) * 50); // saydamlık 0,02'lik adımlarla
    const key = ((r * 256 + g) * 256 + b) * 64 + al;
    let str = this.renk.get(key);
    if (!str) {
      str = al >= 50 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${al / 50})`;
      if (this.renk.size > 20000) this.renk.clear();
      this.renk.set(key, str);
    }
    return str;
  }
  private renk = new Map<number, string>();

  /** Yakın düzlemle kırpma (Sutherland–Hodgman): kameranın arkasında kalan parçayı keser */
  private clip(cs: V3[]): V3[] {
    const out: V3[] = [];
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i], b = cs[(i + 1) % cs.length];
      const ia = a[2] >= NEAR, ib = b[2] >= NEAR;
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      }
    }
    return out;
  }

  private path(ctx: CanvasRenderingContext2D, cs: V3[]) {
    ctx.beginPath();
    cs.forEach((c, i) => {
      const s = this.proj(c);
      if (i) ctx.lineTo(s[0], s[1]);
      else ctx.moveTo(s[0], s[1]);
    });
    ctx.closePath();
  }

  /** Önceden izdüşürülmüş ekran noktalarından yol (path) ekler */
  private subPath(ctx: CanvasRenderingContext2D, sp: number[]) {
    ctx.moveTo(sp[0], sp[1]);
    for (let i = 2; i < sp.length; i += 2) ctx.lineTo(sp[i], sp[i + 1]);
    ctx.closePath();
  }

  /** Hemen çiz (zemin katmanı: yol, çizgiler) */
  poly(ctx: CanvasRenderingContext2D, pts: V3[], rgb: RGB, alpha = 1, k = 1) {
    const cs = this.clip(pts.map((p) => this.cam(p)));
    if (cs.length < 3) return;
    const z = cs.reduce((m, c) => m + c[2], 0) / cs.length;
    ctx.fillStyle = this.fog(rgb, z, alpha, k);
    this.path(ctx, cs);
    ctx.fill();
  }

  /** Sıralı çizim listesine ekle (uzaktan yakına çizilecek) */
  addPoly(pts: V3[], fill: string | ((z: number) => string), opts: { stroke?: string; lw?: number; glow?: string; bias?: number; minAlan?: number } = {}) {
    const cs = this.clip(pts.map((p) => this.cam(p)));
    if (cs.length < 3) return;
    // Ekrana izdüşür ve ekranın tamamen dışındaysa hiç çizme (hız için)
    const sp: number[] = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zs = 0;
    for (const c of cs) {
      const x = this.W / 2 + (this.F * c[0]) / c[2], y = this.H / 2 - (this.F * c[1]) / c[2];
      sp.push(x, y);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      zs += c[2];
    }
    if (x1 < -20 || x0 > this.W + 20 || y1 < -20 || y0 > this.H + 20) return;
    if (opts.minAlan && (x1 - x0) * (y1 - y0) < opts.minAlan) return; // pikselden küçük üçgen
    // Tüm yüzeyleri aynı yöne (saat yönü) çevir: birlikte doldurulunca üst üste binen yerler boş kalmasın
    let alan = 0;
    for (let i = 0; i < sp.length; i += 2) { const j = (i + 2) % sp.length; alan += sp[i] * sp[j + 1] - sp[j] * sp[i + 1]; }
    if (alan < 0) for (let i = 0, k = sp.length - 2; i < k; i += 2, k -= 2) { const tx = sp[i], ty = sp[i + 1]; sp[i] = sp[k]; sp[i + 1] = sp[k + 1]; sp[k] = tx; sp[k + 1] = ty; }
    const z = zs / cs.length + (opts.bias ?? 0);
    this.faces.push({ sp, depth: z, fill: typeof fill === "string" ? fill : fill(z), stroke: opts.stroke, lw: opts.lw, glow: opts.glow });
  }

  /** Kutu ekle: (x,y,z0) tabanın merkezi, L uzunluk, Wd genişlik, Ht yükseklik, h yön açısı */
  addBox(x: number, y: number, z0: number, L: number, Wd: number, Ht: number, h: number, rgb: RGB, opts: { top?: RGB; alpha?: number; stroke?: string; glow?: string } = {}) {
    const c = Math.cos(h), s = Math.sin(h);
    const P = (lx: number, ly: number, lz: number): V3 => [x + lx * c - ly * s, y + lx * s + ly * c, z0 + lz];
    const l = L / 2, w = Wd / 2;
    const b = [P(-l, -w, 0), P(l, -w, 0), P(l, w, 0), P(-l, w, 0)];
    const t = [P(-l, -w, Ht), P(l, -w, Ht), P(l, w, Ht), P(-l, w, Ht)];
    const faces: [V3[], V3][] = [
      [[t[0], t[1], t[2], t[3]], [0, 0, 1]],
      [[b[0], b[1], t[1], t[0]], [s, -c, 0]],
      [[b[1], b[2], t[2], t[1]], [c, s, 0]],
      [[b[2], b[3], t[3], t[2]], [-s, c, 0]],
      [[b[3], b[0], t[0], t[3]], [-c, -s, 0]],
    ];
    const a = opts.alpha ?? 1;
    for (const [pts, n] of faces) {
      const center = mul(pts.reduce((m, p) => add(m, p), [0, 0, 0] as V3), 0.25);
      if (dot(n, sub(center, this.pos)) >= 0) continue; // arka yüz görünmez
      const isTop = n[2] > 0.5;
      const base = isTop && opts.top ? opts.top : rgb;
      const k = isTop ? 1.12 : 0.55 + 0.45 * Math.max(0, dot(n, LIGHT));
      this.addPoly(pts, (z) => this.fog(base, z, a, k), { stroke: opts.stroke, lw: 1, glow: opts.glow });
    }
  }

  /** Eğik kutu: merkez c, eksenler ax (ileri), ay (sağ/yan), az (yukarı) — drone gibi yatabilen cisimler için */
  addFrameBox(c: V3, ax: V3, ay: V3, az: V3, L: number, Wd: number, Ht: number, rgb: RGB, opts: { top?: RGB; glow?: string } = {}) {
    const P = (i: number, j: number, k: number): V3 => add(add(add(c, mul(ax, (i * L) / 2)), mul(ay, (j * Wd) / 2)), mul(az, (k * Ht) / 2));
    const quads: [V3[], V3][] = [
      [[P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], az],
      [[P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], mul(az, -1)],
      [[P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], ax],
      [[P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1)], mul(ax, -1)],
      [[P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], ay],
      [[P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], mul(ay, -1)],
    ];
    for (const [pts, n] of quads) {
      const center = mul(pts.reduce((m, p) => add(m, p), [0, 0, 0] as V3), 0.25);
      if (dot(n, sub(center, this.pos)) >= 0) continue;
      const isTop = n[2] > 0.5;
      const base = isTop && opts.top ? opts.top : rgb;
      const k = isTop ? 1.12 : 0.55 + 0.45 * Math.max(0, dot(n, LIGHT));
      this.addPoly(pts, (z) => this.fog(base, z, 1, k), { glow: opts.glow });
    }
  }

  /** Üçgen modeli ekle (örn. SUV). m.v santimetre cinsinden köşeler, m.t üçgenler, m.c renkler.
   *  (x, y, z0): modelin tabanı, h: yön açısı, parlak: koyu modeli gece görünür yapmak için çarpan,
   *  ayir: "parçalarına ayır" efekti için yüksekliğe göre üçgenleri yukarı/aşağı kaydırma miktarı */
  addMesh(m: Mesh, x: number, y: number, z0: number, h: number, opts: { parlak?: number; ayir?: number; olcek?: number } = {}) {
    const c = Math.cos(h), s = Math.sin(h);
    const k0 = (opts.olcek ?? 1) / 100;
    const parlak = opts.parlak ?? 1;
    const ayir = opts.ayir ?? 0;
    const V = m.v;
    // Her köşe bir kez dönüştürülür (bir köşe birçok üçgende ortak kullanılır)
    const nV = V.length / 3;
    const cache: V3[] = new Array(nV);
    for (let i = 0; i < nV; i++) {
      const lx = V[3 * i] * k0, ly = V[3 * i + 1] * k0;
      let lz = V[3 * i + 2] * k0;
      if (ayir) lz += lz > 1.0 ? ayir * 1.4 : lz > 0.62 ? ayir * 0.7 : lz < 0.38 ? -ayir * 0.25 : 0;
      cache[i] = [x + lx * c - ly * s, y + lx * s + ly * c, z0 + lz];
    }
    const W = (i: number): V3 => cache[i];
    for (let t = 0; t < m.t.length; t += 3) {
      const a = W(m.t[t]), b = W(m.t[t + 1]), d = W(m.t[t + 2]);
      const n = norm(cross(sub(b, a), sub(d, a)));
      const cen: V3 = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3];
      if (dot(n, sub(cen, this.pos)) >= 0) continue; // arka yüz
      const ci = t; // renk dizisi üçgenle aynı sırada
      const isik = Math.round((0.42 + 0.7 * Math.max(0, dot(n, LIGHT)) + 0.25 * Math.max(0, n[2])) * 16) / 16; // ışık 16 kademe: aynı renkler birlikte çizilir
      const rgb: RGB = [Math.min(255, m.c[ci] * parlak), Math.min(255, m.c[ci + 1] * parlak), Math.min(255, m.c[ci + 2] * parlak)];
      this.addPoly([a, b, d], (z) => this.fog(rgb, z, 1, isik), { minAlan: 0.6 });
    }
  }

  /** Sıralanan her şeyi uzaktan yakına çiz (ressam algoritması) */
  flush(ctx: CanvasRenderingContext2D) {
    const F = this.faces;
    F.sort((a, b) => b.depth - a.depth);
    // Hız için: art arda gelen AYNI renkli yüzeyler tek seferde doldurulur
    let i = 0;
    while (i < F.length) {
      const f = F[i];
      ctx.beginPath();
      this.subPath(ctx, f.sp);
      if (!f.glow && !f.stroke) {
        let j = i + 1;
        while (j < F.length && F[j].fill === f.fill && !F[j].glow && !F[j].stroke) { this.subPath(ctx, F[j].sp); j++; }
        ctx.fillStyle = f.fill;
        ctx.fill();
        i = j;
        continue;
      }
      ctx.fillStyle = f.fill;
      if (f.glow) { ctx.shadowColor = f.glow; ctx.shadowBlur = 18; }
      ctx.fill();
      if (f.glow) ctx.shadowBlur = 0;
      if (f.stroke) { ctx.strokeStyle = f.stroke; ctx.lineWidth = f.lw ?? 1; ctx.stroke(); }
      i++;
    }
    this.faces = [];
  }

  /** 3B çizgi (hemen çizilir) */
  line(ctx: CanvasRenderingContext2D, a: V3, b: V3, color: string, lw = 1.5) {
    let ca = this.cam(a), cb = this.cam(b);
    if (ca[2] < NEAR && cb[2] < NEAR) return;
    if (ca[2] < NEAR) ca = [ca[0] + (cb[0] - ca[0]) * ((NEAR - ca[2]) / (cb[2] - ca[2])), ca[1] + (cb[1] - ca[1]) * ((NEAR - ca[2]) / (cb[2] - ca[2])), NEAR];
    if (cb[2] < NEAR) cb = [cb[0] + (ca[0] - cb[0]) * ((NEAR - cb[2]) / (ca[2] - cb[2])), cb[1] + (ca[1] - cb[1]) * ((NEAR - cb[2]) / (ca[2] - cb[2])), NEAR];
    const sa = this.proj(ca), sb = this.proj(cb);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(sa[0], sa[1]);
    ctx.lineTo(sb[0], sb[1]);
    ctx.stroke();
  }

  /** Bir kutunun tel kafesi (algılama kutusu) */
  wireBox(ctx: CanvasRenderingContext2D, x: number, y: number, z0: number, L: number, Wd: number, Ht: number, h: number, color: string, lw = 1.5) {
    const c = Math.cos(h), s = Math.sin(h);
    const P = (lx: number, ly: number, lz: number): V3 => [x + lx * c - ly * s, y + lx * s + ly * c, z0 + lz];
    const l = L / 2, w = Wd / 2;
    const b = [P(-l, -w, 0), P(l, -w, 0), P(l, w, 0), P(-l, w, 0)];
    const t = [P(-l, -w, Ht), P(l, -w, Ht), P(l, w, Ht), P(-l, w, Ht)];
    for (let i = 0; i < 4; i++) {
      this.line(ctx, b[i], b[(i + 1) % 4], color, lw);
      this.line(ctx, t[i], t[(i + 1) % 4], color, lw);
      this.line(ctx, b[i], t[i], color, lw);
    }
  }
}

/** Ekrana "Matematik burada" balonu çizer (3B bir noktaya iğneli) */
export function mathTag(ctx: CanvasRenderingContext2D, v: View, at: V3, title: string, formula: string, side: 1 | -1 = 1) {
  const s = v.screen(at);
  if (!s || s[0] < -50 || s[0] > v.W + 50 || s[1] < -50 || s[1] > v.H + 50) return;
  const [x, y] = s;
  ctx.font = "700 13px 'DM Sans', system-ui, sans-serif";
  const w1 = ctx.measureText(title).width;
  ctx.font = "600 14px 'DM Sans', system-ui, sans-serif";
  const w2 = ctx.measureText(formula).width;
  const bw = Math.max(w1 + 30, w2) + 24, bh = 50;
  const bx = side > 0 ? x + 34 : x - 34 - bw, by = y - 78;
  ctx.strokeStyle = "#B9FF66";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(side > 0 ? bx : bx + bw, by + bh);
  ctx.stroke();
  ctx.fillStyle = "#B9FF66";
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(25,26,35,0.92)";
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#B9FF66";
  ctx.beginPath();
  ctx.roundRect(bx + 10, by + 8, 18, 16, 4);
  ctx.fill();
  ctx.fillStyle = "#191A23";
  ctx.font = "800 12px 'DM Sans', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("∑", bx + 19, by + 16.5);
  ctx.textAlign = "left";
  ctx.fillStyle = "#B9FF66";
  ctx.font = "700 13px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(title, bx + 34, by + 16.5);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 14px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(formula, bx + 12, by + 36);
}

/** Basit sözde-rastgele (aynı sayı → aynı sonuç): şehir binalarını her seferinde aynı üretmek için */
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
