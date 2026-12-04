import { Reveal, SplitText } from "./fx";
import { SUNUCULAR, OKUL, TARIH } from "../data/team";

const OZET: { team: "kara" | "hava"; sistem: string; mat: string; ders: string }[] = [
  { team: "kara", sistem: "İnsan / kuş / cansız ayırt etme", mat: "Olasılık, Gauss dağılımı", ders: "Olasılık ve İstatistik" },
  { team: "kara", sistem: "Kamera ile nesne tanıma", mat: "Matris, konvolüsyon, sigmoid", ders: "Lineer Cebir · YZ'nin Mat. Temelleri" },
  { team: "kara", sistem: "LiDAR / radar ile mesafe", mat: "d = c·t/2, trigonometri, Doppler", ders: "Fizik · Trigonometri" },
  { team: "kara", sistem: "Konum bulma", mat: "Kalman filtresi", ders: "Olasılık ve İstatistik" },
  { team: "kara", sistem: "Rota planlama", mat: "Graf, A*", ders: "Ayrık Matematik · Algoritmalar" },
  { team: "kara", sistem: "Gaz, fren, direksiyon", mat: "Türev, integral, PID, v²/2d", ders: "Kalkülüs · Kontrol" },
  { team: "kara", sistem: "Trafikte takip, şerit değiştirme", mat: "IDM, 5. derece polinom, Pure Pursuit", ders: "Diferansiyel Denklemler · Analitik Geometri" },
  { team: "kara", sistem: "3B görüntü (simülatör ekranı)", mat: "Perspektif izdüşüm x' = f·x/z", ders: "Lineer Cebir · Bilgisayar Grafiği" },
  { team: "hava", sistem: "Kalkış, havada durma, iniş", mat: "F = m·a, tork, PID", ders: "Fizik · Diferansiyel Denklemler" },
  { team: "hava", sistem: "Yönelim (roll, pitch, yaw)", mat: "Dönme matrisleri", ders: "Lineer Cebir" },
  { team: "hava", sistem: "Sensör füzyonu", mat: "İntegral, tamamlayıcı filtre", ders: "Kalkülüs · Sinyal İşleme" },
  { team: "hava", sistem: "Rüzgârda rota, kaçınma", mat: "Vektörler, TTC", ders: "Lineer Cebir · Fizik" },
];

export function Closing() {
  return (
    <>
      <div className="chips"><span className="chip lime">Kapanış</span></div>
      <h1 className="lesson-title">
        Okulda gördüğümüz <span className="hl">matematik</span>, yolda ve gökyüzünde
      </h1>
      <p className="lesson-lead">
        Bu sitedeki her simülasyon gerçek formüllerle tarayıcıda canlı hesaplandı. Otonom araç tek bir sihirli formül değil,
        sınıfta öğrendiğimiz konuların birlikte çalışmasıdır.
      </p>
      <div style={{ overflowX: "auto", marginTop: 20 }}>
        <table className="maptable">
          <thead>
            <tr><th>Sistem</th><th>Kullanılan matematik</th><th>Hangi derste?</th></tr>
          </thead>
          <tbody>
            {OZET.map((o) => (
              <tr key={o.sistem}>
                <td><span className={"tag " + o.team}>{o.team === "kara" ? "Kara" : "Hava"}</span>{o.sistem}</td>
                <td>{o.mat}</td>
                <td>{o.ders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Reveal>
        <div className="card lime" style={{ marginTop: 40, textAlign: "center", padding: "56px 26px" }}>
          <div style={{ fontSize: "clamp(48px, 7vw, 96px)", fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>
            <SplitText text="Teşekkürler!" />
          </div>
          <p style={{ fontSize: 22, margin: "16px 0 0" }}>Sorularınızı bekliyoruz.</p>
          <p style={{ margin: "14px 0 0", fontWeight: 600 }}>
            {SUNUCULAR.kara2} · {SUNUCULAR.kara1} · {SUNUCULAR.hava2} · {SUNUCULAR.hava1}
          </p>
        </div>
      </Reveal>
      <div className="footer">{OKUL} · {TARIH}</div>
    </>
  );
}
