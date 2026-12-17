export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export function fmtMin(m: number) {
  const t = Math.round(m);
  const h = Math.floor(t / 60), mm = t % 60;
  return h ? `${h} h ${String(mm).padStart(2, '0')} min` : `${mm} min`;
}
export const MODE_LABEL = { cheapest: 'Cheapest Route', fastest: 'Fastest Route', eco: 'Eco Route' } as const;
export const MODE_NOTE = {
  cheapest: 'UCS minimises charging cost',
  fastest: 'Minimises total travel time',
  eco: 'Prefers renewable-powered chargers',
} as const;
