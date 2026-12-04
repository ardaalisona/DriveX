import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Slider } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { label } from "../../utils/draw";
import { fmt, rad } from "../../utils/math";

type V3 = [number, number, number];
type M3 = [V3, V3, V3];

const mul = (A: M3, B: M3): M3 =>
  [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j])) as M3;
const apply = (M: M3, v: V3): V3 => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const Rx = (a: number): M3 => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const Ry = (a: number): M3 => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const Rz = (a: number): M3 => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];

/** Euler açılarından dönme matrisi: R = Rz(yaw) · Ry(pitch) · Rx(roll) */
export const rotation = (roll: number, pitch: number, yaw: number) => mul(Rz(yaw), mul(Ry(pitch), Rx(roll)));

export function AttitudeDemo() {
  const [roll, setRoll] = useState(15);
  const [pitch, setPitch] = useState(20);
  const [yaw, setYaw] = useState(30);
  const view = useRef({ yaw: -0.6, drag: false, lastX: 0 });

  const R = rotation(rad(roll), rad(pitch), rad(yaw));
  const thrust = apply(R, [0, 0, 1]);
  const gimbal = Math.abs(Math.abs(pitch) - 90) < 3;

  const draw: DrawFn = (ctx, w, h) => {
    const vy = view.current.yaw;
    const el = 0.42;
    // kamera: dünyayı döndür → eğ → perspektif
    const proj = (p: V3): [number, number, number] => {
      const x1 = p[0] * Math.cos(vy) - p[1] * Math.sin(vy);
      const y1 = p[0] * Math.sin(vy) + p[1] * Math.cos(vy);
      const z1 = p[2];
      const yy = y1 * Math.cos(el) - z1 * Math.sin(el);
      const zz = y1 * Math.sin(el) + z1 * Math.cos(el);
      const depth = 6 + yy;
      const f = 520 / depth;
      return [w / 2 + x1 * f, h / 2 + 30 - zz * f, depth];
    };
    const line = (a: V3, b: V3, color: string, width = 2, dash: number[] = []) => {
      const A = proj(a), B = proj(b);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    // zemin ızgarası
    const gz = -1.3;
    for (let i = -3; i <= 3; i++) {
      line([i * 0.6, -1.8, gz], [i * 0.6, 1.8, gz], "#2B2D3A", 1);
      line([-1.8, i * 0.6, gz], [1.8, i * 0.6, gz], "#2B2D3A", 1);
    }
    // dünya eksenleri
    const axes: [V3, string, string][] = [
      [[1.6, 0, 0], "#FF6B6B", "x (ileri)"],
      [[0, 1.6, 0], "#B9FF66", "y (sol)"],
      [[0, 0, 1.6], "#FFFFFF", "z (yukarı)"],
    ];
    for (const [v, col, nm] of axes) {
      line([0, 0, 0], v, col + "55", 1.5, [4, 4]);
      const P = proj(v);
      label(ctx, nm, P[0] + 4, P[1], col + "aa", 12);
    }
    // drone parçaları (gövde koordinatında) → R ile döndür
    const s = 0.75;
    const rotors: { p: V3; front: boolean }[] = [
      { p: [s, s, 0], front: true },
      { p: [s, -s, 0], front: true },
      { p: [-s, s, 0], front: false },
      { p: [-s, -s, 0], front: false },
    ];
    const W = (p: V3) => apply(R, p);
    // itki vektörü ve yere izdüşümü
    const T = W([0, 0, 1.3]);
    line([T[0], T[1], gz], [0, 0, gz], "rgba(255,255,255,0.5)", 2, [5, 5]);
    if (Math.hypot(T[0], T[1]) > 0.08) {
      const P = proj([T[0], T[1], gz]);
      label(ctx, "drone bu yöne kayar", P[0] + 6, P[1] + 12, C.warn, 12);
    }
    // gövde kolları (önce arkadakiler)
    const sorted = [...rotors].sort((a, b) => proj(W(b.p))[2] - proj(W(a.p))[2]);
    for (const r of sorted) {
      const P = W(r.p);
      line([0, 0, 0], P, "#DADBE0", 5);
      // pervane çemberi
      ctx.strokeStyle = r.front ? C.kara : "#8A8C99";
      ctx.fillStyle = r.front ? "rgba(185,255,102,0.18)" : "rgba(139,151,173,0.15)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const q = W([r.p[0] + 0.32 * Math.cos(a), r.p[1] + 0.32 * Math.sin(a), 0.05]);
        const Q = proj(q);
        if (k) ctx.lineTo(Q[0], Q[1]);
        else ctx.moveTo(Q[0], Q[1]);
      }
      ctx.fill();
      ctx.stroke();
    }
    const c0 = proj([0, 0, 0]);
    ctx.fillStyle = C.hava;
    ctx.beginPath();
    ctx.arc(c0[0], c0[1], 10, 0, Math.PI * 2);
    ctx.fill();
    // gövde eksenleri
    line([0, 0, 0], W([1.1, 0, 0]), "#FF6B6B", 3);
    line([0, 0, 0], T, C.good, 4);
    const tp = proj(T);
    label(ctx, "itki", tp[0] + 8, tp[1], C.good, 13, "left", 700);
    label(ctx, "Sürükle: kamerayı döndür", 12, h - 14, C.muted, 12);
    label(ctx, "yeşil pervaneler = ön", w - 12, h - 14, C.kara, 12, "right");
  };

  const cell = (v: number) => fmt(v, 2);
  const mat = String.raw`R = \begin{bmatrix} ${R.map((r) => r.map(cell).join(" & ")).join(String.raw` \\ `)} \end{bmatrix}`.replace(/−/g, "-").replace(/,/g, "{,}");

  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage
          width={760}
          height={420}
          draw={draw}
          drag
          cursor="grab"
          onDown={(x) => {
            view.current.drag = true;
            view.current.lastX = x;
          }}
          onMove={(x, _y, pressed) => {
            if (!pressed) return;
            view.current.yaw -= (x - view.current.lastX) * 0.01;
            view.current.lastX = x;
          }}
        />
        <div className="readout" style={{ marginTop: 12 }}>
          <Tex>{mat}</Tex>
          &nbsp;&nbsp; → itki yönü (3. sütun) = ({fmt(thrust[0], 2)}; {fmt(thrust[1], 2)}; {fmt(thrust[2], 2)})
        </div>
      </div>
      <div className="controls">
        <Slider label="Roll φ (yana yatma)" value={roll} min={-60} max={60} unit="°" onChange={setRoll} />
        <Slider label="Pitch θ (öne-arkaya eğilme)" value={pitch} min={-90} max={90} unit="°" onChange={setPitch} />
        <Slider label="Yaw ψ (kendi etrafında dönme)" value={yaw} min={-180} max={180} unit="°" onChange={setYaw} />
        <div className="btnrow">
          <Btn
            onClick={() => {
              setRoll(0);
              setPitch(0);
              setYaw(0);
            }}
          >
            ↺ Düz
          </Btn>
          <Btn
            onClick={() => {
              setPitch(90);
              setRoll(30);
            }}
          >
            Gimbal kilidi
          </Btn>
        </div>
        {gimbal && (
          <div className="readout warn">
            <b>Gimbal kilidi!</b> θ = 90°'de roll ve yaw sürgülerini oynat: ikisi de aynı dönüşü yapıyor. Bir serbestlik
            kayboldu. Bu yüzden uçuş yazılımları <b>quaternion</b> (dördey) kullanır.
          </div>
        )}
      </div>
    </div>
    <MathBox>
      <p>Drone'un yönü 3 açıyla anlatılır. Her açı bir <b>dönme matrisidir</b>, üçü çarpılır:</p>
      <Tex block>{String.raw`R = R_z(\psi)\,R_y(\theta)\,R_x(\varphi)`}</Tex>
      <Tex block>{String.raw`R_x(\varphi) = \begin{bmatrix}1&0&0\\0&\cos\varphi&-\sin\varphi\\0&\sin\varphi&\cos\varphi\end{bmatrix}`}</Tex>
      <p>Gövdedeki her nokta <Tex>{String.raw`\vec p_{dunya} = R\,\vec p_{govde}`}</Tex> ile dünyaya taşınır.</p>
      <p>Önemli ipucu: matrisin <b>3. sütunu</b> = itkinin yönü. Drone eğilince itki de eğilir ve yatay bileşeni drone'u o yöne iter.</p>
      <p className="note">Matris çarpımında sıra önemlidir: önce yaw sonra pitch, önce pitch sonra yaw ile aynı sonucu vermez.</p>
    </MathBox>
    </>
  );
}
