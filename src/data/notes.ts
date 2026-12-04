// ✏️ SUNUM NOTLARI
// burada: ekranda herkesin göreceği tek cümle ("Matematik burada" şeridi)
// goster: sunum sırasında ekranda ne yapacağız (tıklama sırası)
// soyle: ne söyleyeceğiz (sade, formülsüz)
// Sitede sağ üstteki "Konuşma notları" düğmesi veya N tuşu ile açılır.

export type Not = { burada: string; goster: string[]; soyle: string[] };

export const NOTLAR: Record<string, Not> = {
  home: {
    burada: "Otonom bir araç her saniye beş soru sorar: Ne var? Ne kadar uzakta? Neredeyim? Nereden gideyim? Ne kadar çevireyim?",
    goster: ["Sağdaki animasyonu gösterin: araba yayaya duruyor, drone kuşun üstünden geçiyor.", "Ders kartlarını kısaca gösterin, sonra → tuşuyla devam edin."],
    soyle: [
      "Tesla, TOGG, BYD gibi araçlar ve teslimat dronları her saniye yüzlerce hesap yapıyor.",
      "Bugün formül ezberletmeyeceğiz. Her şeyi canlı simülasyonda göstereceğiz.",
      "Ekranda “∑” işaretini gördüğünüz her yer: “Matematik burada çalışıyor.”",
    ],
  },
  surus: {
    burada: "Araba bir nesnenin insan mı, kuş mu, kutu mu olduğunu kesin bilmez; olasılığını hesaplar. Emin değilse insanmış gibi davranır.",
    goster: ["“Yaya geçsin”e basın: olasılık çubuklarının arttığını gösterin.", "“Yolda kuş”: araç durmuyor, sadece yavaşlıyor.", "“Yolda kutu”: şerit değiştiriyor."],
    soyle: [
      "Uzaktayken araç kararsız: %40 insan, %30 kuş gibi. Yaklaştıkça %95'e çıkıyor.",
      "Güvenlik kuralı: insan olma ihtimali %35'i geçerse araç durur.",
      "Fren kararı tek bir bölmeye dayanıyor: mesafe bölü hız = çarpışmaya kalan süre.",
    ],
  },
  surus3d: {
    burada: "Öndeki araca göre gaz-fren tek bir formülle hesaplanır: istenen mesafe gerçek mesafeden büyükse fren, küçükse gaz.",
    goster: ["Önce “Otoyol”da birkaç saniye izletin, üstteki “Şu an hesaplanan” kutusunu gösterin.", "2 (Yoğun trafik) → şerit değiştirmeyi gösterin.", "3 (Yaya geçidi) ve 4 (Kırmızı ışık): durmayı gösterin.", "Kamerayı “Kuşbakışı”na alın, sonra “Sürücü”."],
    soyle: [
      "Bu ekran gerçek otonom araç ekranlarına benziyor. Yeşil şerit aracın planladığı yol.",
      "Araç şerit değiştirirken direksiyonu sert kırmıyor; yolcu sarsılmasın diye yumuşak bir eğri çiziyor.",
      "Bu 3B görüntünün kendisi bile matematik: uzaktaki şeyler, uzaklığa bölündükleri için küçük görünüyor.",
    ],
  },
  sensorler: {
    burada: "Her sensör başka bir formülle ölçer. Bilgisayar hepsini birleştirir ve hatası küçük olan sensöre daha çok güvenir.",
    goster: ["Aracı döndürün, “Parçalarına ayır”a basın.", "Sırayla Ön kamera → Radar → LiDAR → Ultrasonik'i seçin.", "“Tüm kapsama alanları”: aracın etrafında kör nokta kalmıyor."],
    soyle: [
      "Kamera rengi ve şekli görür, radar mesafe ve hızı ölçer, LiDAR 3B şekil çıkarır.",
      "Park sensörü sesle ölçer: ses gidip dönene kadar geçen süre × ses hızı ÷ 2.",
      "Hiçbiri tek başına yetmez; birleştirince araç 360° görür.",
    ],
  },
  vektor: {
    burada: "Hız bir oktur. Oku sinüs ve kosinüsle ikiye ayırınca aracın bir sonraki anda nerede olacağını buluruz.",
    goster: ["“Daire çiz”e basın: yeşil okun (V) dönmesini ve beyaz parçaların değişmesini gösterin.", "Sağdaki “Koni, aracın gözünden” kutusu: araç dönünce koni “solda”dan “sağda”ya geçiyor."],
    soyle: [
      "Aracın hızı bir ok: ne kadar hızlı ve hangi yöne.",
      "Bu oku yatay ve dikey parçalara ayırmak için cos ve sin kullanırız.",
      "Araç dünyayı kendi gözünden görür; haritayla arasındaki çeviri bir dönme matrisi.",
    ],
  },
  gorme: {
    burada: "Bilgisayar için fotoğraf, sayılardan oluşan bir tablodur. Kenar bulmak, bu sayıları komşularıyla çarpıp toplamaktır.",
    goster: ["“Sayıları göster”e basın: resim aslında sayı.", "“Taramayı izle”: filtre resmin üzerinde kayıyor.", "Nöronda “Direk”e basın: uzun ama hareket etmiyor → insan değil."],
    soyle: [
      "Kamera bir resim değil, binlerce sayı görür.",
      "3×3'lük küçük bir tablo resmin üzerinde kayar; parlaklık değişen yerler, yani kenarlar ortaya çıkar.",
      "Yapay zekâ bu tablolardaki sayıları kendisi öğrenir.",
    ],
  },
  mesafe: {
    burada: "Mesafe = ışık hızı × süre ÷ 2. İkiye bölüyoruz çünkü ışık gidip geri dönüyor.",
    goster: ["Haritada bir arabaya tıklayın: süreyi nanosaniye olarak gösterin.", "“Gerçek dünyayı gizle”: araç dünyayı sadece noktalar olarak görür."],
    soyle: [
      "LiDAR lazer gönderir ve geri dönme süresini ölçer.",
      "20 metredeki bir arabadan ışık yaklaşık 133 nanosaniyede geri döner.",
      "Saniyede binlerce ölçüm, aracın etrafını bir nokta bulutuna çevirir.",
    ],
  },
  konum: {
    burada: "İki hatalı bilginin akıllı ortalaması, ikisinden de doğrudur. Hangisine ne kadar güveneceğimize bir sayı (K) karar verir.",
    goster: ["Filtreyi kapatın: kırmızı çizgi zikzak çiziyor.", "Filtreyi açın: yeşil çizgi düzgün.", "“Tünele gir”: GPS yokken araç tahminle devam ediyor, daire büyüyor."],
    soyle: [
      "GPS birkaç metre yanılabilir, araç kendi hesabıyla da kayabilir.",
      "Kalman filtresi ikisini birleştirir. GPS kötüleşince ona daha az güvenir.",
      "Yeşil daire aracın “ne kadar emin olduğunu” gösterir.",
    ],
  },
  yol: {
    burada: "Her kareye bir puan: gelinen yol + kalan tahmini. En düşük puanlı kareden devam edilir.",
    goster: ["Önce Dijkstra, sonra A* çalıştırın: tablodaki kare sayılarını karşılaştırın.", "Haritaya tıklayıp bir yolu kapatın, tekrar bulun."],
    soyle: [
      "Şehir, bilgisayar için noktalar ve çizgilerden oluşan bir ağdır.",
      "A* hedefin yönünü bildiği için boşuna her yere bakmaz.",
      "İkisi aynı yolu bulur ama A* çok daha az iş yapar.",
    ],
  },
  direksiyon: {
    burada: "Direksiyon açısı = şimdiki hata + birikmiş hata + hatanın hızı. Bu üçünün toplamına PID denir.",
    goster: ["“Sadece P”: araç zikzak çiziyor.", "“P + D”: zikzak yumuşuyor.", "Yan rüzgârı açın, sonra “PID”."],
    soyle: [
      "Sadece “ne kadar uzaktayım”a bakarsak hep hedefin üstünden geçeriz.",
      "“Ne kadar hızlı yaklaşıyorum”u da ekleyince yumuşak bir dönüş elde ederiz.",
      "Aynı formül evdeki klimada ve fırının termostatında da var.",
    ],
  },
  fren: {
    burada: "Fren mesafesi hızın karesiyle büyür: hız 2 katına çıkarsa fren mesafesi 4 katına çıkar.",
    goster: ["70 km/sa, kuru yol, insan sürücü → Başlat.", "Aynısı “Otonom sistem” ile.", "Yolu “Islak” yapın ve tekrar."],
    soyle: [
      "Durma mesafesi iki parça: karar verene kadar gidilen yol + fren yolu.",
      "Otonom sistemin avantajı karar süresinin kısa olması.",
      "Grafikteki eğri düz değil, bükülüyor: çünkü hızın karesi var.",
    ],
  },
  ucus: {
    burada: "Drone'un elinde sadece itki var. İtki ağırlıktan büyükse yükselir, eşitse asılı kalır, küçükse alçalır.",
    goster: ["Yeşil “Kuvvet dengesi” kartını gösterin.", "“Kuş gönder”: olasılık ve kaçınma.", "“Paket ağırlığı”nı artırın: itki ve batarya."],
    soyle: [
      "Kalkış, seyir, kaçınma, iniş: hepsi aynı karşılaştırmaya dayanıyor: itki mi büyük, ağırlık mı?",
      "Kuş mu drone mu? Kanat çırpıyorsa kuş, düzgün uçuyorsa drone.",
      "İnişte yere yaklaştıkça yavaşlıyor; böylece yere sertçe çarpmıyor.",
    ],
  },
  ucus3d: {
    burada: "Rota, altındaki en yüksek binanın 12 metre üstünden çizilir. Engel çok yaklaşırsa drone 14 metre tırmanır.",
    goster: ["“Normal” teslimatı birkaç saniye izletin: rota çizgisi ve “Şu an hesaplanan”.", "2 (Kuş sürüsü): kaçınma.", "4 (Rüzgâr): drone'un yana yattığını gösterin.", "Kamerayı “Drone gözü”ne alın."],
    soyle: [
      "Drone kalkmadan önce şehrin bina yüksekliklerine bakıp irtifasını planlıyor.",
      "Kuş sürüsünün nereden geçeceğini hesaplayıp ona göre tırmanıyor.",
      "Rüzgâr varsa yere göre hız, drone'un hızı ile rüzgârın toplamı oluyor.",
    ],
  },
  denge: {
    burada: "Havada durmak = itki ağırlığa eşit. Bir yöne gitmek için drone o yöne eğilir.",
    goster: ["“Ani esinti”: drone kendini düzeltiyor.", "Denge sistemini kapatın: düşüyor.", "Ekrana tıklayın: drone oraya gidiyor."],
    soyle: [
      "Drone'un direksiyonu yok. Bir tarafın motorunu hızlandırıp eğilir, eğilince o yöne gider.",
      "Denge sistemi saniyede yüzlerce kez küçük düzeltmeler yapar.",
      "Kapatınca en küçük hata büyüyüp drone'u düşürür.",
    ],
  },
  yonelim: {
    burada: "Drone'un yönü üç açıyla anlatılır. Üçünü birleştiren tabloya dönme matrisi denir.",
    goster: ["Roll, pitch, yaw sürgülerini sırayla oynatın.", "Matristeki sayıların canlı değiştiğini gösterin.", "“Gimbal kilidi” düğmesi."],
    soyle: [
      "Yana yatma, öne eğilme, kendi etrafında dönme.",
      "Telefonunuzu çevirince ekranın dönmesi de aynı matematik.",
      "Matrisin son sütunu itkinin nereye baktığını söyler.",
    ],
  },
  fuzyon: {
    burada: "Kısa vadede jiroskopa, uzun vadede ivmeölçere güven: ikisinin ağırlıklı ortalaması doğru açıyı verir.",
    goster: ["Gri çizginin (jiroskop) yavaşça kaydığını gösterin.", "Kırmızının (ivmeölçer) titrediğini gösterin.", "Yeşil (füzyon) ikisinin iyi yanını alıyor."],
    soyle: [
      "İki sensör de kusurlu ama kusurları farklı.",
      "Birleştirince kusurlar birbirini götürüyor.",
      "Kara ekibinin Kalman filtresiyle aynı fikir.",
    ],
  },
  ruzgar: {
    burada: "Yere göre hız = drone'un hızı + rüzgârın hızı. Hedefe düz gitmek için burun biraz rüzgâra çevrilir.",
    goster: ["Üç stratejiyi sırayla uçurun.", "Tablodaki süreleri karşılaştırın."],
    soyle: [
      "Burnunu hedefe çevirmek yetmez; rüzgâr drone'u yana iter.",
      "Vektörleri toplayınca doğru açıyı buluyoruz; drone dümdüz gidiyor.",
      "Pilotlar buna “rüzgâr düzeltme açısı” der.",
    ],
  },
  kapanis: {
    burada: "Otonom araç tek bir sihirli formül değil; sınıfta öğrendiğimiz konuların birlikte çalışmasıdır.",
    goster: ["Tabloyu yukarıdan aşağı kısaca okuyun.", "Teşekkür ve sorular."],
    soyle: [
      "Lineer cebir, olasılık, kalkülüs, fizik: hepsi bu araçların içinde.",
      "Dinlediğiniz için teşekkürler, sorularınızı alalım.",
    ],
  },
};
