import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../components/Stage";
import { Btn } from "../components/Controls";
import { MathBox } from "../components/Layout";
import { Tex } from "../components/Tex";
import { View, hex, type V3 } from "./engine";
import { ARABA as SUV, ARABA_KAYNAK } from "./arabaModel";
import { clamp, fmt } from "../utils/math";

/* Sensörler nerede? — dönen 3B araç, sensör noktaları, kapsama alanları, "parçalarına ayır" */

const W = 1100, H = 560;

type Sensor = {
  id: string; ad: string; adet: number; renk: string;
  yer: V3[]; // araç üstündeki yerleri (m): x ileri, y sol, z yukarı
  yon: number[]; // her yerin bakış açısı (derece)
  fov: number; menzil: number; // görüş açısı (derece), menzil (m)
  olcer: string; mat: string; formul: string;
};

const SENSORLER: Sensor[] = [
  { id: "kamera", ad: "Ön kamera", adet: 3, renk: "#B9FF66", yer: [[0.75, 0, 1.2]], yon: [0], fov: 50, menzil: 60, olcer: "Şerit, işaret, ışık, yaya, araç: renk ve şekil görür.", mat: "Matris, konvolüsyon, yapay sinir ağı", formul: String.raw`(I*K)(x,y)=\sum I\cdot K` },
  { id: "yankamera", ad: "Yan ve arka kameralar", adet: 5, renk: "#B9FF66", yer: [[0.6, 0.97, 0.88], [0.6, -0.97, 0.88], [-2.35, 0, 0.95]], yon: [90, -90, 180], fov: 100, menzil: 25, olcer: "Kör noktalar ve geri manevra.", mat: "Perspektif izdüşüm", formul: String.raw`x' = f\cdot \tfrac{x}{z}` },
  { id: "radar", ad: "Ön radar", adet: 1, renk: "#FFFFFF", yer: [[2.45, 0, 0.42]], yon: [0], fov: 30, menzil: 80, olcer: "Öndeki aracın uzaklığı ve hızı; yağmur ve siste de çalışır.", mat: "Trigonometri, Doppler etkisi", formul: String.raw`d = \tfrac{c\,t}{2},\;\; v = \tfrac{f_D\,c}{2 f_0}` },
  { id: "koseradar", ad: "Köşe radarları", adet: 4, renk: "#FFFFFF", yer: [[2.3, 0.82, 0.45], [2.3, -0.82, 0.45], [-2.3, 0.82, 0.5], [-2.3, -0.82, 0.5]], yon: [45, -45, 135, -135], fov: 90, menzil: 30, olcer: "Şerit değiştirirken yandan ve arkadan gelen araç.", mat: "Trigonometri", formul: String.raw`x = d\cos\theta,\; y = d\sin\theta` },
  { id: "lidar", ad: "LiDAR (tavan)", adet: 1, renk: "#B9FF66", yer: [[-0.2, 0, 1.45]], yon: [0], fov: 360, menzil: 45, olcer: "Etrafın 3B nokta bulutu: her yöne lazer atar.", mat: "Küresel → kartezyen koordinat", formul: String.raw`x = d\cos\varphi\cos\theta,\; z = d\sin\varphi` },
  { id: "ultrasonik", ad: "Ultrasonik (park)", adet: 12, renk: "#FFD166", yer: [[2.44, 0.6, 0.45], [2.46, 0.2, 0.45], [2.46, -0.2, 0.45], [2.44, -0.6, 0.45], [-2.42, 0.6, 0.45], [-2.44, 0.2, 0.45], [-2.44, -0.2, 0.45], [-2.42, -0.6, 0.45]], yon: [20, 5, -5, -20, 160, 175, -175, -160], fov: 60, menzil: 5, olcer: "Çok yakın engeller (park ederken).", mat: "Ses hızıyla mesafe", formul: String.raw`d = \tfrac{343\cdot t}{2}` },
  { id: "gps", ad: "GPS anteni", adet: 1, renk: "#FFD166", yer: [[-0.9, 0, 1.3]], yon: [0], fov: 0, menzil: 0, olcer: "Aracın dünya üzerindeki konumu (birkaç metre hatayla).", mat: "Üçgenleme, Kalman filtresi", formul: String.raw`K = \tfrac{P}{P+R}` },
  { id: "imu", ad: "IMU (jiroskop + ivmeölçer)", adet: 1, renk: "#FFD166", yer: [[0, 0, 0.55]], yon: [0], fov: 0, menzil: 0, olcer: "Dönme hızı ve ivme: tünelde bile çalışır.", mat: "İntegral, sensör füzyonu", formul: String.raw`\theta = \int \omega\,dt` },
  { id: "bilgisayar", ad: "Otonom sürüş bilgisayarı", adet: 1, renk: "#FF6B6B", yer: [[-1.5, 0, 0.7]], yon: [0], fov: 0, menzil: 0, olcer: "Bütün sensörleri birleştirir, karar verir: gaz, fren, direksiyon.", mat: "Hepsi: olasılık, kontrol, optimizasyon", formul: String.raw`\text{karar} = f(\text{sensörler})` },
];

export function SensorCar3D() {
  const [sec, setSec] = useState<string>("lidar");
  const [hepsi, setHepsi] = useState(false);
  const [ayir, setAyir] = useState(false);
  const [don, setDon] = useState(true);
  const st = useRef({ yaw: 0.8, pitch: 0.42, dist: 11, ayir: 0, drag: false, lx: 0, ly: 0, t: 0 });
  const view = useRef(new View(W, H, 50));

  const draw: DrawFn = (ctx, w, h, dt) => {
    const s = st.current;
    s.t += dt;
    if (don && !s.drag) s.yaw += dt * 0.25;
    s.ayir += ((ayir ? 1 : 0) - s.ayir) * Math.min(1, dt * 3);
    const v = view.current;
    v.fogRGB = hex("#191A23");
    v.fogStart = 40;
    v.fogEnd = 120;
    const cp: V3 = [Math.cos(s.yaw) * Math.cos(s.pitch) * s.dist, Math.sin(s.yaw) * Math.cos(s.pitch) * s.dist, 0.6 + Math.sin(s.pitch) * s.dist];
    v.look(cp, [0, 0, 0.7 + s.ayir * 0.6]);
    ctx.fillStyle = "#191A23";
    ctx.fillRect(0, 0, w, h);
    // zemin ızgarası
    for (let i = -12; i <= 12; i += 1.5) {
      v.line(ctx, [i, -12, 0], [i, 12, 0], "rgba(255,255,255,0.06)", 1);
      v.line(ctx, [-12, i, 0], [12, i, 0], "rgba(255,255,255,0.06)", 1);
    }
    // kapsama alanları (zemin üstü kamalar)
    const goster = SENSORLER.filter((x) => (hepsi || x.id === sec) && x.menzil > 0);
    for (const sn of goster) {
      sn.yer.forEach((p, i) => {
        const R = Math.min(sn.menzil, 12) * (sn.menzil > 12 ? 1 : 1);
        const yon = (sn.yon[i] * Math.PI) / 180;
        const yari = (Math.min(sn.fov, 359.9) * Math.PI) / 360;
        const n = sn.fov >= 360 ? 48 : 18;
        const pts: V3[] = sn.fov >= 360 ? [] : [[p[0], p[1], 0.03]];
        for (let k = 0; k <= n; k++) {
          const a = yon - yari + (2 * yari * k) / n;
          pts.push([p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, 0.03]);
        }
        const sc = pts.map((q) => v.screen(q));
        if (sc.some((q) => !q)) return;
        ctx.fillStyle = sn.renk === "#FFFFFF" ? "rgba(255,255,255,0.10)" : sn.renk === "#FFD166" ? "rgba(255,209,102,0.16)" : "rgba(185,255,102,0.13)";
        ctx.strokeStyle = sn.renk;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        sc.forEach((q, j) => (j ? ctx.lineTo(q![0], q![1]) : ctx.moveTo(q![0], q![1])));
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
        // LiDAR için dönen ışın, radar için dalga
        if (sn.id === "lidar") {
          const a = s.t * 2.5;
          v.line(ctx, [p[0], p[1], p[2]], [p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, 0.05], "rgba(185,255,102,0.8)", 2);
        }
        if (sn.id === "radar" || sn.id === "koseradar") {
          const f = (s.t * 0.8) % 1;
          let prev: V3 | null = null;
          for (let k = 0; k <= 10; k++) {
            const a = yon - yari + (2 * yari * k) / 10;
            const q: V3 = [p[0] + Math.cos(a) * R * f, p[1] + Math.sin(a) * R * f, 0.05];
            if (prev) v.line(ctx, prev, q, `rgba(255,255,255,${0.8 * (1 - f)})`, 2);
            prev = q;
          }
        }
      });
    }
    // araç
    const az = s.ayir;
    if (SUV) v.addMesh(SUV, 0, 0, 0, 0, { parlak: 2.6, ayir: az });
    else {
      v.addBox(0, 0, 0.25 - az * 0.25, 4.6, 1.9, 0.75, 0, hex("#5A5C6E"), { top: hex("#8A8C99") });
      v.addBox(-0.3, 0, 1.0 + az * 0.9, 2.4, 1.65, 0.6, 0, hex("#3A3C4C"), { top: hex("#8A8C99") });
      for (const [wx, wy] of [[1.45, 0.85], [1.45, -0.85], [-1.45, 0.85], [-1.45, -0.85]]) v.addBox(wx, wy, 0 - az * 0.35, 0.7, 0.25, 0.7, 0, hex("#191A23"));
    }
    v.flush(ctx);
    // sensör noktaları + etiketler
    const zKay = (z: number) => (z > 1.25 ? az * 1.4 : z > 0.75 ? az * 0.7 : z < 0.45 ? -az * 0.25 : 0);
    const etiketler: { x: number; y: number; ad: string; on: boolean }[] = [];
    for (const sn of SENSORLER) {
      const on = sn.id === sec || hepsi;
      sn.yer.forEach((p, i) => {
        const sp = v.screen([p[0], p[1], p[2] + zKay(p[2])]);
        if (!sp) return;
        const r = sn.id === sec ? 8 : 5.5;
        ctx.fillStyle = sn.renk;
        ctx.shadowColor = sn.renk;
        ctx.shadowBlur = sn.id === sec ? 18 : 8;
        ctx.beginPath();
        ctx.arc(sp[0], sp[1], r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#191A23";
        ctx.lineWidth = 2;
        ctx.stroke();
        if (i === 0 && (on || !hepsi)) etiketler.push({ x: sp[0], y: sp[1], ad: sn.ad, on: sn.id === sec });
      });
    }
    // etiketleri sağa/sola çek (patlatılmış çizim gibi)
    etiketler.sort((a, b) => a.y - b.y);
    const solY: number[] = [], sagY: number[] = [];
    for (const e of etiketler) {
      const sag = e.x > w / 2;
      const kolon = sag ? sagY : solY;
      let y = clamp(e.y - 30, 24, h - 24);
      for (const yy of kolon) if (Math.abs(yy - y) < 26) y = yy + 26;
      kolon.push(y);
      const lx = sag ? w - 210 : 210;
      ctx.strokeStyle = e.on ? "rgba(185,255,102,0.9)" : "rgba(255,255,255,0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(sag ? lx - 10 : lx + 10, y);
      ctx.lineTo(lx, y);
      ctx.stroke();
      ctx.font = `${e.on ? 800 : 600} 13px 'DM Sans', system-ui`;
      ctx.fillStyle = e.on ? "#B9FF66" : "#DADBE0";
      ctx.textAlign = sag ? "left" : "right";
      ctx.textBaseline = "middle";
      ctx.fillText(e.ad, sag ? lx + 4 : lx - 4, y);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "#8A8C99";
    ctx.font = "600 12px 'DM Sans', system-ui";
    ctx.fillText("Sürükle: aracın etrafında dön · Tekerlek: yakınlaş", 14, h - 14);
  };

  const S = SENSORLER.find((x) => x.id === sec)!;
  return (
    <>
      <div className="demo-grid" style={{ gridTemplateColumns: "minmax(0,1fr) 330px" }}>
        <div>
          <div
            onWheel={(e) => { st.current.dist = clamp(st.current.dist + e.deltaY * 0.01, 6, 22); }}
          >
            <Stage
              width={W}
              height={H}
              draw={draw}
              drag
              cursor="grab"
              onDown={(x, y) => Object.assign(st.current, { drag: true, lx: x, ly: y })}
              onMove={(x, y, p) => {
                const s = st.current;
                if (!p) return;
                s.yaw -= (x - s.lx) * 0.008;
                s.pitch = clamp(s.pitch + (y - s.ly) * 0.005, 0.08, 1.35);
                s.lx = x;
                s.ly = y;
              }}
              onUp={() => (st.current.drag = false)}
            />
          </div>
          <div className="btnrow" style={{ marginTop: 12 }}>
            <Btn on={ayir} onClick={() => setAyir(!ayir)}>{ayir ? "Birleştir" : "Parçalarına ayır"}</Btn>
            <Btn on={hepsi} onClick={() => setHepsi(!hepsi)}>Tüm kapsama alanları</Btn>
            <Btn on={don} onClick={() => setDon(!don)}>Kendi kendine dön</Btn>
          </div>
          <p className="note" style={{ margin: "8px 0 0" }}>
            3B model: <a href={ARABA_KAYNAK.url} target="_blank" rel="noreferrer">“{ARABA_KAYNAK.ad}”</a>, {ARABA_KAYNAK.yazar} · {ARABA_KAYNAK.lisans} · sadeleştirilip yeniden renklendirildi
          </p>
        </div>
        <div className="controls">
          <div className="ctl-title">Sensör seç</div>
          <div className="seg">
            {SENSORLER.map((x) => (
              <button key={x.id} className={"btn" + (sec === x.id ? " on" : "")} onClick={() => { setSec(x.id); setHepsi(false); }} style={{ fontSize: 13, padding: "7px 10px" }}>
                {x.ad}
              </button>
            ))}
          </div>
          <div className="card gray" style={{ padding: 16, boxShadow: "0 4px 0 #191A23" }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", color: "#6B6D7A", textTransform: "uppercase" }}>{S.adet} adet · {S.menzil ? `${S.menzil > 50 ? "~" : ""}${S.menzil} m+ menzil` : "araç içinde"}</div>
            <h3 style={{ fontSize: 22, margin: "6px 0 8px" }}>{S.ad}</h3>
            <p style={{ margin: "0 0 10px", fontSize: 15 }}><b>Ne ölçer?</b> {S.olcer}</p>
            <p style={{ margin: "0 0 8px", fontSize: 15 }}><b>Matematik:</b> {S.mat}</p>
            <div style={{ background: "#B9FF66", border: "1px solid #191A23", borderRadius: 12, padding: "8px 10px" }}>
              <Tex>{S.formul}</Tex>
            </div>
          </div>
          <p className="note" style={{ marginTop: 0 }}>Adet ve menziller tipik/örnek değerlerdir; araçtan araca değişir. Çizimde menziller ölçekli değil, kısaltıldı.</p>
        </div>
      </div>
      <MathBox sub="Sensörler neden birlikte kullanılır?">
        <p>Hiçbir sensör tek başına yetmez. <b>Kamera</b> rengi ve şekli görür ama mesafeyi zor ölçer. <b>Radar</b> mesafe ve hızı çok iyi ölçer ama şekli göremez. <b>LiDAR</b> 3B şekli çok iyi çıkarır. Bilgisayar bunların hepsini <b>olasılıkla birleştirir</b> (sensör füzyonu):</p>
        <Tex block>{String.raw`\hat{x} = \frac{\sigma_2^2\,x_1 + \sigma_1^2\,x_2}{\sigma_1^2 + \sigma_2^2} \qquad (\text{hatası küçük olan sensöre daha çok güven})`}</Tex>
        <p>Örnek: kamera öndeki aracı {fmt(31, 0)} m (±3 m), radar {fmt(29.4, 1)} m (±0,3 m) diyor. Ağırlıklı ortalama radara çok daha yakın çıkar, çünkü radarın hatası daha küçük.</p>
      </MathBox>
    </>
  );
}
