import { useEffect, useState } from "react";
import { Hyperspeed } from "./Hyperspeed";
import { SpecularButton } from "./SpecularButton";
import { SUNUCULAR, OKUL, TARIH, basHarf } from "../data/team";

/** GİRİŞ EKRANI — sunum açılınca ilk görünen tam ekran sayfa.
 *  Arkada Hyperspeed ışık yolu, ortada başlık + bugün ne anlatacağımız, altta "Başla" düğmesi. */
export function Intro({ go }: { go: (id: string) => void }) {
  const [boost, setBoost] = useState(0);
  const [cikis, setCikis] = useState(false);

  const basla = () => {
    if (cikis) return;
    setCikis(true);
    setBoost(6); // ışık hızına geç!
    setTimeout(() => go("home"), 900);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); basla(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <div className={"intro" + (cikis ? " cikis" : "")}>
      <Hyperspeed boost={boost} className="intro-bg" />
      <div className="intro-shade" />

      <header className="intro-top">
        <div className="intro-logo"><span>∑</span> DriveX</div>
        <div className="intro-meta">{OKUL} · {TARIH}</div>
      </header>

      <main className="intro-main">
        <div className="intro-chip"><span className="dot" /> Canlı simülasyonlu sunum</div>
        <h1>
          <span className="grad">DriveX</span>
          <span className="intro-sub">Otonom araçların gizli dili: matematik</span>
        </h1>
        <p className="intro-lead">
          Tesla, TOGG ve BYD yolda; teslimat dronları havada her saniye yüzlerce karar veriyor.
          Bu sunumda o kararların arkasındaki matematiği <b>formül ezberletmeden</b>, canlı simülatörlerle göstereceğiz.
        </p>

        <div className="intro-cards">
          <div className="intro-card">
            <small>Kara · Otomobil</small>
            <b>Araç yolu nasıl görür, nasıl karar verir?</b>
            <span>Görme · Mesafe · Konum · Yol bulma · Direksiyon · Fren</span>
          </div>
          <div className="intro-card">
            <small>Hava · Drone</small>
            <b>Drone havada nasıl dengede kalır, nasıl yol bulur?</b>
            <span>Havada durmak · Yönelim · Sensör füzyonu · Rüzgâr</span>
          </div>
          <div className="intro-card">
            <small>Canlı gösterim</small>
            <b>2 kontrol paneli + 2 adet 3B simülatör</b>
            <span>Ekranda her an hangi formülün çalıştığını göreceksiniz</span>
          </div>
        </div>

        <div className="intro-cta">
          <SpecularButton big onClick={basla}>Başla <span aria-hidden>→</span></SpecularButton>
          <span className="intro-hint">ya da <kbd>Enter</kbd> tuşuna bas · yola basılı tutunca hızlanır</span>
        </div>
      </main>

      <footer className="intro-team">
        {[SUNUCULAR.kara2, SUNUCULAR.kara1, SUNUCULAR.hava2, SUNUCULAR.hava1].map((s, i) => (
          <div key={s} className="intro-person">
            <span className="av">{basHarf(s)}</span>
            <span>
              <b>{s}</b>
              <small>{i < 2 ? "Kara ekibi" : "Hava ekibi"}</small>
            </span>
          </div>
        ))}
      </footer>
    </div>
  );
}
