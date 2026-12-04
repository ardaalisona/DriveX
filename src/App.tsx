import { useEffect, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { Icon } from "./components/Icons";
import { ClickSpark } from "./components/fx";
import { Landing } from "./components/Landing";
import { Intro } from "./components/Intro";
import { LessonPage } from "./components/LessonPage";
import { Closing } from "./components/Closing";
import { PAGES, pageIndex } from "./data/lessons";

/** Adres çubuğundaki #/sayfa-adı ile hangi sayfanın açık olduğunu tutar (sayfa yenilense de kalır). */
function useHashPage(): [string, (id: string) => void] {
  const read = () => {
    const id = window.location.hash.replace(/^#\/?/, "");
    if (id === "" || id === "giris") return "giris"; // ilk açılış: giriş ekranı
    return PAGES.some((p) => p.id === id) ? id : "home";
  };
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = (next: string) => {
    window.location.hash = next;
    window.scrollTo({ top: 0 });
  };
  return [id, go];
}

export default function App() {
  const [id, go] = useHashPage();
  const [collapsed, setCollapsed] = useState(false);
  const i = pageIndex(id);
  const page = PAGES[i];

  // Sunum için klavye: → / PageDown sonraki sayfa, ← / PageUp önceki sayfa
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (id === "giris") return; // giriş ekranının kendi tuşları var
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        if (i < PAGES.length - 1) go(PAGES[i + 1].id);
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (i > 0) go(PAGES[i - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, id]);

  const grup = page.group === "kara" ? "Kara" : page.group === "hava" ? "Hava" : page.group === "son" ? "Son" : "Genel";

  if (id === "giris") return <Intro go={go} />;

  return (
    <div className={"app" + (collapsed ? " collapsed" : "")}>
      <Sidebar current={id} go={go} />
      <main className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setCollapsed(!collapsed)} title="Menüyü daralt / genişlet">
            <Icon name="menu" />
          </button>
          <div className="crumb">
            {grup} <span style={{ margin: "0 6px" }}>/</span> <b>{page.no ? `${page.no} · ` : ""}{page.nav}</b>
          </div>
          <div className="top-right">
            <span className="kbd">
              <span>←</span>
              <span>→</span> ile gezin
            </span>
            <div className="progress-pill">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${((i + 1) / PAGES.length) * 100}%` }} />
              </div>
              {i + 1}/{PAGES.length}
            </div>
          </div>
        </header>
        <div className="page page-enter" key={id}>
          {page.id === "home" ? <Landing go={go} /> : page.id === "kapanis" ? <Closing /> : <LessonPage page={page} go={go} />}
        </div>
      </main>
      <ClickSpark />
    </div>
  );
}
