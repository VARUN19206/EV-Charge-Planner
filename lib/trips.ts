// Saved trips live in the browser (localStorage) so the demo needs no database.
export interface SavedTrip { id: string; from: string; to: string; date: string; km: number; cost: number; co2: number; mode: string; path: string[] }
const KEY = 'evcp_trips_v1';

export function loadTrips(): SavedTrip[] {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as SavedTrip[]) : []; } catch { return []; }
}
export function saveTrip(t: SavedTrip) {
  try { localStorage.setItem(KEY, JSON.stringify([t, ...loadTrips()].slice(0, 50))); } catch { /* storage unavailable */ }
}
export function clearTrips() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
