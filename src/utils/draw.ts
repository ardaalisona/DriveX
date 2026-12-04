// Canvas üzerine sık çizdiğimiz şekiller

/** Yukarıdan görünen araba. (x, y) merkez, angle radyan (0 = sağa bakıyor). */
export function drawCarTop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  wid: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.roundRect(-len / 2 + 3, -wid / 2 + 4, len, wid, wid * 0.28);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -wid / 2, len, wid, wid * 0.28);
  ctx.fill();
  // camlar
  ctx.fillStyle = "rgba(25,26,35,0.75)";
  ctx.beginPath();
  ctx.roundRect(len * 0.08, -wid * 0.38, len * 0.2, wid * 0.76, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-len * 0.36, -wid * 0.34, len * 0.14, wid * 0.68, 3);
  ctx.fill();
  // farlar
  ctx.fillStyle = "#fff6c8";
  ctx.fillRect(len / 2 - 3, -wid / 2 + 3, 3, wid * 0.22);
  ctx.fillRect(len / 2 - 3, wid / 2 - 3 - wid * 0.22, 3, wid * 0.22);
  ctx.restore();
}

/** Ok çizer. */
export function arrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2,
  head = 9,
) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(a) * Math.min(head * 0.6, len), y2 - Math.sin(a) * Math.min(head * 0.6, len));
  ctx.stroke();
  if (len > 2) {
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(a - 0.42), y2 - head * Math.sin(a - 0.42));
    ctx.lineTo(x2 - head * Math.cos(a + 0.42), y2 - head * Math.sin(a + 0.42));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Arka planı temizler. */
export function clear(ctx: CanvasRenderingContext2D, w: number, h: number, color = "#191A23") {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
}

/** Yazı yazar. */
export function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = "#FFFFFF",
  size = 14,
  align: CanvasTextAlign = "left",
  weight = 500,
) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Inter, "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}
