import { useEffect, useRef, type PointerEvent } from "react";

/**
 * Her karede (saniyede ~60 kez) çağrılan çizim fonksiyonu.
 * w, h: tuvalin mantıksal boyutu; dt: son kareden beri geçen süre (saniye).
 */
export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, dt: number) => void;

type Props = {
  width: number;
  height: number;
  draw: DrawFn;
  onDown?: (x: number, y: number) => void;
  onMove?: (x: number, y: number, pressed: boolean) => void;
  onUp?: () => void;
  onLeave?: () => void;
  /** Tuvalde sürükleme varsa telefonda sayfa kaymasını engeller */
  drag?: boolean;
  cursor?: string;
  ariaLabel?: string;
};

/**
 * Stage = animasyonlu çizim tuvali.
 * Ekran dışındayken çizimi durdurur (bilgisayarı yormamak için).
 */
export function Stage({ width, height, draw, onDown, onMove, onUp, onLeave, drag, cursor, ariaLabel }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const pressed = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "150px" });
    io.observe(c);
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      if (visible) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const t0 = performance.now();
        drawRef.current(ctx, width, height, dt);
        const pf = (window as unknown as { __perf?: number[] }).__perf;
        if (pf) pf.push(performance.now() - t0);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [width, height]);

  const pos = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * width, ((e.clientY - r.top) / r.height) * height];
  };

  return (
    <canvas
      ref={ref}
      className="stage"
      aria-label={ariaLabel}
      style={{ aspectRatio: `${width} / ${height}`, cursor, touchAction: drag ? "none" : "auto" }}
      onPointerDown={(e) => {
        pressed.current = true;
        if (drag) e.currentTarget.setPointerCapture(e.pointerId);
        const [x, y] = pos(e);
        onDown?.(x, y);
      }}
      onPointerMove={(e) => {
        const [x, y] = pos(e);
        onMove?.(x, y, pressed.current);
      }}
      onPointerUp={() => {
        pressed.current = false;
        onUp?.();
      }}
      onPointerLeave={() => {
        pressed.current = false;
        onLeave?.();
      }}
    />
  );
}
