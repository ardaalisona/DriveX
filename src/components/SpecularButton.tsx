import type { ReactNode, PointerEvent } from "react";

/** Cam görünümlü, kenarı ışığı yakalayan düğme (React Bits "Specular Button" esinli, sıfırdan yazıldı).
 *  Fare düğmenin üstünde gezdikçe parlak nokta ve kenar ışığı imleci takip eder. */
export function SpecularButton({ children, onClick, big }: { children: ReactNode; onClick?: () => void; big?: boolean }) {
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    e.currentTarget.style.setProperty("--mx", `${x}px`);
    e.currentTarget.style.setProperty("--my", `${y}px`);
    const ang = (Math.atan2(y - r.height / 2, x - r.width / 2) * 180) / Math.PI + 90;
    e.currentTarget.style.setProperty("--edge", `${ang}deg`);
  };
  return (
    <button className={"spec-btn" + (big ? " big" : "")} onClick={onClick} onPointerMove={move}>
      <span className="spec-label">{children}</span>
    </button>
  );
}
