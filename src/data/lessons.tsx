import type { ReactNode } from "react";
import type { IconName } from "../components/Icons";
import { SUNUCULAR } from "./team";

import { DriveScene } from "../demos/kara/DriveScene";
import { CarSim3D } from "../sim3d/CarSim3D";
import { SensorCar3D } from "../sim3d/SensorCar3D";
import { VectorDemo } from "../demos/kara/VectorDemo";
import { ConvolutionDemo } from "../demos/kara/ConvolutionDemo";
import { NeuronDemo } from "../demos/kara/NeuronDemo";
import { LidarDemo } from "../demos/kara/LidarDemo";
import { KalmanDemo } from "../demos/kara/KalmanDemo";
import { AStarDemo } from "../demos/kara/AStarDemo";
import { PIDDemo } from "../demos/kara/PIDDemo";
import { BrakeDemo } from "../demos/kara/BrakeDemo";
import { FlightScene } from "../demos/hava/FlightScene";
import { DroneSim3D } from "../sim3d/DroneSim3D";
import { DroneHoverDemo } from "../demos/hava/DroneHoverDemo";
import { AttitudeDemo } from "../demos/hava/AttitudeDemo";
import { SensorFusionDemo } from "../demos/hava/SensorFusionDemo";
import { WindNavDemo } from "../demos/hava/WindNavDemo";

export type Group = "genel" | "kara" | "hava" | "son";

export type Page = {
  id: string;
  group: Group;
  nav: string; // sol menüde görünen kısa ad
  icon: IconName;
  no?: string; // "01" gibi ders numarası
  live?: boolean; // canlı panel mi?
  presenter?: string;
  title?: string;
  mark?: string; // başlıkta limonla vurgulanacak kelime
  lead?: string;
  learn?: string[];
  math?: string[];
  real?: string;
  demos?: { title: string; sub: string; el: () => ReactNode; full?: boolean }[];
};

export const PAGES: Page[] = [
  { id: "home", group: "genel", nav: "Ana sayfa", icon: "home" },

  /* ============================ KARA ============================ */
  {
    id: "surus", group: "kara", nav: "Canlı Sürüş Paneli", icon: "dash", live: true, presenter: SUNUCULAR.kara1,
    title: "Araç yolda ne görüyor, nasıl karar veriyor?", mark: "karar",
    lead: "Önce bütün sistemi çalışırken izleyelim. Araç gaza basıyor, yavaşlıyor, duruyor, şerit değiştiriyor. Önüne çıkanın insan mı, kuş mu, cansız bir şey mi olduğunu olasılıkla hesaplıyor.",
    learn: ["Araç bir nesneyi nasıl “insan” ya da “kuş” diye ayırt eder?", "Ne zaman fren, ne zaman gaz: çarpışmaya kalan süre", "Takip mesafesi ve şerit değiştirme kararı"],
    math: ["Olasılık", "Gauss dağılımı", "TTC = d / v", "a = v² / 2d", "v ← v + a·Δt"],
    real: "Acil fren (AEB), adaptif hız sabitleyici (ACC) ve şerit değiştirme asistanı bu panelde gördüğünüz kararların gerçek hâlleridir. Tesla, TOGG, BYD gibi araçlardaki sürüş destek sistemleri saniyede onlarca kez benzer hesaplar yapar.",
    demos: [{ title: "Bir otonom aracın beyni: canlı panel", sub: "Senaryo seç ya da otomatik akışı izle. Alttaki kartlar aracın o anki hesaplarını gösterir.", el: () => <DriveScene />, full: true }],
  },
  {
    id: "surus3d", group: "kara", nav: "3B Sürüş Simülatörü", icon: "car", live: true, presenter: SUNUCULAR.kara1,
    title: "Direksiyonu bilgisayara verelim: 3B simülatör", mark: "3B simülatör",
    lead: "Gerçek otonom araç ekranlarına benzeyen bir simülatör. Araç trafikte kendi kendine gidiyor, öndekini takip ediyor, şerit değiştiriyor, yayaya ve kırmızı ışığa duruyor. Ekrandaki “∑” balonları o an hangi formülün çalıştığını gösteriyor.",
    learn: ["Öndeki araca göre gaz/fren: IDM formülü", "Ne zaman şerit değiştirilir? (kazanç + güvenlik)", "Yumuşak şerit değişimi: 5. derece polinom", "3B görüntünün kendisi de matematik: x' = f·x / z"],
    math: ["IDM", "Polinom", "Pure Pursuit", "a = v²/2d", "Perspektif izdüşüm"],
    real: "Otoyol asistanları öndeki araca göre hız ayarlar, uygun boşluk bulunca şerit değiştirir. Simülatördeki IDM ve MOBIL modelleri trafik mühendisliğinde gerçek trafik akışını modellemek için kullanılır.",
    demos: [{ title: "Otonom sürüş simülatörü", sub: "Senaryo seç (klavyede 1–8), “Matematik burada” balonlarını aç. Kamerayı “Sürücü”ye alırsan aracın içinden bakarsın: direksiyon gerçek açıyla döner, ortadaki ekran o an çalışan formülü gösterir. Boşluk: duraklat · H: panelleri gizle · F: tam ekran.", el: () => <CarSim3D />, full: true }],
  },
  {
    id: "sensorler", group: "kara", nav: "Sensörler nerede?", icon: "radar", presenter: SUNUCULAR.kara1,
    title: "Araç dünyayı hangi gözlerle görüyor?", mark: "gözlerle",
    lead: "Bir otonom araçta kameralar, radarlar, LiDAR, ses dalgasıyla ölçen park sensörleri, GPS ve hareket sensörleri var. Aracı döndür, parçalarına ayır, bir sensöre tıklayıp neyi gördüğünü ve hangi matematiği kullandığını incele.",
    learn: ["Hangi sensör nerede, neyi ölçer?", "Her sensörün arkasındaki formül", "Neden tek sensör yetmez: sensör füzyonu"],
    math: ["Konvolüsyon", "d = c·t/2", "Doppler", "Küresel koordinat", "Ağırlıklı ortalama"],
    real: "Sensör sayısı ve türü üreticiye göre değişir: bazıları ağırlıklı olarak kameraya güvenir, bazıları LiDAR ve radarı da ekler. Amaç hep aynıdır: aracın etrafını 360° ve her havada görebilmek.",
    demos: [{ title: "Sensörlerine ayrılan araç", sub: "Sürükleyerek döndür, “Parçalarına ayır”a bas, sağdan bir sensör seç.", el: () => <SensorCar3D /> }],
  },
  {
    id: "vektor", group: "kara", nav: "Hareket ve vektörler", icon: "route", presenter: SUNUCULAR.kara1,
    title: "Araç nasıl hareket eder? Vektörler!", mark: "Vektörler!",
    lead: "Aracın hızı bir ok (vektör) gibidir: bir büyüklüğü ve bir yönü var. Bu oku yatay ve dikey parçalarına ayırınca, aracın bir sonraki anda nerede olacağını sinüs ve kosinüsle hesaplarız.",
    learn: ["Durum vektörü [x, y, ψ]", "V'yi bileşenlerine ayırmak: V·cosψ ve V·sinψ", "Haritadaki bir noktayı aracın gözünden görmek (dönme matrisi)"],
    math: ["Vektörler", "sin / cos", "Dönme matrisi", "Bisiklet modeli"],
    real: "Navigasyon ve yol planlama, aracın konumunu her an bu formüllerle tahmin eder. GPS bir anlığına kaybolsa bile araç hızından ve yönünden nerede olduğunu hesaplamaya devam eder.",
    demos: [{ title: "Hız vektörü ve koordinat eksenleri", sub: "Hızı ve direksiyonu değiştir; ya da “Daire çiz” / “8 çiz” ile otomatik sürüşü izle.", el: () => <VectorDemo /> }],
  },
  {
    id: "gorme", group: "kara", nav: "Görme", icon: "eye", no: "01", presenter: SUNUCULAR.kara1,
    title: "Önümde ne var?", mark: "ne var",
    lead: "Kamera bir fotoğraf çeker ama bilgisayar resim görmez, sayı görür. Önce sayılardan kenarları bulur, sonra bu kenarlardan “bu bir yaya” kararını çıkarır.",
    learn: ["Resim neden aslında bir sayı tablosudur (matris)?", "Filtre ile kenar bulma: konvolüsyon", "Tek bir yapay nöron nasıl karar verir?"],
    math: ["Matris", "Konvolüsyon", "Ağırlıklı toplam", "Sigmoid"],
    real: "Şerit takip ve acil fren sistemleri kamera görüntüsünü bu tür yapay sinir ağlarıyla işler. Ağlar her karede milyonlarca çarpma-toplama yapar.",
    demos: [
      { title: "Bilgisayar resmi nasıl görür?", sub: "Fareyi soldaki resmin üzerinde gezdir: 3×3'lük filtre o bölgedeki 9 sayıyı çarpıp topluyor.", el: () => <ConvolutionDemo /> },
      { title: "Tek bir yapay nöron: “Bu bir yaya mı?”", sub: "Örneklere tıkla ya da sürgüleri oynat.", el: () => <NeuronDemo /> },
    ],
  },
  {
    id: "mesafe", group: "kara", nav: "Mesafe", icon: "radar", no: "02", presenter: SUNUCULAR.kara1,
    title: "O şey ne kadar uzakta?", mark: "uzakta",
    lead: "LiDAR saniyede binlerce lazer ışını gönderir ve her birinin geri dönme süresini ölçer. Işık çok hızlı olduğu için bu süreler nanosaniyeler kadar kısadır.",
    learn: ["Işığın gidiş-dönüş süresinden mesafe", "Açı + mesafe → harita noktası (trigonometri)", "Radar hızı nasıl ölçer (Doppler)?"],
    math: ["d = c·t / 2", "sin / cos", "Doppler"],
    real: "Bazı üreticiler LiDAR + radar + kamerayı birlikte kullanır, bazıları ağırlıklı olarak kameraya güvenir. Amaç aynıdır: çevrenin 3B mesafe haritasını çıkarmak.",
    demos: [{ title: "LiDAR ile dünyayı noktalarla görmek", sub: "“Gerçek dünyayı gizle” düğmesine bas: araç dünyayı sadece bu noktalar olarak görür.", el: () => <LidarDemo /> }],
  },
  {
    id: "konum", group: "kara", nav: "Konum", icon: "pin", no: "03", presenter: SUNUCULAR.kara1,
    title: "Ben tam olarak neredeyim?", mark: "neredeyim",
    lead: "GPS birkaç metre şaşabilir, tünelde ise hiç çalışmaz. Araç kendi hız hesabıyla GPS'i birleştirerek, ikisinden de daha doğru bir tahmin üretir.",
    learn: ["Hatalı iki bilgiden daha doğru bir sonuç", "Kalman kazancı: “kime ne kadar güveneyim?”", "GPS yokken tahminle devam etmek"],
    math: ["Olasılık", "Varyans", "Kalman filtresi"],
    real: "Navigasyon sistemleri GPS'i tekerlek hızı, jiroskop ve kamera ile birleştirir. Kalman filtresi Apollo uzay programından beri kullanılan klasik bir yöntemdir.",
    demos: [{ title: "Kalman filtresi: iki hatalı bilgiden doğru sonuç", sub: "Filtreyi kapat-aç, GPS hatasını büyüt, tünele gir.", el: () => <KalmanDemo /> }],
  },
  {
    id: "yol", group: "kara", nav: "Yol bulma", icon: "route", no: "04", presenter: SUNUCULAR.kara2,
    title: "Hangi yoldan gideyim?", mark: "yoldan",
    lead: "Şehir haritası bilgisayar için kavşaklardan ve yollardan oluşan bir graftır. Araç en kısa yolu bulmak için her kareye “gelinen yol + kalan tahmini” puanı verir.",
    learn: ["Harita = graf (düğüm + kenar)", "A*: f = g + h ile akıllı arama", "Dijkstra ile karşılaştırma"],
    math: ["Graf", "En kısa yol", "Sezgisel h(n)"],
    real: "Navigasyon uygulamaları şehir ölçeğinde graf algoritmaları kullanır. Otonom araç ayrıca birkaç saniye ileriyi planlayan bir yerel planlayıcıyla engellerden kaçar.",
    demos: [{ title: "A* algoritması ile en kısa yol", sub: "Haritaya tıklayıp sürükleyerek yolları kapat, sonra yolu tekrar bul.", el: () => <AStarDemo /> }],
  },
  {
    id: "direksiyon", group: "kara", nav: "Direksiyon", icon: "wheel", no: "05", presenter: SUNUCULAR.kara2,
    title: "Direksiyonu ne kadar çevireyim?", mark: "çevireyim",
    lead: "Araç şerit ortasından ne kadar saptığını ölçer ve bu hatayı sıfırlamaya çalışır. Bunu yapan formül PID: şimdiki hataya, geçmiş hataya ve hatanın değişim hızına bakar.",
    learn: ["P: şimdiki hata", "I: birikmiş hata (integral)", "D: hatanın hızı (türev)"],
    math: ["Türev", "İntegral", "PID"],
    real: "Şerit takip asistanları, adaptif hız sabitleyiciler ve hatta evlerdeki klimalar PID mantığıyla çalışır.",
    demos: [{ title: "PID ile şeritte kalmak", sub: "Önce “Sadece P” ile zikzağı izle, sonra D ekle, sonra yan rüzgârı aç.", el: () => <PIDDemo /> }],
  },
  {
    id: "fren", group: "kara", nav: "Fren", icon: "brake", no: "06", presenter: SUNUCULAR.kara2,
    title: "Durabilecek miyim?", mark: "Durabilecek",
    lead: "Bütün zincir burada birleşir: gör, ölç, karar ver, frene bas. Toplam durma mesafesi tepki süresine ve hızın karesine bağlıdır.",
    learn: ["Tepki mesafesi + fren mesafesi", "Hız 2 katına çıkınca fren mesafesi neden 4 katına çıkar?", "En yüksek güvenli hız (ikinci derece denklem)"],
    math: ["v²/(2μg)", "İkinci derece denklem", "Sürtünme"],
    real: "Otomatik acil fren sistemleri bu hesabı sürekli yapar. Cevap “duramam” ise sürücüden önce frene basar.",
    demos: [{ title: "Sen karar ver: Yaya aniden yola çıktı!", sub: "Hızı, yolu ve tepki veren kişiyi seç, sonra Başlat'a bas.", el: () => <BrakeDemo /> }],
  },

  /* ============================ HAVA ============================ */
  {
    id: "ucus", group: "hava", nav: "Canlı Uçuş Paneli", icon: "drone", live: true, presenter: SUNUCULAR.hava1,
    title: "Drone havada nasıl karar veriyor?", mark: "karar",
    lead: "Bir teslimat drone'u kalkıyor, binaların üstünden geçiyor, karşısına çıkanın kuş mu yoksa başka bir drone mu olduğunu anlayıp kaçıyor, sonra yavaşça inip paketi bırakıyor.",
    learn: ["Kalkış ve iniş: itki ile ağırlığın yarışı", "Kuş mu, drone mu, bina mı? (olasılık)", "Kaçınma kararı ve yumuşak iniş"],
    math: ["F = m·a", "T vs m·g", "TTC", "v = k·h", "Olasılık"],
    real: "Kargo ve tarım dronları bu adımların hepsini otomatik yapar. Uçuş kontrol kartı saniyede yüzlerce kez itki hesaplar.",
    demos: [{ title: "Bir teslimat görevi: canlı panel", sub: "Kuş ya da başka bir drone gönder, rüzgâr esintisi yolla, paket ağırlığını değiştir.", el: () => <FlightScene />, full: true }],
  },
  {
    id: "ucus3d", group: "hava", nav: "3B Uçuş Simülatörü", icon: "plane", live: true, presenter: SUNUCULAR.hava1,
    title: "Şehrin üstünde teslimat: 3B simülatör", mark: "3B simülatör",
    lead: "Teslimat drone'u şehrin üstünde kendi rotasını planlıyor: yüksek binaların üstünden geçiyor, kuş sürüsü ya da başka bir drone görünce tırmanıyor, rüzgâra karşı burnunu çeviriyor ve paketi yavaşça indiriyor.",
    learn: ["Rota planı: binaların 12 m üstü", "İtki vektörü: T = m·(a + g)", "Kaçınma: TTC < 6 s ise tırman", "Rüzgâr: vektör toplama · İniş: v = −k·h"],
    math: ["Vektörler", "F = m·a", "TTC = d / v", "v = −k·h", "Perspektif izdüşüm"],
    real: "Teslimat dronları kalkmadan önce bina yüksekliklerini içeren haritalarla rota planlar. Uçuş sırasında sensörleriyle beklenmedik engelleri görüp rotayı anında değiştirir.",
    demos: [{ title: "Otonom uçuş simülatörü", sub: "Senaryo seç (klavyede 1–6), paket ağırlığını ve rüzgârı değiştir, kamerayı “Drone gözü”ne al. Boşluk: duraklat · H: panelleri gizle · F: tam ekran.", el: () => <DroneSim3D />, full: true }],
  },
  {
    id: "denge", group: "hava", nav: "Havada durmak", icon: "plane", no: "07", presenter: SUNUCULAR.hava1,
    title: "Havada nasıl asılı kalırım?", mark: "asılı",
    lead: "Motorların toplam itkisi ağırlığa eşitse drone havada durur. Ama en küçük esinti bile onu devirmeye çalışır. Denge sistemi bunu saniyede yüzlerce kez düzeltir.",
    learn: ["Havada durmak: T = m·g", "Gitmek için eğilmek", "Tork ve PID ile denge"],
    math: ["F = m·a", "Tork", "PID"],
    real: "Kargo dronları, uçak otopilotları ve roket iniş sistemleri aynı prensiple çalışır: ölç, düzelt, tekrar et.",
    demos: [{ title: "Denge sistemi açık mı, kapalı mı?", sub: "Esinti gönder, yük ekle, ekrana tıklayıp hedef ver. Sonra denge sistemini kapat.", el: () => <DroneHoverDemo /> }],
  },
  {
    id: "yonelim", group: "hava", nav: "Yönelim", icon: "rotate", no: "08", presenter: SUNUCULAR.hava1,
    title: "Hangi yöne bakıyorum?", mark: "yöne",
    lead: "Havadaki bir aracın yönü üç açıyla anlatılır: yana yatma (roll), öne eğilme (pitch) ve kendi etrafında dönme (yaw). Bilgisayar bunları matrislerle hesaplar.",
    learn: ["Roll, pitch, yaw nedir?", "Dönme matrisi ve matris çarpımı", "Gimbal kilidi ve quaternion"],
    math: ["Dönme matrisi", "Trigonometri", "Matris çarpımı"],
    real: "Uçaklarda, dronlarda, telefonların ekran döndürmesinde ve VR gözlüklerde aynı dönme matematiği kullanılır.",
    demos: [{ title: "Roll, pitch, yaw ve dönme matrisi", sub: "Sürgülerle döndür, tuvali sürükleyerek etrafında dolaş.", el: () => <AttitudeDemo /> }],
  },
  {
    id: "fuzyon", group: "hava", nav: "Sensör füzyonu", icon: "chip", no: "09", presenter: SUNUCULAR.hava2,
    title: "Sensörlerime ne kadar güvenebilirim?", mark: "güvenebilirim",
    lead: "Jiroskop hızlı tepki verir ama zamanla kayar. İvmeölçer kaymaz ama motor titreşiminde titrer. İkisini akıllıca birleştirince doğru açı çıkar.",
    learn: ["Jiroskop neden kayar? (integral hatası)", "İvmeölçer neden titrer?", "Tamamlayıcı filtre ile birleştirme"],
    math: ["İntegral", "arctan", "Ağırlıklı ortalama"],
    real: "Her uçuş kontrol kartında ve her akıllı telefonda bir IMU çipi vardır. Uçuş yazılımları bu verileri tamamlayıcı filtre ya da Kalman filtresiyle birleştirir.",
    demos: [{ title: "İki kusurlu sensör, bir doğru açı", sub: "Kaymayı ve titreşimi değiştir, α ile güveni ayarla.", el: () => <SensorFusionDemo /> }],
  },
  {
    id: "ruzgar", group: "hava", nav: "Rüzgârda rota", icon: "wind", no: "10", presenter: SUNUCULAR.hava2,
    title: "Rüzgâra rağmen hedefe nasıl varırım?", mark: "Rüzgâra",
    lead: "Drone havaya göre uçar ama hava da hareket ediyor. Burnunu hedefe çevirmek yetmez. Rüzgârı vektör olarak hesaba katıp burnu biraz rüzgâra çevirmek gerekir.",
    learn: ["Yere göre hız = havaya göre hız + rüzgâr", "Rüzgâr düzeltme açısı", "Varış süresi ve batarya"],
    math: ["Vektör toplama", "sin / cos", "t = d / v"],
    real: "Pilotlar bu hesaba “rüzgâr düzeltme açısı” der. Teslimat dronları rotayı ve batarya ihtiyacını bu vektör hesabıyla planlar.",
    demos: [{ title: "Üç pilot, aynı rüzgâr", sub: "Üç stratejiyi de sırayla uçur, tabloda karşılaştır.", el: () => <WindNavDemo /> }],
  },

  { id: "kapanis", group: "son", nav: "Kapanış", icon: "flag" },
];

export const pageIndex = (id: string) => Math.max(0, PAGES.findIndex((p) => p.id === id));
