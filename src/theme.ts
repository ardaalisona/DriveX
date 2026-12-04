// TEK RENK PALETİ (Positivus tarzı): limon yeşili + koyu lacivert + beyaz + gri.
// Sitedeki bütün çizimler bu renkleri kullanır. Bir rengi buradan değiştirirsen her yerde değişir.

export const LIME = "#B9FF66";
export const INK = "#191A23";
export const DANGER = "#FF6B6B";

export const C = {
  bg: INK, // tuval arka planı
  panel: "#22232E",
  grid: "#2B2D3A",
  road: "#2A2C38",
  text: "#FFFFFF",
  muted: "#8A8C99",
  lime: LIME,
  white: "#FFFFFF",
  gray: "#8A8C99",
  danger: DANGER,
  // eski isimler (demolar bunları kullanıyor) → aynı palete bağlı
  kara: LIME,
  hava: "#FFFFFF",
  good: LIME,
  bad: DANGER,
  warn: "#FFFFFF",
  purple: "#8A8C99",
} as const;

/** limon rengi, istenen saydamlıkta */
export const lime = (a: number) => `rgba(185,255,102,${a})`;
export const white = (a: number) => `rgba(255,255,255,${a})`;
export const danger = (a: number) => `rgba(255,107,107,${a})`;
