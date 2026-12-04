import { useEffect, useRef } from "react";

/* =====================================================================
   HYPERSPEED arka planı — React Bits "Hyperspeed" görünümünden esinlenildi,
   kütüphane kullanmadan 2B tuvalde yeniden yazıldı.
   Gece yolunda akan ışık izleri: soldan gelen araçlar (pembe/mor),
   sağda giden araçlar (camgöbeği/mavi), kenarda ışık direkleri.
   Matematik: her ışık noktası perspektifle ekrana taşınır  x' = f·x / z
   Fareye basılı tutunca (ya da boost ayarlanınca) hızlanır.
   ===================================================================== */

type Iz = { x: number; z: number; L: number; v: number; renk: string; sag: boolean };

const SOL_RENK = ["#d856bf", "#6750a2", "#c247ac"];
const SAG_RENK = ["#03b3c3", "#0e5ea5", "#324555", "#00b7ff"];
const DERIN = 420;

export function Hyperspeed({ boost = 0, className }: { boost?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const boostRef = useRef(boost);
  boostRef.current = boost;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let W = 0, H = 0;
    const boyut = () => {
      const r = c.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    };
    boyut();
    const ro = new ResizeObserver(boyut);
    ro.observe(c);

    // ışık izleri
    const izler: Iz[] = [];
    const yeni = (sag: boolean, z = Math.random() * DERIN): Iz => ({
      sag,
      x: sag ? 2.2 + Math.random() * 7.5 : -(2.2 + Math.random() * 7.5),
      z,
      L: 12 + Math.random() * 40,
      v: sag ? 20 + Math.random() * 25 : 60 + Math.random() * 40,
      renk: (sag ? SAG_RENK : SOL_RENK)[Math.floor(Math.random() * (sag ? 4 : 3))],
    });
    for (let i = 0; i < 70; i++) izler.push(yeni(i % 2 === 0));

    let hiz = 1, t = 0, raf = 0, last = performance.now(), gorunur = true, basili = false;
    const io = new IntersectionObserver(([e]) => (gorunur = e.isIntersecting));
    io.observe(c);
    const dn = () => (basili = true), up = () => (basili = false);
    c.addEventListener("pointerdown", dn);
    window.addEventListener("pointerup", up);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!gorunur) return;
      t += dt;
      const hedef = 1 + Math.max(boostRef.current, basili ? 3 : 0);
      hiz += (hedef - hiz) * Math.min(1, dt * 3);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = W / 2, hy = H * 0.46;
      const F = Math.min(W, H * 1.6) * (0.55 + 0.08 * (hiz - 1)); // hızlanınca görüş açısı genişler
      const camH = 2.2;
      // yol kıvrımı: uzaktaki noktalar yana kayar
      const kivrim = (z: number) => Math.sin(t * 0.35 + z * 0.006) * 0.9 * (z / DERIN) ** 2 * W * 0.45;
      const P = (x: number, z: number, y = 0): [number, number] => [cx + (x * F) / z + kivrim(z), hy + ((camH - y) * F) / z];

      // arka plan
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#04050a"); bg.addColorStop(0.5, "#090a14"); bg.addColorStop(1, "#05060b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // yol yüzeyi (iki şerit grubu + ortada ada)
      ctx.fillStyle = "#0e1019";
      ctx.beginPath();
      const zU = DERIN, zY = 2.2;
      const a1 = P(-11, zU), a2 = P(11, zU), a3 = P(11, zY), a4 = P(-11, zY);
      ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]); ctx.lineTo(a3[0], a3[1]); ctx.lineTo(a4[0], a4[1]); ctx.fill();
      // şerit çizgileri (akıyor)
      const ak = (t * 40 * hiz) % 16;
      ctx.lineCap = "round";
      for (const lx of [-6, 6, -1.4, 1.4]) {
        const ada = Math.abs(lx) < 2;
        ctx.strokeStyle = ada ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.14)";
        for (let z = 3 - ak + 16; z < DERIN; z += 16) {
          const p1 = P(lx, z), p2 = P(lx, z + (ada ? 16 : 7));
          ctx.lineWidth = Math.max(0.5, (F * 0.12) / z);
          ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        }
      }

      // ışık izleri (toplamalı karıştırma = parlama)
      ctx.globalCompositeOperation = "lighter";
      for (const iz of izler) {
        // soldakiler bize doğru geliyor (hızlar toplanır), sağdakiler bizimle aynı yöne gidiyor (hızlar çıkarılır)
        iz.z -= (iz.sag ? 30 * hiz - iz.v * 0.5 : iz.v + 30 * hiz) * dt;
        if (iz.z < 1.5) Object.assign(iz, yeni(iz.sag, DERIN - Math.random() * 30));
        const uzun = iz.L * (0.6 + 0.4 * hiz);
        for (const dx of [-0.45, 0.45]) {
          const z0 = Math.max(4, iz.z), z1 = Math.min(DERIN, iz.z + uzun);
          if (z1 <= z0) continue;
          const p0 = P(iz.x + dx, z0, 0.5), p1 = P(iz.x + dx, z1, 0.5);
          const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
          const sis = Math.max(0, 1 - z0 / DERIN);
          g.addColorStop(0, iz.renk);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.strokeStyle = g;
          ctx.globalAlpha = 0.35 * sis;
          ctx.lineWidth = Math.min(14, Math.max(1.5, (F * 0.35) / z0));
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
          ctx.globalAlpha = 0.95 * sis;
          ctx.lineWidth = Math.min(5, Math.max(1, (F * 0.11) / z0));
          ctx.stroke();
        }
      }
      // kenardaki ışık direkleri
      const dz = 22, kay = (t * 30 * hiz) % dz;
      for (const sx of [-12.5, 12.5]) {
        for (let z = dz - kay; z < DERIN; z += dz) {
          const p0 = P(sx, z, 0), p1 = P(sx, z, 1.6);
          ctx.globalAlpha = 0.9 * Math.max(0, 1 - z / DERIN);
          ctx.strokeStyle = "#03b3c3";
          ctx.lineWidth = Math.min(6, Math.max(0.8, (F * 0.14) / z));
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // ufuk parıltısı
      const ufk = ctx.createRadialGradient(cx + kivrim(DERIN), hy, 0, cx + kivrim(DERIN), hy, W * 0.45);
      ufk.addColorStop(0, "rgba(103,80,162,0.22)"); ufk.addColorStop(1, "rgba(103,80,162,0)");
      ctx.fillStyle = ufk;
      ctx.fillRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      c.removeEventListener("pointerdown", dn);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  return <canvas ref={ref} className={"hyperspeed " + (className ?? "")} aria-hidden />;
}
