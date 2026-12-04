import katex from "katex";
import { useLayoutEffect, useMemo, useRef } from "react";

/**
 * Formülü kutusuna SIĞDIRAN KaTeX: formül kutudan genişse yazı boyutu
 * otomatik küçülür (taşma ve yatay kaydırma çubuğu olmaz).
 */
export function FitTex({ children, block, min = 0.55 }: { children: string; block?: boolean; min?: number }) {
  const html = useMemo(
    () => katex.renderToString(children, { displayMode: !!block, throwOnError: false, strict: false }),
    [children, block],
  );
  const dis = useRef<HTMLDivElement>(null);
  const ic = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const d = dis.current, i = ic.current;
    if (!d || !i) return;
    const sigdir = () => {
      i.style.fontSize = "1em";
      const genis = i.scrollWidth, alan = d.clientWidth;
      if (genis > alan && alan > 0) i.style.fontSize = Math.max(min, alan / genis) + "em";
    };
    sigdir();
    const ro = new ResizeObserver(sigdir);
    ro.observe(d);
    return () => ro.disconnect();
  }, [html, min]);
  return (
    <div className={"fit-tex" + (block ? " block" : "")} ref={dis}>
      <div className="fit-tex-in" ref={ic} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
