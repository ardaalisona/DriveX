import { Icon } from "./Icons";
import { Demo, Highlight, RealCard } from "./Layout";
import { BlurText, Reveal } from "./fx";
import { PAGES, type Page } from "../data/lessons";
import { NOTLAR } from "../data/notes";
import { FormulaBook } from "./FormulaBook";
import { FORMULLER } from "../data/formuller";

/** Bir ders sayfası (e-learning düzeni): başlık + "bu derste" kartı + deneyler + gerçek hayat + önceki/sonraki */
export function LessonPage({ page, go }: { page: Page; go: (id: string) => void }) {
  const i = PAGES.findIndex((p) => p.id === page.id);
  const prev = PAGES[i - 1];
  const next = PAGES[i + 1];
  const takim = page.group === "kara" ? "Kara · Otomobil" : "Hava · Drone";
  return (
    <>
      <div className="lesson-head">
        <div>
          <div className="chips">
            <span className={"chip " + (page.group === "kara" ? "lime" : "ink")}>{takim}</span>
            <span className="chip">{page.live ? <><span className="pulse" /> Canlı panel</> : page.no ? <>Ders {page.no}</> : <>Ek bölüm</>}</span>
          </div>
          <h1 className="lesson-title">
            <Highlight text={page.title ?? ""} mark={page.mark} />
          </h1>
          <p className="lesson-lead">
            <BlurText text={page.lead ?? ""} step={22} delay={150} />
          </p>
        </div>
        <Reveal>
          <div className="card gray learn">
            <h4>Bu bölümde</h4>
            <ul>
              {page.learn?.map((l) => (
                <li key={l}>
                  <span className="tick"><Icon name="check" size={13} stroke={2.6} /></span>
                  {l}
                </li>
              ))}
            </ul>
            <h4 style={{ marginBottom: 8 }}>Kullanılan matematik</h4>
            {FORMULLER[page.id] ? (
              <ol className="konu-list">
                {FORMULLER[page.id].map((f, k) => (
                  <li key={f.baslik}>
                    <button onClick={() => document.getElementById(`formul-${page.id}-${k + 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                      <span className="kn">{String(k + 1).padStart(2, "0")}</span>
                      <span>
                        <small>{f.konu}</small>
                        {f.baslik}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="math-chips">
                {page.math?.map((m) => <span key={m}>{m}</span>)}
              </div>
            )}
          </div>
        </Reveal>
      </div>

      {NOTLAR[page.id] && (
        <Reveal>
          <div className="burada">
            <span className="sig">∑</span>
            <div>
              <h4>Matematik burada</h4>
              <p>{NOTLAR[page.id].burada}</p>
            </div>
          </div>
        </Reveal>
      )}

      {page.demos?.map((d, k) => (
        <Reveal key={d.title} delay={k * 80}>
          <Demo title={d.title} sub={d.sub} label={page.live ? "Canlı panel" : `Deney ${k + 1}`}>
            {d.el()}
          </Demo>
        </Reveal>
      ))}

      <FormulaBook pageId={page.id} />

      {page.real && (
        <Reveal>
          <RealCard>{page.real}</RealCard>
        </Reveal>
      )}

      <div className="pager">
        <button onClick={() => prev && go(prev.id)} disabled={!prev}>
          <span className="circ"><Icon name="arrowL" /></span>
          <span>
            <small>Önceki</small>
            {prev?.nav}
          </span>
        </button>
        <button className="next" onClick={() => next && go(next.id)} disabled={!next}>
          <span>
            <small>Sonraki</small>
            {next?.nav}
          </span>
          <span className="circ"><Icon name="arrowR" /></span>
        </button>
      </div>
    </>
  );
}
