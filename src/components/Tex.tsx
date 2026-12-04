import katex from "katex";
import { useLayoutEffect, useMemo, useRef } from "react";

/** Matematik formülü gösterir (LaTeX yazımıyla). block=true → ortalanmış büyük formül.
 *  Formül yerine sığmıyorsa yazı boyutu otomatik küçülür (kutudan taşmaz). */
export function Tex({ children, block }: { children: string; block?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(children, { displayMode: !!block, throwOnError: false, strict: false }),
    [children, block],
  );
  const dis = useRef<HTMLSpanElement>(null);
  const ic = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const d = dis.current, i = ic.current;
    if (!d || !i) return;
    const sigdir = () => {
      i.style.fontSize = "";
      const alan = d.clientWidth, genis = i.scrollWidth;
      if (alan > 0 && genis > alan + 1) i.style.fontSize = Math.max(0.55, alan / genis) + "em";
    };
    sigdir();
    const ro = new ResizeObserver(sigdir);
    ro.observe(d.parentElement ?? d);
    return () => ro.disconnect();
  }, [html]);
  return (
    <span className={block ? "tex-block" : "tex"} ref={dis}>
      <span className="tex-in" ref={ic} dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}
