// Basit çizgi ikonlar (SVG). Emoji yerine bunları kullanıyoruz: daha temiz ve profesyonel görünür.
import type { ReactNode } from "react";

export type IconName =
  | "home" | "dash" | "eye" | "radar" | "pin" | "route" | "wheel" | "brake" | "drone" | "rotate" | "chip" | "wind"
  | "flag" | "car" | "arrowR" | "arrowL" | "menu" | "check" | "play" | "pause" | "users" | "spark" | "plane" | "bird";

const P: Record<IconName, ReactNode> = {
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  dash: <><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  radar: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="M12 12l6-6" /><circle cx="12" cy="12" r="1" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  route: <><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></>,
  wheel: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /><path d="M3.5 10.5l6.1 1M14.4 11.5l6.1-1M12 14.5V21" /></>,
  brake: <><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M8 12h8" /></>,
  drone: <><circle cx="5" cy="5" r="2.5" /><circle cx="19" cy="5" r="2.5" /><circle cx="5" cy="19" r="2.5" /><circle cx="19" cy="19" r="2.5" /><rect x="9" y="9" width="6" height="6" rx="1.5" /><path d="M7 7l2 2M17 7l-2 2M7 17l2-2M17 17l-2-2" /></>,
  rotate: <><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></>,
  chip: <><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  wind: <><path d="M3 8h11a3 3 0 1 0-3-3" /><path d="M3 12h16a3 3 0 1 1-3 3" /><path d="M3 16h7" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" /></>,
  car: <><path d="M3 16v-4l2-5h14l2 5v4z" /><circle cx="7.5" cy="16.5" r="2" /><circle cx="16.5" cy="16.5" r="2" /><path d="M3 12h18" /></>,
  arrowR: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  arrowL: <><path d="M19 12H5" /><path d="M11 6l-6 6 6 6" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h10" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
  play: <><path d="M7 5l12 7-12 7z" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.5a5 5 0 0 1 5.5 5" /></>,
  spark: <><path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M5.6 18.4l3.2-3.2M15.2 8.8l3.2-3.2" /></>,
  plane: <><path d="M10 21l2-7-7-2 1-2 7 1 4-6a1.5 1.5 0 0 1 2.5 1.5L17 12l1 7-2 1-3-6" /></>,
  bird: <><path d="M3 10c3-3 6-2 9 1 3-3 6-4 9-1" /><path d="M12 11c0 4-2 7-5 9" /></>,
};

export function Icon({ name, size = 20, stroke = 1.8 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[name]}
    </svg>
  );
}
