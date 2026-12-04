import { useState } from "react";
import { Tex } from "./Tex";
import { FitTex } from "./FitTex";
import { Reveal } from "./fx";
import { FORMULLER, type Formul } from "../data/formuller";

/** Bir formül kartı (dönen ışıklı çerçeve — uiverse.io "Card", bhaveshxrawat, MIT lisansı esinli)
 *  Üstte KONU (hangi matematik konusu), sonra başlık, formül, açıklama, semboller, örnek, nasıl anlatılır. */
function FormulaCard({ f, no, pageId }: { f: Formul; no: number; pageId: string }) {
  return (
    <article className="spin-card" id={`formul-${pageId}-${no}`}>
      <div className="spin-in fcard">
        <header className="fcard-head">
          <span className="fcard-no">{String(no).padStart(2, "0")}</span>
          <div>
            <div className="fcard-konu">{f.konu}</div>
            <h3>{f.baslik}</h3>
          </div>
        </header>

        <div className="fcard-eq">
          <FitTex block>{f.tex}</FitTex>
        </div>

        <div className="fcard-body">
          <div>
            <h5>Ne anlatıyor?</h5>
            <p>{f.ne}</p>
          </div>
          {f.semboller.length > 0 && (
            <div>
              <h5>Semboller</h5>
              <dl className="fcard-syms">
                {f.semboller.map(([s, a]) => (
                  <div key={s}>
                    <dt><Tex>{s}</Tex></dt>
                    <dd>{a}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        {f.ornek && (
          <div className="fcard-ex">
            <h5>Sayılarla örnek</h5>
            {f.ornek.tex && <FitTex>{"\\displaystyle " + f.ornek.tex.split("\\tfrac").join("\\frac")}</FitTex>}
            <p>{f.ornek.metin}</p>
          </div>
        )}

        {f.soyle && (
          <div className="fcard-say">
            <span className="mic" aria-hidden>“</span>
            <div>
              <h5>Sunumda böyle anlat</h5>
              <p>{f.soyle}</p>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/** Sayfanın "Matematik temelleri" bölümü */
export function FormulaBook({ pageId }: { pageId: string }) {
  const list = FORMULLER[pageId];
  const [acik, setAcik] = useState(true);
  if (!list?.length) return null;
  return (
    <section className="fbook" id={`formul-${pageId}`}>
      <div className="fbook-head">
        <div>
          <span className="sec-label">Matematik temelleri</span>
          <h2>
            Bu bölümün <span className="hl">{list.length} formülü</span>
          </h2>
          <p>Her kartın en üstünde formülün <b>hangi matematik konusu</b> olduğu yazıyor. Sonra formülün adı, ne anlattığı, sayılarla bir örnek ve en altta <b>sunumda nasıl anlatacağın</b> geliyor.</p>
        </div>
        <button className="btn" onClick={() => setAcik(!acik)} aria-expanded={acik}>
          {acik ? "Formülleri gizle" : "Formülleri göster"}
        </button>
      </div>

      {acik ? (
        <div className="fbook-list">
          {list.map((f, i) => (
            <Reveal key={f.baslik} delay={Math.min(i, 3) * 60}>
              <FormulaCard f={f} no={i + 1} pageId={pageId} />
            </Reveal>
          ))}
        </div>
      ) : (
        <ol className="fbook-index">
          {list.map((f) => (
            <li key={f.baslik}>{f.baslik}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
