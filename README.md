# DriveX · Otonom Araçların Matematiği

Canlı site: https://drivex-kappa-flax.vercel.app

İstanbul Gedik Üniversitesi · 15 Aralık 2026 sunumu — Arda, Doğu, Ayşenur, Sude.

15 Aralık sunumu için interaktif web sitesi. **React + TypeScript + Vite** ile yazıldı.
Kara (otomobil) ve Hava (drone) olmak üzere 2 canlı panel, 2 adet 3B simülatör (Blueline benzeri sürüş + uçuş), 10 ders ve 15 etkileşimli deney içerir. Tasarım: sol menülü dashboard + Positivus tarzı limon/lacivert tek renk paleti.

---

## 1. Bilgisayarına bir kere kur (sadece ilk sefer)

1. **Node.js** indir ve kur: https://nodejs.org → "LTS" yazan sürüm (22 veya üstü).
2. Kurulduğunu kontrol et. Terminali (Windows'ta "Komut İstemi" veya VS Code terminali) aç ve yaz:
   ```
   node -v
   ```
   `v22...` gibi bir şey yazıyorsa tamam.

## 2. Projeyi çalıştır

Terminalde proje klasörüne gir (`cd otonom-matematik`), sonra:

```
npm install      ← sadece ilk sefer: gerekli paketleri indirir (internet gerekir)
npm run dev      ← siteyi başlatır
```

Terminalde `http://localhost:5173` gibi bir adres çıkar. Tarayıcıda aç. Kodda bir şeyi değiştirip kaydettiğinde site kendiliğinden yenilenir.

## 3. Sunum günü (internet olmadan)

```
npm run build
npm run preview
```

`build` komutu siteyi `dist/` klasörüne hazırlar. `preview` komutu onu internetsiz çalıştırır.
Yedek olarak **`sunum-tek-dosya.html`** dosyası da var: çift tıklayınca internetsiz açılır, hiçbir kurulum istemez.

**Klavye kısayolları**

| Tuş | Ne yapar |
|---|---|
| → / ← | Sonraki / önceki sayfa |
| N | Konuşma notlarını aç / kapat (sunucu için: ne gösterilecek, ne söylenecek) |
| 1–8 | 3B simülatörde senaryo seç |
| Boşluk | 3B simülatörü duraklat |
| H | 3B simülatörde panelleri gizle (temiz görüntü) |

**Sunum sırasında:** Klavyede **→ / ←** (veya PageDown / PageUp) tuşlarıyla sayfalar arasında geçebilirsiniz. Sol üstteki ☰ düğmesi menüyü daraltır, ekranda daha çok yer kalır.

---

## Klasör yapısı (nerede ne var?)

```
src/
├── App.tsx                 ← Sayfa geçişleri (#/sayfa-adı) ve klavye (← →)
├── theme.ts                ← ✏️ TEK RENK PALETİ (limon + lacivert) — canvas çizimleri
├── styles.css              ← ✏️ Tasarım: kartlar, düğmeler, menü (en üstte renkler)
├── data/
│   ├── team.ts             ← ✏️ SUNUCU İSİMLERİ
│   ├── notes.ts            ← ✏️ KONUŞMA NOTLARI + "Matematik burada" cümleleri
│   └── lessons.tsx         ← ✏️ Bütün sayfalar: başlık, yazılar, "bu bölümde" listesi
├── components/
│   ├── Sidebar.tsx         ← Sol menü (daraltılabilir)
│   ├── Landing.tsx         ← Ana sayfa (giriş animasyonu, ders kartları, ekip)
│   ├── LessonPage.tsx      ← Ders sayfası düzeni
│   ├── Closing.tsx         ← Kapanış sayfası
│   ├── fx.tsx              ← React Bits tarzı animasyonlar (SplitText, CountUp, Magnet...)
│   ├── Icons.tsx           ← Çizgi ikonlar
│   ├── Stage.tsx           ← Animasyonlu çizim tuvali (canvas)
│   ├── Controls.tsx        ← Sürgü, düğme, değer kutusu
│   ├── Layout.tsx          ← Deney kartı, "Matematiği aç" kartı
│   └── Tex.tsx             ← Formül yazdırma (KaTeX)
├── assets/fonts/           ← DM Sans yazı tipi (internetsiz çalışsın diye içeride)
├── sim3d/                  ← 3B SİMÜLATÖRLER (kütüphanesiz, kendi 3B motorumuz)
│   ├── engine.ts           ← Mini 3B motor: perspektif izdüşüm, kırpma, ressam algoritması
│   ├── CarSim3D.tsx        ← 3B sürüş: IDM takip, MOBIL şerit değiştirme, polinom yol, Pure Pursuit
│   └── DroneSim3D.tsx      ← 3B uçuş: rota planı, itki vektörü, kaçınma, rüzgâr, iniş
└── demos/
    ├── kara/
    │   ├── DriveScene.tsx        CANLI SÜRÜŞ PANELİ (gaz/fren/dur, insan-kuş-cansız-araç algılama)
    │   ├── ConvolutionDemo.tsx   01 Görme (konvolüsyon)
    │   ├── NeuronDemo.tsx        01 Görme (yapay nöron)
    │   ├── LidarDemo.tsx         02 Mesafe
    │   ├── KalmanDemo.tsx        03 Konum
    │   ├── AStarDemo.tsx         04 Yol bulma
    │   ├── PIDDemo.tsx           05 Direksiyon
    │   └── BrakeDemo.tsx         06 Fren
    └── hava/
        ├── FlightScene.tsx       CANLI UÇUŞ PANELİ (kalkış, kaçınma, iniş, teslimat)
        ├── DroneHoverDemo.tsx    07 Havada durmak
        ├── AttitudeDemo.tsx      08 Yönelim
        ├── SensorFusionDemo.tsx  09 Sensör füzyonu
        └── WindNavDemo.tsx       10 Rüzgârda rota
```

## Kim neyi sunuyor?

| Sunucu | Bölümler |
|---|---|
| Kara 1 | Canlı Sürüş Paneli · 3B Sürüş Simülatörü · 01 Görme · 02 Mesafe · 03 Konum |
| Kara 2 | 04 Yol bulma · 05 Direksiyon · 06 Fren |
| Hava 1 (Sude) | Canlı Uçuş Paneli · 3B Uçuş Simülatörü · 07 Havada durmak · 08 Yönelim |
| Hava 2 (Ayşe) | 09 Sensör füzyonu · 10 Rüzgârda rota |

## Sık yapılacak değişiklikler

- **İsim değiştirmek:** `src/data/team.ts`
- **Bir sayfanın yazısını değiştirmek:** `src/data/lessons.tsx`
- **Renkleri değiştirmek:** `src/styles.css` en üstteki `:root` ve `src/theme.ts` (ikisi aynı renkleri kullanır)
- **Animasyonlar:** `src/components/fx.tsx`. React Bits'in orijinal bileşenlerini kullanmak isterseniz reactbits.dev'den kopyalayıp bunların yerine koyabilirsiniz.

3B araç modeli: "Car", yazan Dharmendra Chejara (Spline Community, CC BY 4.0 lisanslı): https://community.spline.design/file/99af1a3e-b637-41a8-84d3-a01c549e8c54. Spline önizlemesinden alınan geometri sadeleştirildi, tekerlekler yerleştirildi ve yeniden renklendirildi; sonuç `src/sim3d/arabaModel.ts` dosyasında. (`glb_to_ts.py` başka bir GLB modelini aynı biçime çevirmek için duruyor.)

Yazı tipi: DM Sans (SIL Open Font License, lisansı `src/assets/fonts/OFL-DMSans.txt`).

## Tasarım kaynakları ve lisanslar
- Formül kartlarındaki dönen ışıklı çerçeve: uiverse.io "Card" (bhaveshxrawat) tasarımından esinlenildi, MIT lisansı. Dönen çubuk yerine `conic-gradient` kullanıldı, böylece her kart boyutunda ışık ortalı döner.
- Giriş ekranı ve ana sayfadaki "Hyperspeed" ışık yolu ile "Specular" cam düğme: React Bits'teki bileşenlerin görünümünden esinlenilerek sıfırdan, kütüphanesiz yazıldı (`src/components/Hyperspeed.tsx`, `SpecularButton.tsx`).
- Yazı tipleri: DM Sans, Bricolage Grotesque, JetBrains Mono (hepsi SIL Open Font License; lisans metinleri `src/assets/fonts/` içinde).
