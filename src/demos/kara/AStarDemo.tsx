import { useRef, useState } from "react";
import { Stage, type DrawFn } from "../../components/Stage";
import { Btn, Seg, Slider, useTick } from "../../components/Controls";
import { MathBox } from "../../components/Layout";
import { Tex } from "../../components/Tex";
import { C } from "../../theme";
import { drawCarTop, label } from "../../utils/draw";
import { fmt } from "../../utils/math";

const COLS = 26, ROWS = 14, CS = 28;
const START = { c: 0, r: 6 };
const GOAL = { c: 25, r: 7 };
const idx = (c: number, r: number) => r * COLS + c;
const SQ2 = Math.SQRT2;
const METRE = 10; // 1 kare = 10 m

function defaultWalls() {
  const w = new Uint8Array(COLS * ROWS);
  const block = (c0: number, c1: number, r0: number, r1: number) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) w[idx(c, r)] = 1;
  };
  block(3, 5, 1, 5);
  block(3, 5, 8, 12);
  block(9, 12, 0, 4);
  block(9, 12, 7, 13);
  block(16, 19, 2, 11);
  block(22, 23, 5, 12);
  return w;
}

type Algo = "astar" | "dijkstra";
type Search = {
  algo: Algo;
  open: number[];
  inOpen: Uint8Array;
  closed: Uint8Array;
  g: Float64Array;
  f: Float64Array;
  came: Int32Array;
  done: boolean;
  path: number[];
  explored: number;
  son: { cur: number; g: number; h: number; f: number; yeni: number[]; bekleyen: number } | null; // anlatım için son adım
};

function heur(i: number, algo: Algo) {
  if (algo === "dijkstra") return 0;
  const dx = Math.abs((i % COLS) - GOAL.c), dy = Math.abs(Math.floor(i / COLS) - GOAL.r);
  return dx + dy + (SQ2 - 2) * Math.min(dx, dy); // "octile" mesafe
}

function newSearch(algo: Algo): Search {
  const n = COLS * ROWS;
  const s: Search = {
    algo,
    open: [idx(START.c, START.r)],
    inOpen: new Uint8Array(n),
    closed: new Uint8Array(n),
    g: new Float64Array(n).fill(Infinity),
    f: new Float64Array(n).fill(Infinity),
    came: new Int32Array(n).fill(-1),
    done: false,
    path: [],
    explored: 0,
    son: null,
  };
  const st = idx(START.c, START.r);
  s.g[st] = 0;
  s.f[st] = heur(st, algo);
  s.inOpen[st] = 1;
  return s;
}

/** A* algoritmasının tek adımı: en umut verici kareyi aç, komşularına bak. */
function step(s: Search, walls: Uint8Array) {
  if (s.done) return;
  if (s.open.length === 0) {
    s.done = true;
    return;
  }
  let bi = 0;
  for (let i = 1; i < s.open.length; i++) {
    const a = s.open[i], b = s.open[bi];
    if (s.f[a] < s.f[b] - 1e-9 || (Math.abs(s.f[a] - s.f[b]) < 1e-9 && heur(a, s.algo) < heur(b, s.algo))) bi = i;
  }
  const cur = s.open[bi];
  s.open.splice(bi, 1);
  s.inOpen[cur] = 0;
  s.closed[cur] = 1;
  s.explored++;
  const yeni: number[] = [];
  s.son = { cur, g: s.g[cur], h: heur(cur, s.algo), f: s.f[cur], yeni, bekleyen: 0 };
  if (cur === idx(GOAL.c, GOAL.r)) {
    let p = cur;
    while (p !== -1) {
      s.path.unshift(p);
      p = s.came[p];
    }
    s.done = true;
    return;
  }
  const c = cur % COLS, r = Math.floor(cur / COLS);
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const n = idx(nc, nr);
      if (walls[n] || s.closed[n]) continue;
      if (dr && dc && (walls[idx(c + dc, r)] || walls[idx(c, r + dr)])) continue; // köşe kesme yok
      const ng = s.g[cur] + (dr && dc ? SQ2 : 1);
      if (ng < s.g[n]) {
        s.g[n] = ng;
        s.f[n] = ng + heur(n, s.algo);
        s.came[n] = cur;
        if (!s.inOpen[n]) {
          s.open.push(n);
          s.inOpen[n] = 1;
        }
        yeni.push(n);
      }
    }
  s.son.bekleyen = s.open.length;
}

export function AStarDemo() {
  useTick(150); // alttaki "şu an ne oluyor?" yazısı güncel kalsın
  const [algo, setAlgo] = useState<Algo>("astar");
  const [speed, setSpeed] = useState(3);
  const [nums, setNums] = useState(false);
  const [results, setResults] = useState<Partial<Record<Algo, { n: number; len: number }>>>({});
  const st = useRef({
    walls: defaultWalls(),
    search: null as Search | null,
    running: false,
    carT: 0,
    paint: 1,
    reported: false,
  });

  const run = (instant: boolean) => {
    const k = st.current;
    k.search = newSearch(algo);
    k.carT = 0;
    k.reported = false;
    k.running = true;
    if (instant) while (!k.search.done) step(k.search, k.walls);
  };

  /** Tek adım: algoritmayı durdurur ve sadece bir kare ilerletir (sunumda adım adım anlatmak için) */
  const tekAdim = () => {
    const k = st.current;
    if (!k.search || k.search.done) {
      k.search = newSearch(algo);
      k.carT = 0;
      k.reported = false;
      k.running = false;
      return;
    }
    k.running = false;
    step(k.search, k.walls);
  };

  const draw: DrawFn = (ctx, w, h, dt) => {
    const k = st.current;
    const s = k.search;
    if (s && k.running && !s.done) for (let i = 0; i < speed; i++) step(s, k.walls);
    if (s && s.done && !k.reported) {
      k.reported = true;
      let len = 0;
      for (let i = 1; i < s.path.length; i++) {
        const a = s.path[i - 1], b = s.path[i];
        len += (a % COLS !== b % COLS && Math.floor(a / COLS) !== Math.floor(b / COLS) ? SQ2 : 1) * METRE;
      }
      setResults((r) => ({ ...r, [s.algo]: { n: s.explored, len } }));
    }
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        const x = c * CS, y = r * CS;
        if (k.walls[i]) {
          ctx.fillStyle = "#3A3C4C";
          ctx.fillRect(x + 1, y + 1, CS - 2, CS - 2);
          ctx.fillStyle = "#4A4C5E";
          ctx.fillRect(x + 1, y + 1, CS - 2, 5);
          continue;
        }
        ctx.fillStyle = C.road;
        if (s?.closed[i]) ctx.fillStyle = s.algo === "astar" ? "rgba(185,255,102,0.28)" : "rgba(138,140,153,0.35)";
        else if (s?.inOpen[i]) ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.fillRect(x + 1, y + 1, CS - 2, CS - 2);
        if (nums && s && (s.closed[i] || s.inOpen[i])) label(ctx, fmt(s.f[i], 1), x + CS / 2, y + CS / 2, "#FFFFFF", 9, "center");
      }
    // anlatım: şu an açılan kare (camgöbeği çerçeve) ve listeye yeni eklenen komşular (kesik çerçeve)
    if (s && s.son && !s.path.length) {
      const cx = (s.son.cur % COLS) * CS, cy = Math.floor(s.son.cur / COLS) * CS;
      ctx.strokeStyle = "#00B7FF"; ctx.lineWidth = 3;
      ctx.strokeRect(cx + 2, cy + 2, CS - 4, CS - 4);
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,48,255,0.9)";
      for (const n of s.son.yeni) ctx.strokeRect((n % COLS) * CS + 3, Math.floor(n / COLS) * CS + 3, CS - 6, CS - 6);
      ctx.setLineDash([]);
      // geldiği kareye ok
      const p = s.came[s.son.cur];
      if (p >= 0) {
        ctx.strokeStyle = "#00B7FF"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo((p % COLS) * CS + CS / 2, Math.floor(p / COLS) * CS + CS / 2); ctx.lineTo(cx + CS / 2, cy + CS / 2); ctx.stroke();
      }
    }
    // yol
    if (s && s.path.length) {
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      s.path.forEach((p, i) => {
        const x = (p % COLS) * CS + CS / 2, y = Math.floor(p / COLS) * CS + CS / 2;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
      // araç yolu takip ediyor
      k.carT = Math.min(k.carT + dt * 5, s.path.length - 1);
      const i0 = Math.floor(k.carT), i1 = Math.min(i0 + 1, s.path.length - 1), f = k.carT - i0;
      const p0 = s.path[i0], p1 = s.path[i1];
      const x0 = (p0 % COLS) * CS + CS / 2, y0 = Math.floor(p0 / COLS) * CS + CS / 2;
      const x1 = (p1 % COLS) * CS + CS / 2, y1 = Math.floor(p1 / COLS) * CS + CS / 2;
      drawCarTop(ctx, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, Math.atan2(y1 - y0, x1 - x0 || 0.0001), 30, 15, C.kara);
    }
    if (s && s.done && !s.path.length) label(ctx, "Yol yok! Hedef tamamen kapalı.", w / 2, h / 2, C.bad, 22, "center", 700);
    // başlangıç ve hedef
    ctx.fillStyle = C.kara;
    ctx.beginPath();
    ctx.arc(START.c * CS + CS / 2, START.r * CS + CS / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, "A", START.c * CS + CS / 2, START.r * CS + CS / 2 + 1, "#111", 12, "center", 800);
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.arc(GOAL.c * CS + CS / 2, GOAL.r * CS + CS / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, "B", GOAL.c * CS + CS / 2, GOAL.r * CS + CS / 2 + 1, "#111", 12, "center", 800);
  };

  const cellAt = (x: number, y: number) => {
    const c = Math.floor(x / CS), r = Math.floor(y / CS);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
    if ((c === START.c && r === START.r) || (c === GOAL.c && r === GOAL.r)) return -1;
    return idx(c, r);
  };
  const onDown = (x: number, y: number) => {
    const i = cellAt(x, y);
    if (i < 0) return;
    const k = st.current;
    k.paint = k.walls[i] ? 0 : 1;
    k.walls[i] = k.paint;
    k.search = null;
  };
  const onMove = (x: number, y: number, pressed: boolean) => {
    if (!pressed) return;
    const i = cellAt(x, y);
    if (i < 0) return;
    st.current.walls[i] = st.current.paint;
    st.current.search = null;
  };

  const aR = results.astar, dR = results.dijkstra;
  return (
    <>
    <div className="demo-grid">
      <div>
        <Stage width={COLS * CS} height={ROWS * CS} draw={draw} onDown={onDown} onMove={onMove} drag cursor="pointer" />
        <div className="legend">
          <span><i style={{ background: "#3A3C4C" }} />Bina (tıkla/sürükle: yol kapat-aç)</span>
          <span><i style={{ background: "rgba(255,255,255,0.4)" }} />Sırada bekleyen kareler</span>
          <span><i style={{ background: C.kara }} />İncelenmiş kareler</span>
          <span><i style={{ background: C.white }} />Bulunan en kısa yol</span>
        </div>
        <AStarAnlatim s={st.current.search} />
      </div>
      <div className="controls">
        <div className="ctl-title">Algoritma</div>
        <Seg value={algo} onChange={setAlgo} options={[{ value: "astar", label: "A* (akıllı)" }, { value: "dijkstra", label: "Dijkstra (her yere bakar)" }]} />
        <div className="btnrow">
          <Btn primary onClick={() => run(false)}>▶ Yolu bul</Btn>
          <Btn onClick={() => run(true)}>Anında</Btn>
          <Btn onClick={tekAdim}>Adım adım ▸</Btn>
        </div>
        <Slider label="Animasyon hızı" value={speed} min={1} max={20} onChange={setSpeed} unit="adım/kare" />
        <div className="btnrow">
          <Btn on={nums} onClick={() => setNums(!nums)}>f değerlerini göster</Btn>
          <Btn
            onClick={() => {
              st.current.walls = defaultWalls();
              st.current.search = null;
            }}
          >
            ↺ Haritayı sıfırla
          </Btn>
        </div>
        <table className="results">
          <thead>
            <tr><th>Algoritma</th><th>İncelenen kare</th><th>Yol</th></tr>
          </thead>
          <tbody>
            <tr><td>A*</td><td>{aR ? aR.n : "–"}</td><td>{aR ? `${fmt(aR.len, 0)} m` : "–"}</td></tr>
            <tr><td>Dijkstra</td><td>{dR ? dR.n : "–"}</td><td>{dR ? `${fmt(dR.len, 0)} m` : "–"}</td></tr>
          </tbody>
        </table>
        <p className="note" style={{ marginTop: 0 }}>İkisini de çalıştır: aynı uzunlukta yolu bulurlar ama A* çok daha az kareye bakar.</p>
      </div>
    </div>
    <MathBox>
      <p>Şehir bir <b>graf</b>tır: kavşaklar düğüm, yollar kenardır. A* her kare için bir puan hesaplar:</p>
      <Tex block>{String.raw`f(n) = \underbrace{g(n)}_{\text{gelinen yol}} + \underbrace{h(n)}_{\text{kalan tahmini}}`}</Tex>
      <p>Her adımda <b>f'si en küçük</b> kareyi açar. h(n) "kuş uçuşu" mesafedir. Hedefin yönünü bildiği için boşuna geri dönmez.</p>
      <Tex block>{String.raw`h = \Delta x + \Delta y + (\sqrt{2}-2)\min(\Delta x, \Delta y)`}</Tex>
      <p>Dijkstra = A*'ın h = 0 hâli: yönü bilmez, her tarafa eşit yayılır.</p>
    </MathBox>
    </>
  );
}

/** "Araç yolu nasıl buluyor?" — algoritmanın 4 adımı ve son adımın sayıları */
function AStarAnlatim({ s }: { s: Search | null }) {
  const bitti = !!s?.done;
  const aktif = !s ? 0 : bitti ? 4 : s.son ? 2 : 1;
  const kare = (i: number) => `(${i % COLS}, ${Math.floor(i / COLS)})`;
  const adimlar = [
    { b: "Başlangıç", t: "A karesini “bakılacaklar listesine” koy." },
    { b: "En iyi kareyi seç", t: "Listeden puanı (f = g + h) en küçük olan kareyi aç." },
    { b: "Komşulara puan ver", t: "Etrafındaki 8 kareye g (gelinen), h (kalan tahmin) ve f puanı yaz, listeye ekle." },
    { b: "Hedefe varınca", t: "B açıldığında geldiğin kareleri geriye doğru izle: bu en kısa yoldur." },
  ];
  return (
    <div className="astar-anlat">
      <div className="aa-steps">
        {adimlar.map((a, i) => (
          <div key={a.b} className={"aa-step" + (aktif === i + 1 || (aktif === 2 && i === 2) ? " on" : "")}>
            <span className="n">{i + 1}</span>
            <div><b>{a.b}</b><small>{a.t}</small></div>
          </div>
        ))}
      </div>
      <div className="aa-now">
        <h5>Şu an ne oluyor?</h5>
        {!s && <p>“Adım adım ▸” düğmesine her basışta algoritma tek bir kare ilerler. Ya da “Yolu bul” ile hepsini izle.</p>}
        {s && !s.son && <p>A karesi listeye kondu. Bir sonraki adımda puanı en küçük kare açılacak.</p>}
        {s && s.son && !bitti && (
          <p>
            <b>{s.explored}. adım:</b> {kare(s.son.cur)} karesini açtım çünkü puanı en küçüktü:{" "}
            <span className="aa-f">f = {fmt(s.son.g, 1)} + {fmt(s.son.h, 1)} = {fmt(s.son.f, 1)}</span>{" "}
            ({fmt(s.son.g, 1)} kare yol geldim, hedefe tahminen {fmt(s.son.h, 1)} kare kaldı). Komşularından{" "}
            <b>{s.son.yeni.length}</b> tanesine yeni puan verdim. Listede <b>{s.son.bekleyen}</b> kare bekliyor.
          </p>
        )}
        {bitti && s.path.length > 0 && (
          <p>
            <b>Hedefe vardım!</b> {s.explored} kareye baktım. B'den geriye doğru “nereden geldim?” oklarını izleyince{" "}
            <b>{s.path.length} karelik</b> en kısa yol çıktı. Araç şimdi bu yolu takip ediyor.
          </p>
        )}
        {bitti && !s.path.length && <p>Liste boşaldı ama B'ye ulaşılamadı: yol tamamen kapalı.</p>}
      </div>
    </div>
  );
}
