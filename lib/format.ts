export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export function fmtMin(m: number) {
  const t = Math.round(m);
  const h = Math.floor(t / 60), mm = t % 60;
  return h ? `${h} h ${String(mm).padStart(2, '0')} min` : `${mm} min`;
}
export const MODE_LABEL = { cheapest: 'Cheapest Journey', fastest: 'Fastest Journey', eco: 'Eco-Friendly Journey' } as const;
export const MODE_SHORT = { cheapest: 'Cheapest', fastest: 'Fastest', eco: 'Eco-Friendly' } as const;
export const MODE_NOTE = {
  cheapest: 'Lowest charging expenditure (UCS cost = session fees + ₹/kWh × kWh)',
  fastest: 'Shortest total journey time (driving + charging)',
  eco: 'Lowest estimated CO₂ from the electricity you buy (kWh × grid factor × non-renewable share)',
} as const;
