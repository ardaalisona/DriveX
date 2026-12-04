import { useRef } from "react";
import { Stage, type DrawFn } from "./Stage";
import { Icon, type IconName } from "./Icons";
import { CountUp, LogoLoop, Magnet, Reveal, SpotlightCard, SplitText } from "./fx";
import { C, lime, white, danger } from "../theme";
import { drawCarTop, label } from "../utils/draw";
import { SUNUCULAR, OKUL, TARIH, basHarf } from "../data/team";
import { Hyperspeed } from "./Hyperspeed";
import { SpecularButton } from "./SpecularButton";

/* ---------- Giriş animasyonu: araba yayaya durur, drone kuşun üstünden geçer ---------- */
function HeroScene() {
  const W = 640, H = 460;
  const st = useRef({ t: 0, carX: -80, v: 150, pedY: 262, ped: "bekle", droneX: W + 60, droneY: 120, birdX: -40, mx: -999, my: -999 });

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    s.t += dt;
    // Nokta ızgarası (React Bits "Dot Grid" gibi: fareye yakın noktalar parlar)
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    for (let y = 16; y < h; y += 24)
      for (let x = 16; x < w; x += 24) {
        const d = Math.hypot(x - s.mx, y - s.my);
        const k = Math.max(0, 1 - d / 140);
        ctx.fillStyle = k > 0 ? lime(0.15 + k * 0.75) : white(0.08);
        ctx.beginPath();
        ctx.arc(x, y, 1.4 + k * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

    // --- yol ---
    const yolY = 300;
    ctx.fillStyle = "#24252F";
    ctx.fillRect(0, yolY - 40, w, 120);
    ctx.fillStyle = white(0.8);
    ctx.fillRect(0, yolY - 40, w, 2);
    ctx.fillRect(0, yolY + 78, w, 2);
    for (let x = 0; x < w; x += 46) ctx.fillRect(x, yolY + 19, 24, 3);
    const gecitX = 400;
    ctx.fillStyle = white(0.2);
    for (let j = 0; j < 6; j++) ctx.fillRect(gecitX - 18, yolY - 36 + j * 20, 36, 10);

    // yaya
    if (s.ped === "bekle" && s.carX > 90) s.ped = "yuru";
    if (s.ped === "yuru") {
      s.pedY += 45 * dt;
      if (s.pedY > 392) s.ped = "gecti";
    }
    const yayaYolda = s.pedY > yolY - 48 && s.pedY < yolY + 86;
    // araba: yaya yoldaysa geçidin önünde dur
    const durX = gecitX - 70;
    let hedefV = 150;
    if (yayaYolda && s.carX < durX + 2) hedefV = Math.sqrt(Math.max(0, 2 * 260 * (durX - s.carX)));
    s.v += Math.max(-420, Math.min(160, (hedefV - s.v) * 4)) * dt;
    s.v = Math.max(0, s.v);
    s.carX += s.v * dt;
    if (s.carX > w + 90) Object.assign(s, { carX: -80, v: 150, pedY: 262, ped: "bekle" });

    // yaya çiz
    const px = gecitX, py = s.pedY;
    const sw = s.ped === "yuru" ? Math.sin(s.t * 9) * 6 : 0;
    ctx.strokeStyle = "#fff";
    ctx.fillStyle = "#fff";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(px, py - 26, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py - 19);
    ctx.lineTo(px, py - 3);
    ctx.lineTo(px - sw, py + 10);
    ctx.moveTo(px, py - 3);
    ctx.lineTo(px + sw, py + 10);
    ctx.moveTo(px - 8, py - 10);
    ctx.lineTo(px, py - 15);
    ctx.lineTo(px + 8, py - 10);
    ctx.stroke();
    if (s.ped !== "gecti") {
      ctx.strokeStyle = C.danger;
      ctx.lineWidth = 2;
      ctx.strokeRect(px - 18, py - 40, 36, 56);
      ctx.fillStyle = C.danger;
      ctx.fillRect(px - 18, py - 58, 86, 18);
      label(ctx, "İnsan %97", px - 13, py - 49, C.bg, 12, "left", 800);
    }
    // araba çiz
    const cy = yolY + 40;
    drawCarTop(ctx, s.carX, cy, 0, 88, 40, C.lime);
    const fren = hedefV < s.v - 5;
    if (fren) {
      ctx.fillStyle = danger(0.9);
      ctx.shadowColor = C.danger;
      ctx.shadowBlur = 18;
      ctx.fillRect(s.carX - 46, cy - 16, 5, 9);
      ctx.fillRect(s.carX - 46, cy + 7, 5, 9);
      ctx.shadowBlur = 0;
    }
    const tag = fren ? "FREN" : s.v < 5 ? "BEKLE" : "GAZ";
    ctx.fillStyle = fren ? C.danger : tag === "BEKLE" ? "#fff" : C.lime;
    ctx.beginPath();
    ctx.roundRect(s.carX - 30, cy - 50, 60, 20, 6);
    ctx.fill();
    label(ctx, tag, s.carX, cy - 40, C.bg, 12, "center", 800);

    // --- drone + kuş ---
    s.droneX -= 85 * dt;
    s.birdX += 55 * dt;
    if (s.droneX < -70) {
      s.droneX = w + 60;
      s.birdX = -40;
    }
    const yakin = Math.abs(s.droneX - s.birdX) < 170;
    const hedefY = yakin ? 62 : 120;
    s.droneY += (hedefY - s.droneY) * Math.min(1, dt * 2.5);
    const by = 125 + Math.sin(s.t * 3) * 4;
    const fl = Math.sin(s.t * 16) * 7;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.birdX - 14, by - 4 - fl);
    ctx.quadraticCurveTo(s.birdX - 6, by - 6, s.birdX, by);
    ctx.quadraticCurveTo(s.birdX + 6, by - 6, s.birdX + 14, by - 4 - fl);
    ctx.stroke();
    if (yakin) {
      ctx.strokeStyle = C.lime;
      ctx.lineWidth = 2;
      ctx.strokeRect(s.birdX - 22, by - 20, 44, 30);
      ctx.fillStyle = C.lime;
      ctx.fillRect(s.birdX - 22, by - 38, 70, 17);
      label(ctx, "Kuş %94", s.birdX - 17, by - 29, C.bg, 12, "left", 800);
    }
    const dx = s.droneX, dy = s.droneY;
    const tilt = (hedefY - s.droneY) * -0.004 - 0.12;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(tilt);
    ctx.fillStyle = "#DADBE0";
    ctx.fillRect(-40, -3, 80, 5);
    ctx.fillStyle = C.lime;
    ctx.beginPath();
    ctx.roundRect(-15, -9, 30, 16, 5);
    ctx.fill();
    const sp = Math.abs(Math.sin(s.t * 40));
    ctx.fillStyle = white(0.35 + 0.4 * sp);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 38, -10, 20 * (0.35 + 0.65 * sp), 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    label(ctx, yakin ? "kaçınma: tırman" : "seyir", dx, dy + 24, yakin ? C.lime : C.muted, 12, "center", 700);
  };

  return (
    <Stage
      width={W}
      height={H}
      draw={draw}
      onMove={(x, y) => Object.assign(st.current, { mx: x, my: y })}
      onLeave={() => Object.assign(st.current, { mx: -999, my: -999 })}
      ariaLabel="Araba yayaya duruyor, drone kuşun üstünden geçiyor"
    />
  );
}

const KARTLAR: { id: string; ust: string; alt: string; mat: string; ton: "gray" | "lime" | "ink"; ikon: IconName }[] = [
  { id: "surus", ust: "Canlı", alt: "sürüş paneli", mat: "olasılık · TTC · a = v²/2d", ton: "gray", ikon: "dash" },
  { id: "surus3d", ust: "3B sürüş", alt: "simülatörü", mat: "IDM · polinom · Pure Pursuit", ton: "lime", ikon: "car" },
  { id: "konum", ust: "Konum:", alt: "neredeyim?", mat: "Kalman filtresi", ton: "ink", ikon: "pin" },
  { id: "ucus", ust: "Canlı", alt: "uçuş paneli", mat: "F = m·a · kaçınma", ton: "ink", ikon: "drone" },
  { id: "direksiyon", ust: "Kontrol:", alt: "PID ile sürüş", mat: "türev · integral", ton: "gray", ikon: "wheel" },
  { id: "ucus3d", ust: "3B uçuş", alt: "simülatörü", mat: "vektörler · T = m·(a + g)", ton: "lime", ikon: "plane" },
];

export function Landing({ go }: { go: (id: string) => void }) {
  return (
    <>
      <section className="hero hero-dark">
        <Hyperspeed className="hero-bg" />
        <div className="hero-shade" />
        <div className="hero-text">
          <div className="chips">
            <span className="chip glass">{OKUL}</span>
            <span className="chip lime">{TARIH}</span>
          </div>
          <h1>
            <SplitText text="Otonom araçlar" />
            <br />
            <span className="grad">matematikle</span> <SplitText text="düşünür." delay={500} />
          </h1>
          <p className="lead">
            Tesla, TOGG, BYD gibi akıllı araçlar ve teslimat dronları her saniye yüzlerce hesap yapar. Bu sitede o hesapları
            formül ezberleyerek değil, <b>canlı simülasyonlarla oynayarak</b> görüyoruz.
          </p>
          <div className="hero-cta">
            <SpecularButton big onClick={() => go("surus")}>Canlı sürüşü izle →</SpecularButton>
            <SpecularButton big onClick={() => go("ucus")}>Canlı uçuşu izle</SpecularButton>
          </div>
          <button className="hero-back" onClick={() => go("giris")}>← Giriş ekranına dön</button>
        </div>
        <SpotlightCard className="hero-visual">
          <span className="chip lime tag">
            <span className="pulse" /> canlı simülasyon
          </span>
          <HeroScene />
        </SpotlightCard>
      </section>

      <LogoLoop items={["Matris", "Konvolüsyon", "Olasılık", "Kalman filtresi", "Graf · A*", "Türev", "İntegral", "PID", "F = m·a", "Dönme matrisi", "Vektörler", "d = c·t / 2"]} />

      <div className="kpis" style={{ marginTop: 26 }}>
        {[
          { n: 4, t: "canlı panel", s: "2 panel + 2 simülatör" },
          { n: 10, t: "uygulamalı ders", s: "her biri bir soru" },
          { n: 15, t: "etkileşimli deney", s: "tarayıcıda canlı" },
          { n: 4, t: "sunucu", s: "kara + hava ekibi" },
        ].map((k, i) => (
          <Reveal key={k.t} delay={i * 90}>
            <div className={"w " + (i === 0 ? "lime" : i === 3 ? "ink" : "")}>
              <div className="w-title">{k.s}</div>
              <div className="kpi"><CountUp to={k.n} /><small>{k.t}</small></div>
            </div>
          </Reveal>
        ))}
      </div>

      <div className="section-title">
        <h2><span className="hl">Dersler</span></h2>
        <p>Her ders aracın sorduğu bir soruyla başlar: önce oynarız, sonra merak eden “Matematiği aç” kutusundan formüle bakar.</p>
      </div>
      <div className="qgrid">
        {KARTLAR.map((k, i) => (
          <Reveal key={k.id} delay={(i % 3) * 90}>
            <SpotlightCard className={"card qcard " + k.ton} onClick={() => go(k.id)}>
              <div>
                <h3>
                  <span className={k.ton === "gray" ? "hl" : "hl-white"}>{k.ust}</span>
                  <br />
                  <span className={k.ton === "gray" ? "hl" : "hl-white"}>{k.alt}</span>
                </h3>
                <div className="math">{k.mat}</div>
              </div>
              <div className="go">
                <span className="circ"><Icon name="arrowR" /></span> Derse git
              </div>
              <span className="big-ico" style={{ color: k.ton === "ink" ? "#B9FF66" : "#191A23" }}>
                <Icon name={k.ikon} size={92} stroke={1.2} />
              </span>
            </SpotlightCard>
          </Reveal>
        ))}
      </div>

      <div className="section-title">
        <h2><span className="hl">Ekip</span></h2>
        <p>Dört kişi, iki araç türü. Her sunucu kendi derslerini canlı deneylerle anlatır.</p>
      </div>
      <div className="team-grid">
        {[
          { ad: SUNUCULAR.kara1, rol: "Kara ekibi", konu: ["Canlı sürüş paneli", "3B sürüş simülatörü", "Görme", "Mesafe", "Konum"], alt: false },
          { ad: SUNUCULAR.kara2, rol: "Kara ekibi", konu: ["Yol bulma", "Direksiyon", "Fren"], alt: false },
          { ad: SUNUCULAR.hava1, rol: "Hava ekibi", konu: ["Canlı uçuş paneli", "3B uçuş simülatörü", "Havada durmak", "Yönelim"], alt: true },
          { ad: SUNUCULAR.hava2, rol: "Hava ekibi", konu: ["Sensör füzyonu", "Rüzgârda rota"], alt: true },
        ].map((p, i) => (
          <Reveal key={p.ad} delay={i * 90}>
            <div className={"card team-card" + (p.alt ? " alt" : "")}>
              <div className="top">
                <div className="ava">{basHarf(p.ad)}</div>
                <div>
                  <h4>{p.ad}</h4>
                  <div className="role">{p.rol}</div>
                </div>
              </div>
              <ul>{p.konu.map((k) => <li key={k}>{k}</li>)}</ul>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal>
        <div className="card ink cta">
          <div>
            <h2>Hazırsanız <span className="hl" style={{ color: "#191A23" }}>başlayalım.</span></h2>
            <p style={{ color: "#c9cad2", margin: "10px 0 0" }}>Klavyedeki → tuşu ile sıradaki sayfaya geçebilirsiniz.</p>
          </div>
          <Magnet>
            <button className="btn big" style={{ background: "#B9FF66" }} onClick={() => go("surus")}>
              Sunuma başla <Icon name="arrowR" />
            </button>
          </Magnet>
        </div>
      </Reveal>
    </>
  );
}
