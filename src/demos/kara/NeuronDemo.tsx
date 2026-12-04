import { useState } from "react";
import { Btn, Slider } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { fmt } from "../../utils/math";

const FEATS = [
  { ad: "Boy / en oranı", soru: "Uzun ve ince mi?", w: 2.0 },
  { ad: "Hareket", soru: "Yürüme hızında ilerliyor mu?", w: 3.0 },
  { ad: "Uzuv deseni", soru: "Kol-bacak sallanıyor mu?", w: 2.5 },
];
const BIAS = -4;
const PRESETS: { ad: string; x: number[] }[] = [
  { ad: "Yaya", x: [0.9, 0.7, 0.9] },
  { ad: "Bisikletli", x: [0.6, 0.9, 0.5] },
  { ad: "Direk", x: [1, 0, 0] },
  { ad: "Çöp kutusu", x: [0.4, 0, 0] },
];

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export function NeuronDemo() {
  const [x, setX] = useState<number[]>([0.9, 0.7, 0.9]);
  const z = FEATS.reduce((s, f, i) => s + f.w * x[i], BIAS);
  const p = sigmoid(z);
  const yaya = p >= 0.5;

  // sigmoid grafiği
  const gx0 = 520, gx1 = 740, gy0 = 60, gy1 = 220;
  const gx = (zz: number) => gx0 + ((zz + 6) / 12) * (gx1 - gx0);
  const gy = (pp: number) => gy1 - pp * (gy1 - gy0);
  let path = "";
  for (let zz = -6; zz <= 6.001; zz += 0.25) path += (path ? "L" : "M") + gx(zz).toFixed(1) + "," + gy(sigmoid(zz)).toFixed(1);
  const zc = Math.max(-6, Math.min(6, z));

  return (
    <>
    <div className="demo-grid">
      <div>
        <div className="svgwrap">
          <svg viewBox="0 0 760 280" role="img" aria-label="Tek nöron diyagramı">
            <rect x="0" y="0" width="760" height="280" rx="14" fill="#191A23" />
            {FEATS.map((f, i) => {
              const y = 60 + i * 80;
              const katki = f.w * x[i];
              return (
                <g key={f.ad}>
                  <line x1="236" y1={y} x2="380" y2="140" stroke="#B9FF66" strokeOpacity={0.25 + 0.75 * (katki / 3)} strokeWidth={1.5 + katki * 2.2} />
                  <text x={308} y={(y + 140) / 2 - 8} fill="#B9FF66" fontSize="13" textAnchor="middle">
                    ×{fmt(f.w, 1)}
                  </text>
                  <circle cx="210" cy={y} r="26" fill="#22232E" stroke="#B9FF66" strokeWidth="1.5" />
                  <circle cx="210" cy={y} r={26 * x[i]} fill="#B9FF66" fillOpacity="0.35" />
                  <text x="210" y={y + 5} fill="#FFFFFF" fontSize="14" fontWeight="700" textAnchor="middle">
                    {fmt(x[i], 2)}
                  </text>
                  <text x="172" y={y - 4} fill="#FFFFFF" fontSize="14" textAnchor="end">{f.ad}</text>
                  <text x="172" y={y + 14} fill="#8A8C99" fontSize="11.5" textAnchor="end">{f.soru}</text>
                </g>
              );
            })}
            <line x1="380" y1="250" x2="400" y2="180" stroke="#8A8C99" strokeDasharray="4 4" />
            <text x="380" y="266" fill="#8A8C99" fontSize="13" textAnchor="middle">sabit b = −4</text>
            <circle cx="410" cy="140" r="46" fill="#22232E" stroke="#B9FF66" strokeWidth="2.5" />
            <text x="410" y="132" fill="#FFFFFF" fontSize="24" textAnchor="middle">Σ</text>
            <text x="410" y="158" fill="#B9FF66" fontSize="15" fontWeight="700" textAnchor="middle">z = {fmt(z, 2)}</text>
            <line x1="458" y1="140" x2="508" y2="140" stroke="#8A8C99" strokeWidth="2" markerEnd="url(#ok)" />
            <defs>
              <marker id="ok" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 z" fill="#8A8C99" />
              </marker>
            </defs>
            {/* sigmoid */}
            <line x1={gx0} y1={gy(0.5)} x2={gx1} y2={gy(0.5)} stroke="#33354A" strokeDasharray="4 4" />
            <line x1={gx(0)} y1={gy0} x2={gx(0)} y2={gy1} stroke="#33354A" />
            <line x1={gx0} y1={gy1} x2={gx1} y2={gy1} stroke="#3A3C4C" />
            <path d={path} fill="none" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx={gx(zc)} cy={gy(sigmoid(zc))} r="7" fill={yaya ? "#FF6B6B" : "#B9FF66"} />
            <text x={gx0} y={gy0 - 14} fill="#8A8C99" fontSize="12">σ(z): sıkıştırma fonksiyonu</text>
            <text x={gx1} y={gy(0.5) - 6} fill="#8A8C99" fontSize="11" textAnchor="end">eşik 0,5</text>
            <text x={(gx0 + gx1) / 2} y="252" fill={yaya ? "#FF6B6B" : "#B9FF66"} fontSize="19" fontWeight="750" textAnchor="middle">
              {yaya ? `YAYA (%${fmt(p * 100, 0)}) → frene hazırlan` : `Yaya değil (%${fmt(p * 100, 0)})`}
            </text>
          </svg>
        </div>
        <div className="readout" style={{ marginTop: 12 }}>
          z = {FEATS.map((f, i) => `${fmt(f.w, 1)}·${fmt(x[i], 2)}`).join(" + ")} − 4 = <b className="live">{fmt(z, 2)}</b>
          &nbsp;&nbsp;→&nbsp;&nbsp; σ(z) = <b className="live">{fmt(p, 2)}</b>
        </div>
      </div>
      <div className="controls">
        <div className="ctl-title">Hazır örnekler</div>
        <div className="btnrow">
          {PRESETS.map((pr) => (
            <Btn key={pr.ad} onClick={() => setX(pr.x)}>{pr.ad}</Btn>
          ))}
        </div>
        {FEATS.map((f, i) => (
          <Slider
            key={f.ad}
            label={f.ad}
            value={x[i]}
            min={0}
            max={1}
            step={0.01}
            digits={2}
            onChange={(v) => setX(x.map((old, k) => (k === i ? v : old)))}
          />
        ))}
        <p className="note">Dikkat: "Direk" de uzun ve incedir ama hareket etmez. Ağ <b>tek bir özelliğe</b> değil, hepsinin <b>ağırlıklı toplamına</b> bakar.</p>
      </div>
    </div>
    <MathBox>
      <Tex block>{String.raw`z = w_1x_1 + w_2x_2 + w_3x_3 + b`}</Tex>
      <Tex block>{String.raw`\sigma(z) = \frac{1}{1+e^{-z}} \quad (0 \text{ ile } 1 \text{ arası})`}</Tex>
      <p><b>w</b> (ağırlık): o özellik ne kadar önemli? <b>b</b> (sapma): karar eşiğini kaydırır.</p>
      <p>Gerçek ağlarda milyonlarca nöron katman katman bağlanır. Ağırlıklar elle verilmez, binlerce etiketli fotoğraftan <b>türev</b> (gradyan inişi) kullanılarak öğrenilir.</p>
    </MathBox>
    </>
  );
}
