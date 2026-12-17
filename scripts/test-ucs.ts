// Verifies the UCS planner against an independent brute force:
// enumerate every simple road path, then optimise charging along that fixed path with a small DP.
// If UCS is correct, its objective must equal the best brute-force objective (within rounding).
import { planRoute, adjacency, driveMinutes, chargeUnitMinutes, stationsAt, WEIGHTS, UNIT_KWH, GRID_KG_PER_KWH, type Mode } from '../lib/ucs';
import { NODES, getVehicle } from '../lib/data';

let failures = 0;
const check = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
  if (!ok) failures++;
};

function allSimplePaths(from: string, to: string): { id: string; km: number; speed: number }[][] {
  const out: { id: string; km: number; speed: number }[][] = [];
  const seen = new Set<string>([from]);
  const cur: { id: string; km: number; speed: number }[] = [];
  const dfs = (n: string) => {
    if (n === to) { out.push([...cur]); return; }
    for (const e of adjacency(n)) {
      if (seen.has(e.to)) continue;
      seen.add(e.to); cur.push({ id: e.to, km: e.km, speed: e.speed });
      dfs(e.to);
      cur.pop(); seen.delete(e.to);
    }
  };
  dfs(from);
  return out;
}

function bruteForce(from: string, to: string, vehicleId: string, startPct: number, reservePct: number, mode: Mode) {
  const v = getVehicle(vehicleId)!;
  const w = WEIGHTS[mode];
  const L = Math.floor(v.batteryKwh / UNIT_KWH);
  const startL = Math.max(0, Math.min(L, Math.round((startPct / 100) * L)));
  const reserveL = Math.ceil((reservePct / 100) * L);
  let best = Infinity;
  for (const p of allSimplePaths(from, to)) {
    // dp[l] = min cost standing at current node with level l (after optional charging)
    let dp = new Array(L + 1).fill(Infinity);
    dp[startL] = 0;
    const nodes = [from, ...p.map((x) => x.id)];
    for (let i = 0; i < nodes.length; i++) {
      // optional charge at nodes[i] (at most once, best station)
      const after = [...dp];
      for (const st of stationsAt(nodes[i])) {
        for (let l = 0; l <= L; l++) {
          if (!isFinite(dp[l])) continue;
          let minutes = 0;
          for (let nl = l + 1; nl <= L; nl++) {
            minutes += chargeUnitMinutes(v.batteryKwh, v.maxChargeKw, st.kw, nl - 1);
            const kwh = (nl - l) * UNIT_KWH;
            const c = dp[l] + w.money * (st.sessionFee + st.pricePerKwh * kwh) + w.time * minutes + w.co2 * kwh * GRID_KG_PER_KWH * (1 - st.renewablePct / 100);
            if (c < after[nl]) after[nl] = c;
          }
        }
      }
      dp = after;
      if (i === nodes.length - 1) break;
      const e = p[i];
      const need = Math.ceil((e.km * v.kwhPerKm) / UNIT_KWH);
      const next = new Array(L + 1).fill(Infinity);
      for (let l = 0; l <= L; l++) {
        const nl = l - need;
        if (!isFinite(dp[l]) || nl < reserveL) continue;
        next[nl] = Math.min(next[nl], dp[l] + w.time * driveMinutes(e.km, e.speed));
      }
      dp = next;
    }
    for (let l = reserveL; l <= L; l++) best = Math.min(best, dp[l]);
  }
  return best;
}

const cases: [string, string, string, number, number, Mode][] = [
  ['bengaluru', 'mysuru', 'nexon', 40, 10, 'cheapest'],
  ['bengaluru', 'mysuru', 'nexon', 40, 10, 'fastest'],
  ['bengaluru', 'mysuru', 'tiago', 30, 10, 'cheapest'],
  ['bengaluru', 'mysuru', 'zs', 25, 15, 'eco'],
  ['bengaluru', 'hassan', 'xuv400', 60, 10, 'cheapest'],
  ['mysuru', 'tumakuru', 'atto3', 35, 10, 'cheapest'],
  ['kanakapura', 'chamarajanagar', 'tiago', 50, 10, 'cheapest'],
  ['bengaluru', 'mysuru', 'nexon', 100, 10, 'cheapest'],
];

for (const [f, t, veh, soc, res, mode] of cases) {
  const r = planRoute({ from: f, to: t, vehicleId: veh, startSocPct: soc, reserveSocPct: res, mode });
  const bf = bruteForce(f, t, veh, soc, res, mode);
  const label = `${f}->${t} ${veh} ${soc}% ${mode}`;
  if (!r.ok) { check(label, !isFinite(bf), `(UCS infeasible: ${r.reason}; brute force ${bf})`); continue; }
  check(label, Math.abs(r.objective - bf) < 1e-6, `UCS=${r.objective.toFixed(3)} brute=${bf.toFixed(3)} stops=${r.stops.length} cost=Rs${r.totals.chargingCost.toFixed(0)} expanded=${r.stats.expanded}`);
  // physical sanity: never below reserve, SoC consistent
  const minSoc = Math.min(...r.legs.map((l) => l.socAfterPct));
  check(`  ${label} battery never below reserve`, minSoc + 1e-9 >= res - 0.6, `(min ${minSoc}%)`);
}

// Cheapest mode must never cost more money than fastest or eco.
for (const veh of ['nexon', 'tiago', 'zs']) {
  const c = planRoute({ from: 'bengaluru', to: 'mysuru', vehicleId: veh, startSocPct: 30, mode: 'cheapest' });
  const f = planRoute({ from: 'bengaluru', to: 'mysuru', vehicleId: veh, startSocPct: 30, mode: 'fastest' });
  const e = planRoute({ from: 'bengaluru', to: 'mysuru', vehicleId: veh, startSocPct: 30, mode: 'eco' });
  check(`cheapest <= fastest, eco (${veh})`, c.totals.chargingCost <= f.totals.chargingCost + 1e-9 && c.totals.chargingCost <= e.totals.chargingCost + 1e-9,
    `cheapest=Rs${c.totals.chargingCost.toFixed(0)} fastest=Rs${f.totals.chargingCost.toFixed(0)} eco=Rs${e.totals.chargingCost.toFixed(0)}`);
}

// Infeasible case must be reported, not crash.
const bad = planRoute({ from: 'bengaluru', to: 'mysuru', vehicleId: 'nexon', startSocPct: 100, reserveSocPct: 90, mode: 'cheapest' });
check('infeasible reported gracefully', !bad.ok && !!bad.reason);
check('unknown place rejected', !planRoute({ from: 'atlantis', to: 'mysuru', vehicleId: 'nexon', startSocPct: 50, mode: 'cheapest' }).ok);
check('graph has stations on most nodes', NODES.filter((n) => stationsAt(n.id).length).length >= 15);

console.log(failures ? `\n${failures} FAILED` : '\nAll tests passed');
process.exit(failures ? 1 : 0);
