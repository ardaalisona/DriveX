import { Icon } from "./Icons";
import { PAGES, type Group } from "../data/lessons";

const GRUP_AD: Record<Group, string> = { genel: "GENEL", kara: "KARA · OTOMOBİL", hava: "HAVA · DRONE", son: "SON" };

/** Sol menü (dashboard sidebar). Daraltılınca sadece ikonlar kalır. */
export function Sidebar({ current, go }: { current: string; go: (id: string) => void }) {
  let last: Group | null = null;
  return (
    <aside className="sidebar">
      <a className="logo" href="#home" onClick={(e) => { e.preventDefault(); go("home"); }}>
        <span className="logo-mark">
          <Icon name="car" size={22} stroke={2} />
        </span>
        <span className="logo-text">
          DriveX
          <small>Otonom araçların matematiği</small>
        </span>
      </a>
      {PAGES.map((p) => {
        const head = p.group !== last;
        last = p.group;
        return (
          <div key={p.id}>
            {head && p.group !== "genel" && (
              <>
                <div className="nav-group">{GRUP_AD[p.group]}</div>
                <div className="nav-group-sep" />
              </>
            )}
            <button className={"nav-item" + (current === p.id ? " active" : "") + (p.live ? " is-live" : "")} onClick={() => go(p.id)} title={p.nav}>
              <Icon name={p.icon} />
              <span className="lbl">{p.nav}</span>
              {p.no && <span className="num">{p.no}</span>}
            </button>
          </div>
        );
      })}
    </aside>
  );
}
