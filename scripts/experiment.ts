// Experiment for the project report. Run: npx tsx scripts/experiment.ts
// Part A: cheapest / fastest / eco on 8 instances (UCS). Part B: UCS-cheapest vs a naive baseline
// (shortest-distance road route, charge to 100% at the first available station when the next leg is not reachable).
import { planRoute, adjacency, edgeEnergyKwh, driveMinutes, chargeEstimate, MODES, type Mode } from '../lib/ucs';
import { NODES, STATIONS, getVehicle, resolvePlace } from '../lib/data';

const RAW: [string, string, string, number, number][] = [
  ['bengaluru', 'mysuru', 'nexon', 60, 10], ['bengaluru', 'hassan', 'nexon', 40, 10], ['mysuru', 'mangaluru', 'punch', 50, 10],
  ['bengaluru', 'hubballi', 'nexon', 80, 10], ['bengaluru', 'belagavi', 'curvv', 90, 10], ['bengaluru', 'chennai', 'tiago', 80, 10],
  ['shivamogga', 'bengaluru', 'punch', 70, 10], ['kalaburagi', 'bengaluru', 'ioniq5', 100, 10],
];
const INST = RAW.map(([f, t, v, s, r]) => [resolvePlace(f)!.id, resolvePlace(t)!.id, v, s, r] as [string, string, string, number, number]);
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const name = (id: string) => NODES.find((n) => n.id === id)?.name ?? id;
const rows: Record<string, unknown>[] = [];
for (const [from, to, veh, soc, res] of INST) {
  for (const mode of MODES) {
    const input = { from, to, vehicleId: veh, startSocPct: soc, reserveSocPct: res, mode };
    const r = planRoute(input);
    const ts: number[] = []; for (let i = 0; i < 30; i++) { const t0 = performance.now(); planRoute(input); ts.push(performance.now() - t0); }
    rows.push({ inst: `${name(from)} - ${name(to)}`, veh, soc, mode, ok: r.ok, reason: r.reason, km: r.totals.distanceKm, cost: +r.totals.chargingCost.toFixed(1), min: Math.round(r.totals.totalMin), co2: +r.totals.co2kg.toFixed(2), stops: r.stops.length, expanded: r.stats.expanded, states: r.stats.states, ms: +median(ts).toFixed(2) });
  }
}
// ---- baseline ----
function baseline(from: string, to: string, vid: string, soc: number, reserve: number) {
  const v = getVehicle(vid)!;
  // Dijkstra on distance only
  const dist = new Map<string, number>([[from, 0]]), prev = new Map<string, string>(), done = new Set<string>();
  for (;;) {
    let u: string | null = null; for (const [k, d] of dist) if (!done.has(k) && (u === null || d < dist.get(u)!)) u = k;
    if (u === null || u === to) break; done.add(u);
    for (const e of adjacency(u)) { const nd = dist.get(u)! + e.km; if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, u); } }
  }
  if (!dist.has(to)) return null;
  const path = [to]; while (path[0] !== from) path.unshift(prev.get(path[0])!);
  let battery = (soc / 100) * v.batteryKwh, cost = 0, minutes = 0, km = 0, stops = 0; const floor = (reserve / 100) * v.batteryKwh;
  for (let i = 0; i < path.length - 1; i++) {
    const e = adjacency(path[i]).find((x) => x.to === path[i + 1])!, need = edgeEnergyKwh(e.km, v, e.terrain);
    if (battery - need < floor) {
      const st = STATIONS.find((s) => s.node === path[i] && s.status === 'available');
      if (!st) return null;
      const c = chargeEstimate(v, st, (battery / v.batteryKwh) * 100, 100);
      cost += c.cost; minutes += c.minutes; battery = v.batteryKwh; stops++;
      if (battery - need < floor) return null;
    }
    battery -= need; km += e.km; minutes += driveMinutes(e.km, e.speed);
  }
  return { cost: +cost.toFixed(1), min: Math.round(minutes), km: Math.round(km), stops };
}
const base: Record<string, unknown>[] = [];
for (const [from, to, veh, soc, res] of INST) {
  const u = planRoute({ from, to, vehicleId: veh, startSocPct: soc, reserveSocPct: res, mode: 'cheapest' });
  base.push({ inst: `${name(from)} - ${name(to)}`, ucs: u.ok ? +u.totals.chargingCost.toFixed(1) : null, baseline: baseline(from, to, veh, soc, res) });
}
console.log(JSON.stringify({ rows, base }, null, 1));
