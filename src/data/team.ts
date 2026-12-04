// ✏️ SUNUCU İSİMLERİNİ BURADAN DEĞİŞTİREBİLİRSİNİZ.
// Sitede görünen tüm isimler bu dosyadan gelir.

export type Team = "kara" | "hava";

export const SUNUCULAR = {
  kara1: "Doğu", // Canlı Sürüş + Görme + Mesafe + Konum
  kara2: "Arda", // Yol bulma + Direksiyon + Fren
  hava1: "Sude", // Canlı Uçuş + Havada durmak + Yönelim
  hava2: "Ayşenur", // Sensör füzyonu + Rüzgârda rota
};

export const OKUL = "İstanbul Gedik Üniversitesi · Bilgisayar Mühendisliği";
export const TARIH = "15 Aralık 2026";

/** İsmin baş harfi (avatar için) */
export const basHarf = (ad: string) => ad.trim().charAt(0).toLocaleUpperCase("tr-TR");
