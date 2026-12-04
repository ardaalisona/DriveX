/* =====================================================================
   SÜRÜCÜ KOKPİTİ — "Sürücü" kamerasında aracın içi
   Ön cam çerçevesi, ambiyans ışıklı gösterge paneli, dijital gösterge,
   gerçek direksiyon açısıyla dönen direksiyon, ortada dokunmatik ekran
   (aracın gördüğü dünya + o anki formül) ve ön camda HUD yansıması.
   Hepsi 2B tuvale, 3B sahnenin ÜSTÜNE çizilir.
   ===================================================================== */

export type KokpitNesne = { x: number; y: number; L: number; W: number; tur: "arac" | "kamyon" | "yaya" | "kutu" | "kus" | "isik" };

export type KokpitBilgi = {
  v: number; // m/s
  a: number; // m/s²
  hedefKmh: number;
  direksiyon: number; // direksiyon simidi açısı (radyan, yumuşatılmış)
  tekerAci: number; // tekerlek açısı δ (radyan)
  durum: string; // SEYİR, TAKİP, DUR ...
  serit: number; // 0 sağ, 1 orta, 2 sol
  egoD: number; // aracın yanal konumu (m)
  seritDegis: -1 | 0 | 1; // -1 sağa, 1 sola
  formul: string; // o anki kısa formül
  baslik: string; // o anki formülün başlığı
  nesneler: KokpitNesne[]; // araca göre: x = yan (sol +), y = ileri (m)
  gece: boolean;
  t: number;
  yon: number; // aracın pusula yönü (radyan)
  onMesafe: number | null; // öndeki araca mesafe (m)
  ttc: number | null; // çarpışmaya kalan süre (s)
};

const LIME = "#B9FF66";
const INK = "#191A23";
const RED = "#FF6B6B";
const LW = 3.5;

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawCockpit(ctx: CanvasRenderingContext2D, w: number, h: number, b: KokpitBilgi) {
  const kmh = b.v * 3.6;
  const dur = b.durum === "DUR" || b.durum === "BEKLE";
  const glow = b.gece ? 1 : 0.65;

  ctx.save();

  /* ---------- 1) Cam tavan bandı + ön cam yansıması ---------- */
  const tavan = ctx.createLinearGradient(0, 0, 0, h * 0.13);
  tavan.addColorStop(0, "rgba(8,9,13,0.96)");
  tavan.addColorStop(1, "rgba(8,9,13,0)");
  ctx.fillStyle = tavan;
  ctx.fillRect(0, 0, w, h * 0.13);
  // ön camda hafif yansıma şeridi
  const yans = ctx.createLinearGradient(w * 0.15, 0, w * 0.6, h * 0.5);
  yans.addColorStop(0, "rgba(255,255,255,0)");
  yans.addColorStop(0.5, "rgba(255,255,255,0.045)");
  yans.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = yans;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.08); ctx.lineTo(w * 0.32, h * 0.08); ctx.lineTo(w * 0.5, h * 0.62); ctx.lineTo(w * 0.38, h * 0.62);
  ctx.fill();

  /* ---------- 2) A sütunları (sol ve sağ) ---------- */
  ctx.fillStyle = "#0B0C11";
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.1, 0); ctx.lineTo(w * 0.02, h * 0.62); ctx.lineTo(0, h * 0.64);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.9, 0); ctx.lineTo(w * 0.98, h * 0.62); ctx.lineTo(w, h * 0.64);
  ctx.fill();
  // sütun kenarında ince ışık
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(w * 0.1, 0); ctx.lineTo(w * 0.02, h * 0.62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.9, 0); ctx.lineTo(w * 0.98, h * 0.62); ctx.stroke();

  /* ---------- 3) İç dikiz aynası + ön kamera modülü ---------- */
  ctx.fillStyle = "#0E0F15";
  rr(ctx, w * 0.5 - 18, 0, 36, h * 0.05, 6); ctx.fill();
  ctx.fillStyle = "#14151C";
  rr(ctx, w * 0.5 - 120, h * 0.045, 240, 52, 18); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 1.5; ctx.stroke();
  const ayna = ctx.createLinearGradient(0, h * 0.045, 0, h * 0.045 + 52);
  ayna.addColorStop(0, "#3A3D4C"); ayna.addColorStop(1, "#1E2029");
  ctx.fillStyle = ayna;
  rr(ctx, w * 0.5 - 112, h * 0.045 + 6, 224, 40, 13); ctx.fill();
  // kamera lensleri (aynanın arkasındaki ön kamera)
  for (const dx of [-24, 0, 24]) {
    ctx.fillStyle = "#05060A"; ctx.beginPath(); ctx.arc(w * 0.5 + dx, h * 0.03, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(185,255,102,${0.35 + 0.3 * Math.sin(b.t * 3 + dx)})`; ctx.beginPath(); ctx.arc(w * 0.5 + dx, h * 0.03, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  /* ---------- 3b) Ön camda artırılmış gerçeklik (AR) katmanı ---------- */
  // pusula şeridi: aracın yönü (derece) kayan çizgilerle
  {
    const pxDer = 4.2, cxp = w * 0.5, cyp = h * 0.315, gen = 300;
    const der = ((90 - (b.yon * 180) / Math.PI) % 360 + 360) % 360; // pusula: 0° kuzey, saat yönünde
    ctx.save();
    ctx.beginPath(); ctx.rect(cxp - gen / 2, cyp - 14, gen, 34); ctx.clip();
    ctx.strokeStyle = "rgba(185,255,102,0.55)"; ctx.fillStyle = "rgba(185,255,102,0.8)";
    ctx.font = "700 10px 'DM Sans', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    const bas = Math.floor((der - gen / 2 / pxDer) / 5) * 5;
    for (let d = bas; d <= der + gen / 2 / pxDer; d += 5) {
      const x = cxp + (d - der) * pxDer;
      const buyuk = d % 15 === 0;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, cyp); ctx.lineTo(x, cyp + (buyuk ? 9 : 5)); ctx.stroke();
      if (d % 45 === 0) {
        const ad: Record<number, string> = { 0: "K", 45: "KD", 90: "D", 135: "GD", 180: "G", 225: "GB", 270: "B", 315: "KB" };
        ctx.fillText(ad[((d % 360) + 360) % 360] ?? "", x, cyp + 11);
      }
    }
    ctx.restore();
    // orta işaret
    ctx.fillStyle = LIME;
    ctx.beginPath(); ctx.moveTo(cxp, cyp - 2); ctx.lineTo(cxp - 5, cyp - 9); ctx.lineTo(cxp + 5, cyp - 9); ctx.fill();
    ctx.font = "800 10px 'DM Sans', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText(`${Math.round(der)}°`, cxp, cyp - 11);
  }
  // AR çerçeve köşeleri (HUD'un yansıdığı alan)
  {
    const x0 = w * 0.34, x1 = w * 0.66, y0 = h * 0.47, y1 = h * 0.6, L = 16;
    ctx.strokeStyle = "rgba(185,255,102,0.55)"; ctx.lineWidth = 2;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
      ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke();
    }
    // sol: öndeki araç mesafesi · sağ: TTC
    ctx.font = "700 9.5px 'DM Sans', system-ui"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(185,255,102,0.7)"; ctx.textAlign = "left";
    ctx.fillText("ÖNDEKİ", x0 + 10, y0 + 22);
    ctx.textAlign = "right"; ctx.fillText("TTC", x1 - 10, y0 + 22);
    ctx.font = "800 15px 'DM Sans', system-ui";
    ctx.textAlign = "left"; ctx.fillStyle = "#E9FFD0";
    ctx.fillText(b.onMesafe != null ? `${b.onMesafe.toFixed(0)} m` : "—", x0 + 10, y0 + 40);
    ctx.textAlign = "right";
    const tehl = b.ttc != null && b.ttc < 3;
    ctx.fillStyle = tehl ? RED : "#E9FFD0";
    ctx.fillText(b.ttc != null ? `${b.ttc.toFixed(1).replace(".", ",")} s` : "∞", x1 - 10, y0 + 40);
  }

  /* ---------- 4) Ön camda HUD yansıması ---------- */
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = LIME;
  ctx.shadowBlur = 10 * glow;
  ctx.fillStyle = dur ? "rgba(255,107,107,0.9)" : "rgba(185,255,102,0.85)";
  ctx.font = "800 30px 'DM Sans', system-ui";
  ctx.fillText(`${Math.round(kmh)}`, w * 0.5, h * 0.545);
  ctx.font = "700 11px 'DM Sans', system-ui";
  ctx.fillText("KM/SA", w * 0.5, h * 0.578);
  // şerit değiştirme oku
  if (b.seritDegis !== 0) {
    const sx = w * 0.5 + (b.seritDegis > 0 ? -70 : 70);
    const yon = b.seritDegis > 0 ? -1 : 1;
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(185,255,102,0.9)";
    ctx.beginPath(); ctx.moveTo(sx - 16 * yon, h * 0.56); ctx.lineTo(sx + 14 * yon, h * 0.56);
    ctx.lineTo(sx + 4 * yon, h * 0.535); ctx.moveTo(sx + 14 * yon, h * 0.56); ctx.lineTo(sx + 4 * yon, h * 0.585); ctx.stroke();
  }
  if (dur) {
    ctx.font = "800 13px 'DM Sans', system-ui";
    ctx.fillText("● DURUYOR", w * 0.5, h * 0.505);
  }
  ctx.shadowBlur = 0;

  /* ---------- 5) Gösterge paneli (torpido) ---------- */
  const yTop = h * 0.665;
  const pano = ctx.createLinearGradient(0, yTop, 0, h);
  pano.addColorStop(0, "#1A1B23");
  pano.addColorStop(0.18, "#101118");
  pano.addColorStop(1, "#07080C");
  ctx.fillStyle = pano;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.625);
  ctx.bezierCurveTo(w * 0.22, h * 0.66, w * 0.32, yTop, w * 0.5, yTop);
  ctx.bezierCurveTo(w * 0.68, yTop, w * 0.78, h * 0.66, w, h * 0.625);
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
  ctx.fill();
  // ambiyans LED şeridi (panonun üst kenarı boyunca)
  ctx.save();
  ctx.shadowColor = LIME; ctx.shadowBlur = 14 * glow;
  ctx.strokeStyle = `rgba(185,255,102,${0.45 + 0.4 * glow})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.03, h * 0.633 + 10);
  ctx.bezierCurveTo(w * 0.22, h * 0.668 + 10, w * 0.32, yTop + 10, w * 0.5, yTop + 10);
  ctx.bezierCurveTo(w * 0.68, yTop + 10, w * 0.78, h * 0.668 + 10, w * 0.97, h * 0.633 + 10);
  ctx.stroke();
  ctx.restore();
  // LED şeridinde akan ışık (sistem "çalışıyor" hissi)
  {
    const faz = (b.t * 0.35) % 1;
    for (const yonu of [-1, 1]) {
      const px = w * 0.5 + yonu * faz * w * 0.47;
      const g2 = ctx.createRadialGradient(px, yTop + 8, 0, px, yTop + 8, 60);
      g2.addColorStop(0, `rgba(233,255,208,${0.55 * glow})`); g2.addColorStop(1, "rgba(233,255,208,0)");
      ctx.fillStyle = g2; ctx.fillRect(px - 60, yTop - 20, 120, 50);
    }
  }
  // havalandırma ızgarası (ince yatay çizgiler)
  ctx.strokeStyle = "rgba(255,255,255,0.05)"; ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const yy = yTop + 26 + i * 5;
    ctx.beginPath(); ctx.moveTo(w * 0.08, yy + (0.5 - Math.abs(0.5)) * 0); ctx.lineTo(w * 0.36, yy); ctx.stroke();
  }

  /* ---------- 6) Dijital gösterge (direksiyonun arkasında) ---------- */
  const gx = w * 0.5, gy = yTop + 40;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  rr(ctx, gx - 150, gy - 30, 300, 66, 16); ctx.fill();
  ctx.strokeStyle = "rgba(185,255,102,0.25)"; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF"; ctx.font = "800 34px 'DM Sans', system-ui";
  ctx.fillText(`${Math.round(kmh)}`, gx - 132, gy + 2);
  ctx.fillStyle = "#9A9CAA"; ctx.font = "700 10px 'DM Sans', system-ui";
  ctx.fillText("KM/SA", gx - 130, gy + 24);
  // vites
  ctx.font = "800 14px 'DM Sans', system-ui";
  ["P", "R", "N", "D"].forEach((g, i) => { ctx.fillStyle = g === "D" ? LIME : "#4A4C5A"; ctx.fillText(g, gx - 52 + i * 15, gy - 12); });
  // otonom rozeti
  ctx.fillStyle = dur ? RED : LIME;
  rr(ctx, gx - 54, gy + 2, 104, 22, 11); ctx.fill();
  ctx.fillStyle = INK; ctx.font = "800 10.5px 'DM Sans', system-ui"; ctx.textAlign = "center";
  ctx.fillText(`OTONOM · ${b.durum}`, gx - 2, gy + 13.5);
  // hedef hız + ivme çubuğu
  ctx.textAlign = "right"; ctx.fillStyle = "#C9CAD2"; ctx.font = "700 11px 'DM Sans', system-ui";
  ctx.fillText(`hedef ${Math.round(b.hedefKmh)}`, gx + 138, gy - 14);
  const barX = gx + 70, barW = 68, barY = gy + 6;
  ctx.fillStyle = "#2A2C38"; rr(ctx, barX, barY, barW, 8, 4); ctx.fill();
  const oran = Math.max(-1, Math.min(1, b.a / 3));
  ctx.fillStyle = oran >= 0 ? LIME : RED;
  const ox = barX + barW / 2;
  rr(ctx, oran >= 0 ? ox : ox + oran * (barW / 2), barY, Math.abs(oran) * (barW / 2), 8, 4); ctx.fill();
  ctx.fillStyle = "#9A9CAA"; ctx.font = "700 9.5px 'DM Sans', system-ui";
  ctx.fillText(`a = ${b.a.toFixed(1).replace(".", ",")} m/s²`, gx + 138, gy + 26);

  /* ---------- 6b) Sensör durum paneli (göstergenin solunda) ---------- */
  {
    const sw = 236, sx0 = w * 0.5 - 158 - sw, sy0 = yTop + 12, sh = 58;
    ctx.fillStyle = "rgba(0,0,0,0.5)"; rr(ctx, sx0, sy0, sw, sh, 14); ctx.fill();
    ctx.strokeStyle = "rgba(185,255,102,0.22)"; ctx.lineWidth = 1; ctx.stroke();
    const adlar = ["KAMERA", "RADAR", "LİDAR", "GPS"];
    adlar.forEach((ad, i) => {
      const x = sx0 + 12 + (i * (sw - 24)) / 4;
      const nab = 0.5 + 0.5 * Math.sin(b.t * (3 + i) + i);
      ctx.fillStyle = LIME; ctx.shadowColor = LIME; ctx.shadowBlur = 8 * glow;
      ctx.beginPath(); ctx.arc(x + 4, sy0 + 15, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#C9CAD2"; ctx.font = "700 8.5px 'DM Sans', system-ui"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(ad, x + 11, sy0 + 15);
      // canlı sinyal çubukları
      for (let k = 0; k < 5; k++) {
        const hh = 4 + 14 * Math.abs(Math.sin(b.t * (4 + i) + k * 1.3)) * (0.6 + 0.4 * nab);
        ctx.fillStyle = `rgba(185,255,102,${0.35 + 0.1 * k})`;
        ctx.fillRect(x + k * 7, sy0 + 46 - hh, 4, hh);
      }
    });
  }

  /* ---------- 7) Orta dokunmatik ekran ---------- */
  const ex = w * 0.685, ey = h * 0.655, ew = w * 0.285, eh = h * 0.315;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 24;
  ctx.fillStyle = "#06070B"; rr(ctx, ex - 6, ey - 6, ew + 12, eh + 12, 18); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#0F1016"; rr(ctx, ex, ey, ew, eh, 13); ctx.fill();
  ctx.strokeStyle = "rgba(185,255,102,0.35)"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.save();
  rr(ctx, ex, ey, ew, eh, 13); ctx.clip();
  // üst çubuk
  ctx.fillStyle = "#16171F"; ctx.fillRect(ex, ey, ew, 24);
  ctx.fillStyle = LIME; ctx.font = "800 11px 'DM Sans', system-ui"; ctx.textAlign = "left";
  ctx.fillText("∑ DriveX", ex + 12, ey + 13);
  ctx.fillStyle = "#9A9CAA"; ctx.textAlign = "right"; ctx.font = "700 10.5px 'DM Sans', system-ui";
  ctx.fillText(`Şerit ${b.serit + 1}/3 · δ ${((b.tekerAci * 180) / Math.PI).toFixed(1).replace(".", ",")}°`, ex + ew - 12, ey + 13);
  // aracın gördüğü dünya (kuşbakışı): sol bölüm
  const mx = ex + 10, my = ey + 32, mw = ew * 0.52, mh = eh - 42;
  ctx.fillStyle = "#0A0B10"; rr(ctx, mx, my, mw, mh, 9); ctx.fill();
  const olc = mw / (LW * 3 + 3); // piksel / metre (yan)
  const olcY = mh / 70; // ileri 55 m, geri 15 m
  const ox0 = mx + mw / 2, oy0 = my + mh * (55 / 70);
  const egoD = b.egoD;
  // şerit çizgileri
  ctx.save();
  rr(ctx, mx, my, mw, mh, 9); ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1.2; ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -((b.t * b.v * olcY) % 14);
  for (let i = 0; i <= 3; i++) {
    const d = (i - 1.5) * LW;
    const sx = ox0 - (d - egoD) * olc;
    if (i === 0 || i === 3) ctx.setLineDash([]); else ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(sx, my); ctx.lineTo(sx, my + mh); ctx.stroke();
  }
  ctx.setLineDash([]);
  // hedef çizgi (planlanan yol)
  ctx.strokeStyle = "rgba(185,255,102,0.75)"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(ox0, oy0);
  const hedefX = b.seritDegis !== 0 ? ox0 - b.seritDegis * LW * olc : ox0;
  ctx.bezierCurveTo(ox0, oy0 - 40, hedefX, oy0 - 60, hedefX, my + 6); ctx.stroke();
  // nesneler
  for (const n of b.nesneler) {
    if (n.y < -16 || n.y > 56) continue;
    const px = ox0 - n.x * olc, py = oy0 - n.y * olcY;
    if (n.tur === "isik") { ctx.fillStyle = n.L > 0 ? RED : LIME; ctx.fillRect(mx + 4, py - 1.5, mw - 8, 3); continue; }
    const tehlike = n.tur === "yaya" || (Math.abs(n.x) < LW * 0.6 && n.y > 0 && n.y < 18);
    ctx.fillStyle = n.tur === "yaya" ? RED : n.tur === "kus" ? "#FFFFFF" : tehlike ? "#FFC15C" : "#7F8191";
    if (n.tur === "yaya" || n.tur === "kus") { ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); }
    else { rr(ctx, px - (n.W * olc) / 2, py - (n.L * olcY) / 2, n.W * olc, Math.max(6, n.L * olcY), 3); ctx.fill(); }
  }
  // tarama ışını (sensörler sürekli çevreyi tarıyor)
  {
    const a0 = (b.t * 2.4) % (Math.PI * 2);
    const gr = ctx.createRadialGradient(ox0, oy0, 0, ox0, oy0, mh);
    gr.addColorStop(0, "rgba(185,255,102,0.22)"); gr.addColorStop(1, "rgba(185,255,102,0)");
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(ox0, oy0); ctx.arc(ox0, oy0, mh, a0, a0 + 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(185,255,102,0.12)"; ctx.lineWidth = 1;
    for (const r of [mh * 0.25, mh * 0.5, mh * 0.75]) { ctx.beginPath(); ctx.arc(ox0, oy0, r, 0, Math.PI * 2); ctx.stroke(); }
  }
  // ego araç
  ctx.fillStyle = LIME;
  rr(ctx, ox0 - (1.9 * olc) / 2, oy0 - (4.6 * olcY) / 2, 1.9 * olc, 4.6 * olcY, 4); ctx.fill();
  ctx.restore();
  // sağ bölüm: o anki formül
  const fx = mx + mw + 12, fw = ex + ew - fx - 10;
  ctx.textAlign = "left";
  ctx.fillStyle = "#9A9CAA"; ctx.font = "700 9.5px 'DM Sans', system-ui";
  ctx.fillText("ŞU AN ÇALIŞAN MATEMATİK", fx, my + 8);
  ctx.fillStyle = "#FFFFFF"; ctx.font = "800 13px 'DM Sans', system-ui";
  satir(ctx, b.baslik || "Hız tutma", fx, my + 28, fw, 16);
  ctx.fillStyle = LIME; ctx.font = "700 12px 'DM Sans', system-ui";
  satir(ctx, b.formul || "v ← v + a·Δt", fx, my + 72, fw, 16);
  // küçük TTC/hız kutuları
  const kx = fx, ky = ey + eh - 46;
  kutu(ctx, kx, ky, fw / 2 - 4, "HIZ", `${Math.round(kmh)} km/sa`);
  kutu(ctx, kx + fw / 2 + 4, ky, fw / 2 - 4, "İVME", `${b.a.toFixed(1).replace(".", ",")}`);
  ctx.restore();

  /* ---------- 8) Direksiyon (kelebek / "yoke" tipi) ---------- */
  const cx = w * 0.5, cy = h * 0.965, R = h * 0.27;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(b.direksiyon);
  const tutamak = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.9, -R * 0.62);
    ctx.quadraticCurveTo(-R * 1.08, -R * 0.1, -R * 0.92, R * 0.38);
    ctx.quadraticCurveTo(-R * 0.75, R * 0.62, -R * 0.35, R * 0.6);
    ctx.lineTo(R * 0.35, R * 0.6);
    ctx.quadraticCurveTo(R * 0.75, R * 0.62, R * 0.92, R * 0.38);
    ctx.quadraticCurveTo(R * 1.08, -R * 0.1, R * 0.9, -R * 0.62);
  };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  // gövde
  ctx.lineWidth = 34;
  const sg = ctx.createLinearGradient(0, -R, 0, R);
  sg.addColorStop(0, "#2C2E39"); sg.addColorStop(0.5, "#16171E"); sg.addColorStop(1, "#0A0B10");
  ctx.strokeStyle = sg; tutamak(); ctx.stroke();
  // iç kenarda LED çizgisi
  ctx.lineWidth = 2.2; ctx.strokeStyle = LIME; ctx.shadowColor = LIME; ctx.shadowBlur = 10 * glow;
  ctx.save(); ctx.scale(0.9, 0.86); tutamak(); ctx.restore(); ctx.stroke();
  ctx.shadowBlur = 0;
  // tutamak üstlerinde parlak uç
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.18)";
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * R * 0.9, -R * 0.62, 15, Math.PI, 0); ctx.stroke(); }
  // kollar
  ctx.fillStyle = "#14151C";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * R * 0.92, -R * 0.12); ctx.lineTo(sx * R * 0.3, -R * 0.2); ctx.lineTo(sx * R * 0.3, R * 0.2); ctx.lineTo(sx * R * 0.92, R * 0.14); ctx.closePath(); ctx.fill();
    // dokunmatik düğmeler
    for (let k = 0; k < 2; k++) {
      ctx.fillStyle = "#23252F"; rr(ctx, sx * R * 0.62 - 15, -R * 0.12 + k * 22, 30, 16, 6); ctx.fill();
      ctx.fillStyle = k === 0 ? "rgba(185,255,102,0.8)" : "rgba(255,255,255,0.35)";
      ctx.beginPath(); ctx.arc(sx * R * 0.62, -R * 0.12 + 8 + k * 22, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#14151C";
    }
  }
  // göbek: küçük ekran + dönen otonom halkası
  ctx.fillStyle = "#0B0C11"; rr(ctx, -R * 0.32, -R * 0.26, R * 0.64, R * 0.5, 16); ctx.fill();
  ctx.strokeStyle = "rgba(185,255,102,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = LIME; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -2, R * 0.16, b.t * 3, b.t * 3 + 4.2); ctx.stroke();
  ctx.fillStyle = LIME; ctx.font = "800 24px 'DM Sans', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("∑", 0, -1);
  ctx.restore();

  // direksiyon açısı etiketi (direksiyonun solunda)
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(0,0,0,0.5)"; rr(ctx, w * 0.5 - R - 165, h * 0.88, 128, 44, 12); ctx.fill();
  ctx.fillStyle = "#9A9CAA"; ctx.font = "700 9.5px 'DM Sans', system-ui";
  ctx.fillText("DİREKSİYON", w * 0.5 - R - 153, h * 0.88 + 13);
  ctx.fillStyle = "#FFFFFF"; ctx.font = "800 15px 'DM Sans', system-ui";
  ctx.fillText(`${((b.direksiyon * 180) / Math.PI).toFixed(0)}°  (δ×15)`, w * 0.5 - R - 153, h * 0.88 + 31);

  ctx.restore();
}

function satir(ctx: CanvasRenderingContext2D, metin: string, x: number, y: number, maxW: number, lh: number) {
  const kelimeler = metin.split(" ");
  let s = "", yy = y, n = 0;
  for (const k of kelimeler) {
    const dene = s ? s + " " + k : k;
    if (ctx.measureText(dene).width > maxW && s) {
      ctx.fillText(s, x, yy); s = k; yy += lh; n++;
      if (n >= 2) { ctx.fillText(s + " …", x, yy); return; }
    } else s = dene;
  }
  if (s) ctx.fillText(s, x, yy);
}

function kutu(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, ad: string, deger: string) {
  ctx.fillStyle = "#16171F"; ctx.beginPath(); ctx.roundRect(x, y, w, 36, 8); ctx.fill();
  ctx.textAlign = "left"; ctx.fillStyle = "#9A9CAA"; ctx.font = "700 8.5px 'DM Sans', system-ui";
  ctx.fillText(ad, x + 8, y + 11);
  ctx.fillStyle = "#FFFFFF"; ctx.font = "800 13px 'DM Sans', system-ui";
  ctx.fillText(deger, x + 8, y + 26);
}
