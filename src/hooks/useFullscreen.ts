import { useEffect, useState, type RefObject } from "react";

/**
 * Simülatörü tam ekran yapar.
 * 1) Önce tarayıcının gerçek tam ekranını dener (requestFullscreen).
 * 2) Tarayıcı izin vermezse (ör. site bir çerçevenin/iframe'in içinde açıldıysa)
 *    "sayfa içi tam ekran"a geçer: simülatör tüm pencereyi kaplar. Esc ile çıkılır.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [gercek, setGercek] = useState(false); // tarayıcının tam ekranı
  const [sahte, setSahte] = useState(false); // sayfa içi tam ekran

  useEffect(() => {
    const f = () => setGercek(document.fullscreenElement === ref.current && !!ref.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.toggle("sim-max", sahte);
    document.body.classList.toggle("sim-max-acik", sahte);
    if (!sahte) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setSahte(false); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); el.classList.remove("sim-max"); document.body.classList.remove("sim-max-acik"); };
  }, [sahte, ref]);

  const acik = gercek || sahte;

  const degistir = async () => {
    if (sahte) { setSahte(false); return; }
    if (document.fullscreenElement) { await document.exitFullscreen().catch(() => {}); return; }
    const el = ref.current;
    if (!el) return;
    try {
      if (!document.fullscreenEnabled || !el.requestFullscreen) throw new Error("izin yok");
      await el.requestFullscreen();
    } catch {
      setSahte(true); // tarayıcı izin vermedi → sayfa içi tam ekran
    }
  };

  return { acik, degistir };
}
