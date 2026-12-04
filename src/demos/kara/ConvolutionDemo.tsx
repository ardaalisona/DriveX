import { useMemo, useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Seg } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { label } from "../../utils/draw";
import { fmt } from "../../utils/math";

// Küçük "kamera görüntüsü": 24 x 16 piksel, her piksel 0 (siyah) – 9 (beyaz) arası bir sayı
const W = 24;
const H = 16;
const CELL = 14;
const LX = 24; // sol resmin başladığı x
const RX = 400; // sağ resmin başladığı x
const TOP = 44;

type KKey = "dikey" | "yatay" | "tum" | "bulanik" | "keskin";
const KERNELS: Record<KKey, { ad: string; k: number[][]; bol: number; kenar: boolean; not: string }> = {
  dikey: {
    ad: "Dikey kenar",
    k: [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]],
    bol: 1,
    kenar: true,
    not: "Soldan sağa parlaklık değişimini yakalar: insan gövdesi, direk gibi dik çizgiler.",
  },
  yatay: {
    ad: "Yatay kenar",
    k: [[-1, -2, -1], [0, 0, 0], [1, 2, 1]],
    bol: 1,
    kenar: true,
    not: "Yukarıdan aşağıya değişimi yakalar: şerit çizgileri, ufuk, kaldırım.",
  },
  tum: {
    ad: "Tüm kenarlar",
    k: [[-1, -1, -1], [-1, 8, -1], [-1, -1, -1]],
    bol: 1,
    kenar: true,
    not: "Her yöndeki değişimi yakalar: nesnelerin dış hatları ortaya çıkar.",
  },
  bulanik: {
    ad: "Bulanıklaştır",
    k: [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
    bol: 9,
    kenar: false,
    not: "9 komşunun ortalamasını alır: kameradaki gürültüyü (karıncalanmayı) azaltır.",
  },
  keskin: {
    ad: "Keskinleştir",
    k: [[0, -1, 0], [-1, 5, -1], [0, -1, 0]],
    bol: 1,
    kenar: false,
    not: "Ortadaki pikseli güçlendirip komşuları çıkarır: detaylar belirginleşir.",
  },
};

function makeImage(): number[][] {
  const img = Array.from({ length: H }, (_, y) => Array.from({ length: W }, () => (y < 6 ? 7 : y === 6 ? 4 : 2)));
  const set = (x: number, y: number, v: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) img[y][x] = v;
  };
  // bina + pencereler
  for (let y = 1; y <= 5; y++) for (let x = 15; x <= 20; x++) set(x, y, 3);
  [[16, 2], [18, 2], [16, 4], [18, 4]].forEach(([x, y]) => set(x, y, 6));
  // kesikli şerit çizgisi
  for (let x = 0; x < W; x++) if (x % 4 < 2) set(x, 13, 8);
  // yaya (açık renk mont)
  set(5, 7, 9);
  for (let y = 8; y <= 10; y++) for (let x = 4; x <= 6; x++) set(x, y, 9);
  [[4, 11], [6, 11], [4, 12], [6, 12]].forEach(([x, y]) => set(x, y, 9));
  // araba
  for (let x = 13; x <= 17; x++) set(x, 8, 5);
  for (let y = 9; y <= 11; y++) for (let x = 11; x <= 19; x++) set(x, y, 5);
  set(14, 8, 8);
  set(16, 8, 8);
  [[12, 12], [13, 12], [17, 12], [18, 12]].forEach(([x, y]) => set(x, y, 0));
  return img;
}

const px = (img: number[][], x: number, y: number) =>
  img[Math.min(H - 1, Math.max(0, y))][Math.min(W - 1, Math.max(0, x))];

function convolve(img: number[][], k: number[][], bol: number) {
  return img.map((row, y) =>
    row.map((_, x) => {
      let s = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += px(img, x + i, y + j) * k[j + 1][i + 1];
      return s / bol;
    }),
  );
}

export function ConvolutionDemo() {
  const img = useMemo(makeImage, []);
  const [kk, setKk] = useState<KKey>("dikey");
  const [cell, setCell] = useState<[number, number]>([6, 9]);
  const [nums, setNums] = useState(false);
  const [scan, setScan] = useState(false);
  const [hiz, setHiz] = useState(12); // saniyede kaç kare taransın
  const scanRef = useRef({ acc: 0, idx: 0 });
  const K = KERNELS[kk];
  const out = useMemo(() => convolve(img, K.k, K.bol), [img, K]);
  const maxAbs = useMemo(() => Math.max(1, ...out.flat().map(Math.abs)), [out]);

  const draw: DrawFn = (ctx, w, h, dt) => {
    // TARAMA: filtre sırayla her kareye gider, sonucu hesaplar ve sağ resme o kareyi boyar
    if (scan) {
      const s = scanRef.current;
      s.acc += dt;
      let moved = false;
      while (s.acc >= 1 / hiz) {
        s.acc -= 1 / hiz;
        s.idx++;
        moved = true;
      }
      if (s.idx >= W * H) setScan(false);
      else if (moved) setCell([s.idx % W, Math.floor(s.idx / W)]);
    }
    const doluSon = scan ? scanRef.current.idx : W * H; // bu sıraya kadar olan kareler hesaplandı
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    label(ctx, "Kameranın gördüğü (aslında sayılar)", LX, 22, C.text, 15, "left", 600);
    label(ctx, `Filtre sonrası: ${K.ad}`, RX, 22, C.kara, 15, "left", 600);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = img[y][x];
        const g = Math.round(18 + (v / 9) * 220);
        ctx.fillStyle = `rgb(${g},${g},${g + 6})`;
        ctx.fillRect(LX + x * CELL, TOP + y * CELL, CELL - 1, CELL - 1);
        if (nums) label(ctx, String(v), LX + x * CELL + CELL / 2 - 0.5, TOP + y * CELL + CELL / 2, v > 5 ? "#111" : "#ddd", 9, "center", 600);

        const o = out[y][x];
        if (y * W + x > doluSon) {
          // henüz hesaplanmadı: açık gri boş kare
          ctx.fillStyle = "#44465A";
          ctx.fillRect(RX + x * CELL, TOP + y * CELL, CELL - 1, CELL - 1);
          continue;
        }
        if (K.kenar) {
          const t = Math.min(1, Math.abs(o) / maxAbs);
          ctx.fillStyle = "#22232E";
          ctx.fillRect(RX + x * CELL, TOP + y * CELL, CELL - 1, CELL - 1);
          ctx.fillStyle = o >= 0 ? `rgba(185,255,102,${t})` : `rgba(255,255,255,${t})`;
        } else {
          const gg = Math.round(18 + Math.min(1, Math.max(0, o / 9)) * 220);
          ctx.fillStyle = `rgb(${gg},${gg},${gg + 6})`;
        }
        ctx.fillRect(RX + x * CELL, TOP + y * CELL, CELL - 1, CELL - 1);
        if (nums) label(ctx, fmt(o, 0), RX + x * CELL + CELL / 2 - 0.5, TOP + y * CELL + CELL / 2, "#fff", 8, "center", 600);
      }
    // 3x3 pencere
    const [cx, cy] = cell;
    ctx.strokeStyle = C.kara;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(LX + (cx - 1) * CELL - 1, TOP + (cy - 1) * CELL - 1, CELL * 3 + 1, CELL * 3 + 1);
    ctx.strokeStyle = "#fff";
    ctx.strokeRect(RX + cx * CELL - 1, TOP + cy * CELL - 1, CELL + 1, CELL + 1);
    // ok
    ctx.strokeStyle = "rgba(185,255,102,0.5)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(LX + (cx + 2) * CELL, TOP + (cy + 0.5) * CELL);
    ctx.lineTo(RX + cx * CELL - 2, TOP + (cy + 0.5) * CELL);
    ctx.stroke();
    ctx.setLineDash([]);
    if (scan) {
      // şu anki karenin sonucunu baloncukla göster
      const o = out[cy][cx];
      const txt = `= ${fmt(o, K.bol !== 1 ? 1 : 0)}`;
      const bx = Math.min(RX + cx * CELL + CELL + 6, w - 70), by = TOP + cy * CELL - 24;
      ctx.fillStyle = "#B9FF66";
      ctx.beginPath();
      ctx.roundRect(bx, Math.max(4, by), 62, 20, 6);
      ctx.fill();
      label(ctx, txt, bx + 31, Math.max(4, by) + 10, "#191A23", 13, "center", 800);
      label(ctx, "Gri kareler henüz hesaplanmadı", RX, TOP + H * CELL + 18, C.muted, 12);
    } else if (K.kenar) {
      label(ctx, "siyah = kenar yok   ·   yeşil / beyaz = kenar var", RX, TOP + H * CELL + 18, C.muted, 12);
    }
    label(ctx, scan ? "Filtre soldan sağa, satır satır ilerliyor →" : "Fareyi resmin üzerinde gezdir →", LX, TOP + H * CELL + 18, C.muted, 12);
  };

  const onMove = (x: number, y: number) => {
    if (scan) return;
    for (const ox of [LX, RX]) {
      const cx = Math.floor((x - ox) / CELL);
      const cy = Math.floor((y - TOP) / CELL);
      if (cx >= 0 && cx < W && cy >= 0 && cy < H) setCell([cx, cy]);
    }
  };

  const [cx, cy] = cell;
  const patch = [-1, 0, 1].map((j) => [-1, 0, 1].map((i) => px(img, cx + i, cy + j)));
  const prods = patch.map((r, j) => r.map((v, i) => v * K.k[j][i]));
  const sum = prods.flat().reduce((a, b) => a + b, 0);

  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={760} height={300} draw={draw} onMove={onMove} onDown={onMove} cursor="crosshair" />
        <div className="calc" style={{ marginTop: 14 }}>
          <div>
            <div className="mini">{patch.flat().map((v, i) => <span key={i}>{v}</span>)}</div>
            <div className="mini-cap">Pikseller</div>
          </div>
          <span className="op">×</span>
          <div>
            <div className="mini k">{K.k.flat().map((v, i) => <span key={i}>{fmt(v, 0)}</span>)}</div>
            <div className="mini-cap">Filtre</div>
          </div>
          <span className="op">=</span>
          <div>
            <div className="mini">{prods.flat().map((v, i) => <span key={i}>{fmt(v, 0)}</span>)}</div>
            <div className="mini-cap">Tek tek çarpım</div>
          </div>
          <span className="op">→</span>
          <div className="readout">
            Hepsini topla{K.bol !== 1 ? " ÷ 9" : ""}
            <span className="big">{fmt(sum / K.bol, K.bol !== 1 ? 1 : 0)}</span>
          </div>
        </div>
      </div>
      <div className="controls">
        <div className="ctl-title">Filtre seç</div>
        <Seg
          value={kk}
          onChange={setKk}
          options={(Object.keys(KERNELS) as KKey[]).map((k) => ({ value: k, label: KERNELS[k].ad }))}
        />
        <p className="note" style={{ marginTop: 0 }}>{K.not}</p>
        <div className="btnrow">
          <Btn on={nums} onClick={() => setNums(!nums)}>Sayıları göster</Btn>
          {scan ? (
            <Btn primary onClick={() => setScan(false)}>Taramayı durdur</Btn>
          ) : (
            <Btn
              primary
              onClick={() => {
                scanRef.current = { acc: 0, idx: 0 };
                setCell([0, 0]);
                setScan(true);
              }}
            >
              ▶ Taramayı izle
            </Btn>
          )}
        </div>
        <div className="ctl-title">Tarama hızı</div>
        <Seg value={hiz} onChange={setHiz} options={[{ value: 3, label: "Yavaş" }, { value: 12, label: "Normal" }, { value: 60, label: "Hızlı" }]} />
        {scan && (
          <div className="readout good">
            Kare {scanRef.current.idx + 1} / {W * H}
            <span className="big">sonuç {fmt(sum / K.bol, K.bol !== 1 ? 1 : 0)}</span>
            {K.kenar ? (Math.abs(sum) < 1 ? "→ değişim yok, siyah boya" : sum > 0 ? "→ kenar var, yeşil boya" : "→ kenar var, beyaz boya") : "→ bu parlaklıkta boya"}
          </div>
        )}
        <p className="note" style={{ marginTop: 0 }}>
          Tarama ne yapıyor? Filtre her kareye tek tek gidiyor, oradaki 9 sayıyı çarpıp topluyor ve çıkan sonuca göre sağdaki resimde o kareyi boyuyor. Sağdaki resim böyle kare kare oluşuyor.
        </p>
      </div>
    </div>
    <MathBox>
      <p>Bilgisayar için bir resim, sayılardan oluşan bir tablodur, yani bir <b>matristir</b>. Filtre de 3×3'lük küçük bir matris.</p>
      <Tex block>{String.raw`(I * K)(x,y) = \sum_{i=-1}^{1}\sum_{j=-1}^{1} I(x+i,\,y+j)\cdot K(i,j)`}</Tex>
      <p>Yani filtre resmin üzerinde kayar. Her durakta 9 sayıyı birebir çarpar ve toplar. Buna <b>konvolüsyon</b> denir.</p>
      <p>Yapay zekâ (CNN) bu filtrelerin sayılarını <b>kendisi öğrenir.</b> İlk katmanlar kenar bulur, sonraki katmanlar "tekerlek", "kafa" gibi parçaları, en son katmanlar "araba", "yaya" gibi nesneleri tanır.</p>
    </MathBox>
    </>
  );
}
