// Küçük yardımcı matematik fonksiyonları

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const deg = (rad: number) => (rad * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;

/** Normal dağılımlı rastgele sayı (Box–Muller yöntemi). Ortalama 0, standart sapma 1. */
export function gauss(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Sayıyı Türkçe biçimde yazar: 3.14 → "3,14" */
export function fmt(n: number, d = 1): string {
  if (!Number.isFinite(n)) return "∞";
  const s = n.toFixed(d);
  const fixed = /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;
  return fixed.replace(".", ",").replace("-", "−");
}
