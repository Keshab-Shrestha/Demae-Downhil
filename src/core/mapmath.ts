/** Where a place in town falls on a map that is turned so `heading` points up. y grows downwards. */
export function toMap(dx: number, dz: number, heading: number, scale: number) {
  const c = Math.cos(heading), s = Math.sin(heading);
  return { x: (dx * c + dz * s) * scale, y: (-dx * s + dz * c) * scale };
}
/** Keeps a point inside a circle around `cx, cy`; `edge` says it had to be moved. */
export function toRim(x: number, y: number, cx: number, cy: number, r: number) {
  const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
  return d <= r ? { x, y, edge: false } : { x: cx + (dx / d) * r, y: cy + (dy / d) * r, edge: true };
}
/** Pixels per metre: wide when fast, close when slow. */
export const zoomFor = (speed: number, base: number) => base / (1 + Math.min(Math.max(speed, 0), 20) * 0.05);
