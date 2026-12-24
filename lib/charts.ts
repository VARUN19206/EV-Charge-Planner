// Tiny chart helpers (no chart library): smooth curve through points + "nice" axis ticks.
export type Pt = { x: number; y: number };
/** Monotone-ish smooth path (Catmull-Rom converted to cubic Beziers, tension 0.5, clamped to avoid overshoot). */
export function smoothPath(p: Pt[]): string {
  if (p.length === 0) return '';
  if (p.length === 1) return `M${p[0].x} ${p[0].y}`;
  let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
    const lo = Math.min(p1.y, p2.y), hi = Math.max(p1.y, p2.y);
    const c1y = Math.min(hi, Math.max(lo, p1.y + (p2.y - p0.y) / 6)), c2y = Math.min(hi, Math.max(lo, p2.y - (p3.y - p1.y) / 6));
    d += ` C${(p1.x + (p2.x - p0.x) / 6).toFixed(1)} ${c1y.toFixed(1)} ${(p2.x - (p3.x - p1.x) / 6).toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}
export function niceMax(v: number): { max: number; step: number } {
  if (v <= 0) return { max: 5, step: 1 };
  const raw = v / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return { max: Math.ceil(v / step) * step, step };
}
