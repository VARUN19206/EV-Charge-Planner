'use client';
// Browser-side persistence (localStorage) with a tiny reactive layer so every page updates when data changes.
import { useMemo, useSyncExternalStore } from 'react';
import { planRoute, type Mode, type PlanResult } from './ucs';
import { resolvePlace } from './data';

export interface SavedTrip {
  id: string; createdAt: string; name: string;
  from: string; to: string; vehicleId: string; startSocPct: number; reserveSocPct: number; mode: Mode;
  plan: PlanResult;
  demo?: boolean; // generated demo history (real planner output, back-dated)
}
export interface Stats { plansRun: number; agentQueries: number }

const TRIPS = 'evcp_trips_v2', BLOCKED = 'evcp_blocked_v1', STATS = 'evcp_stats_v1';
const EMPTY_TRIPS: SavedTrip[] = [], EMPTY_BLOCKED: string[] = [], EMPTY_STATS: Stats = { plansRun: 0, agentQueries: 0 };

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => { listeners.delete(cb); window.removeEventListener('storage', cb); };
}
const read = (key: string) => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full/unavailable */ } emit(); };

function useStored<T>(key: string, fallback: T): T {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => '');
  return useMemo(() => { try { return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; } }, [raw, fallback]);
}

export const useTrips = () => useStored<SavedTrip[]>(TRIPS, EMPTY_TRIPS);
export const useBlocked = () => useStored<string[]>(BLOCKED, EMPTY_BLOCKED);
export const useStats = () => useStored<Stats>(STATS, EMPTY_STATS);

const get = <T,>(key: string, fb: T): T => { try { const r = read(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; } };

export function saveTrip(t: Omit<SavedTrip, 'id' | 'createdAt'>) {
  const trip: SavedTrip = { ...t, id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date().toISOString() };
  write(TRIPS, [trip, ...get<SavedTrip[]>(TRIPS, [])].slice(0, 100));
  return trip;
}
export const deleteTrip = (id: string) => write(TRIPS, get<SavedTrip[]>(TRIPS, []).filter((t) => t.id !== id));
export const clearTrips = () => write(TRIPS, []);
export function toggleBlocked(stationId: string) {
  const cur = get<string[]>(BLOCKED, []);
  write(BLOCKED, cur.includes(stationId) ? cur.filter((x) => x !== stationId) : [...cur, stationId]);
}
export const clearBlocked = () => write(BLOCKED, []);
export function bumpStat(k: keyof Stats) { const s = get<Stats>(STATS, { ...EMPTY_STATS }); write(STATS, { ...s, [k]: (s[k] ?? 0) + 1 }); }

// ---------- profile name + online state ----------
const NAME = 'evcp_name_v1', SEEDED = 'evcp_seeded_v2';
export const useProfileName = () => useStored<string>(NAME, 'Varun');
export const setProfileName = (n: string) => write(NAME, n.trim().slice(0, 24) || 'Varun');
export function useOnline() {
  return useSyncExternalStore(
    (cb) => { window.addEventListener('online', cb); window.addEventListener('offline', cb); return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); }; },
    () => navigator.onLine, () => true);
}

// ---------- demo history ----------
// A first-visit starter history so the dashboard charts are not empty. Every trip is planned by the real UCS
// planner (nothing typed in by hand); only the dates are back-dated. Clearly flagged as demo and removable.
const DEMO: [string, string, string, number, Mode, number][] = [
  ['bengaluru', 'mysuru', 'nexon', 60, 'cheapest', 0], ['mysuru', 'bengaluru', 'punch', 55, 'cheapest', 2], ['hubballi', 'bengaluru', 'nexon', 80, 'cheapest', 4],
  ['bengaluru', 'hassan', 'tiago', 70, 'fastest', 20], ['mangaluru', 'bengaluru', 'xuv400', 75, 'cheapest', 27], ['bengaluru', 'shivamogga', 'nexon', 65, 'eco', 48],
  ['mysuru', 'madikeri', 'punch', 70, 'cheapest', 55], ['bengaluru', 'tumakuru', 'tiago', 60, 'fastest', 62], ['belagavi', 'hubballi', 'zs', 70, 'cheapest', 80],
  ['bengaluru', 'chennai', 'atto3', 80, 'cheapest', 91], ['davanagere', 'bengaluru', 'nexon', 70, 'eco', 112], ['bengaluru', 'mangaluru', 'ioniq5', 80, 'cheapest', 125],
];
export function seedDemoTripsOnce() {
  try { if (localStorage.getItem(SEEDED)) return; localStorage.setItem(SEEDED, '1'); } catch { return; }
  if (get<SavedTrip[]>(TRIPS, []).length) return;
  const trips: SavedTrip[] = [];
  DEMO.forEach(([f0, t0, vehicleId, soc, mode, ago], i) => {
    const from = resolvePlace(f0)?.id ?? f0, to = resolvePlace(t0)?.id ?? t0;
    const plan = planRoute({ from, to, vehicleId, startSocPct: soc, reserveSocPct: 10, mode });
    if (!plan.ok) return;
    const d = new Date(Date.now() - ago * 86400000 - ((i * 37) % 11) * 3600000);
    trips.push({ id: `demo-${i}`, createdAt: d.toISOString(), name: `${plan.path[0]} → ${plan.path[plan.path.length - 1]}`, from, to, vehicleId, startSocPct: soc, reserveSocPct: 10, mode, plan: { ...plan, trace: [] }, demo: true });
  });
  if (trips.length) write(TRIPS, trips);
}
export const clearDemoTrips = () => write(TRIPS, get<SavedTrip[]>(TRIPS, []).filter((t) => !t.demo));
