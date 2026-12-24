// Shared request validation for API routes. Returns a clean PlanInput base or a user-facing error.
import { getVehicle, resolvePlace, suggestPlaces, VEHICLES } from './data';

export interface Base {
  from: string; to: string; vehicleId: string; startSocPct: number; reserveSocPct: number; maxChargePct: number; blockedStations: string[];
}
export type Checked = { ok: true; base: Base } | { ok: false; error: string; suggestions?: string[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function checkTripBody(b: any, opts: { needVehicle?: boolean } = {}): Checked {
  const needVehicle = opts.needVehicle ?? true;
  if (!b || typeof b !== 'object') return { ok: false, error: 'Request body must be JSON.' };
  for (const [k, label] of [['from', 'start location'], ['to', 'destination']] as const) {
    if (typeof b[k] !== 'string' || !b[k].trim()) return { ok: false, error: `Please choose a ${label}.` };
    if (!resolvePlace(b[k])) {
      const sug = suggestPlaces(b[k]).map((n) => n.name);
      return { ok: false, error: `"${b[k]}" is not a location I know.${sug.length ? ` Did you mean ${sug.join(', ')}?` : ''}`, suggestions: sug };
    }
  }
  if (resolvePlace(b.from)!.id === resolvePlace(b.to)!.id) return { ok: false, error: 'Start and destination are the same place - choose two different locations.' };
  if (needVehicle && !getVehicle(String(b.vehicleId))) return { ok: false, error: `Unknown EV model "${b.vehicleId}". Choose one of: ${VEHICLES.map((v) => v.id).join(', ')}.` };
  const soc = Number(b.startSocPct), reserve = Number(b.reserveSocPct ?? 10), maxc = Number(b.maxChargePct ?? 100);
  if (!Number.isFinite(soc) || soc < 0 || soc > 100) return { ok: false, error: 'Battery percentage must be a number between 0 and 100.' };
  if (!Number.isFinite(reserve) || reserve < 0 || reserve > 90) return { ok: false, error: 'Battery reserve must be between 0 and 90%.' };
  if (!Number.isFinite(maxc) || maxc < 10 || maxc > 100) return { ok: false, error: 'Charge limit must be between 10 and 100%.' };
  const blocked = Array.isArray(b.blockedStations) ? b.blockedStations.filter((x: unknown) => typeof x === 'string').slice(0, 200) : [];
  return { ok: true, base: { from: b.from, to: b.to, vehicleId: String(b.vehicleId ?? ''), startSocPct: soc, reserveSocPct: reserve, maxChargePct: maxc, blockedStations: blocked } };
}
