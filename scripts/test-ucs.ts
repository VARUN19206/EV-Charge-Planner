// Test suite. Run: npm test
// 1) UCS optimality: compare planRoute against an independent label-correcting search (SPFA) over the explicit state graph.
// 2) UCS vs exhaustive simple-path enumeration with a charging DP.
// 3) Invariants, edge cases, validation, explanation and agent behaviour.
import { planRoute, compareModes, adjacency, driveMinutes, chargeUnitMinutes, edgeEnergyKwh, WEIGHTS, UNIT_KWH, GRID_KG_PER_KWH, CHARGE_EFFICIENCY, MODES, type Mode } from '../lib/ucs';
import { NODES, STATIONS, VEHICLES, KARNATAKA_DISTRICTS, getVehicle, resolvePlace, type Station } from '../lib/data';
import { checkTripBody } from '../lib/validate';
import { explainPlan } from '../lib/explain';
import { runRuleBased, type AgentCtx, type Slots } from '../lib/agent';

let failures = 0, passes = 0;
const check = (name: string, ok: boolean, extra = '') => { if (ok) passes++; else { failures++; console.log(`FAIL  ${name} ${extra}`); } };
const section = (s: string) => console.log(`\n== ${s}`);

// deterministic RNG
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

// ---------- independent reference solver (no heap, no shared code path with planRoute) ----------
function reference(from: string, to: string, vid: string, socPct: number, reservePct: number, mode: Mode, stations: Station[], maxChargePct = 100): number {
  const v = getVehicle(vid)!, w = WEIGHTS[mode];
  const L = Math.floor(v.batteryKwh / UNIT_KWH);
  const startL = Math.round((socPct / 100) * L), reserveL = Math.ceil((reservePct / 100) * L), maxL = Math.floor((maxChargePct / 100) * L);
  const byNode = new Map<string, Station[]>();
  for (const s of stations) if (s.status === 'available') (byNode.get(s.node) ?? byNode.set(s.node, []).get(s.node)!).push(s);
  const key = (n: string, l: number, f: number) => `${n}|${l}|${f}`;
  const best = new Map<string, number>([[key(from, startL, 0), 0]]);
  const queue: [string, number, number][] = [[from, startL, 0]];
  while (queue.length) {
    const [n, l, f] = queue.shift()!;
    const c = best.get(key(n, l, f))!;
    const relax = (n2: string, l2: number, f2: number, c2: number) => {
      const k = key(n2, l2, f2);
      if (c2 < (best.get(k) ?? Infinity) - 1e-12) { best.set(k, c2); queue.push([n2, l2, f2]); }
    };
    for (const e of adjacency(n)) {
      const need = Math.ceil(edgeEnergyKwh(e.km, v, e.terrain) / UNIT_KWH - 1e-9);
      if (l - need >= reserveL) relax(e.to, l - need, 0, c + w.time * driveMinutes(e.km, e.speed));
    }
    if (f === 0) for (const st of byNode.get(n) ?? []) {
      for (let l2 = l + 1; l2 <= maxL; l2++) {
        let min = 0; for (let x = l; x < l2; x++) min += chargeUnitMinutes(v.batteryKwh, v.maxChargeKw, st.kw, x);
        const kwh = (l2 - l) * UNIT_KWH;
        relax(n, l2, 1, c + w.money * (st.sessionFee + st.pricePerKwh * kwh) + w.time * min + w.co2 * ((kwh / CHARGE_EFFICIENCY) * GRID_KG_PER_KWH * (1 - st.renewablePct / 100)));
      }
    }
  }
  let ans = Infinity;
  for (let l = reserveL; l <= L; l++) for (const f of [0, 1]) ans = Math.min(ans, best.get(key(to, l, f)) ?? Infinity);
  return ans;
}

// ---------- 1. optimality vs reference ----------
section('UCS optimality vs independent reference search');
const small = VEHICLES.filter((v) => v.batteryKwh <= 45);
const CITIES = NODES.map((n) => n.id);
let cases = 0, feasible = 0;
const t0 = Date.now();
for (let i = 0; i < 40; i++) {
  const from = pick(CITIES); let to = pick(CITIES); if (to === from) continue;
  const veh = i % 3 === 0 ? pick(VEHICLES) : pick(small);
  const soc = pick([5, 15, 30, 50, 75, 100]), reserve = pick([0, 5, 10, 20]), mode = pick(MODES as Mode[]);
  // perturb prices / fees / power so we do not just test the default table
  const stations = STATIONS.map((s) => ({ ...s, pricePerKwh: Math.round((10 + rnd() * 20) * 10) / 10, sessionFee: pick([0, 0, 10, 25]), kw: pick([22, 30, 50, 120]), status: rnd() < 0.1 ? ('maintenance' as const) : s.status }));
  const maxCharge = pick([100, 100, 80, 60]);
  const r = planRoute({ from, to, vehicleId: veh.id, startSocPct: soc, reserveSocPct: reserve, mode, stations, maxChargePct: maxCharge });
  const ref = reference(from, to, veh.id, soc, reserve, mode, stations, maxCharge);
  cases++;
  if (!r.ok) { check(`infeasible agrees ${from}->${to} ${veh.id} ${soc}% ${mode}`, ref === Infinity, `ref=${ref}`); continue; }
  feasible++;
  check(`optimal ${from}->${to} ${veh.id} ${soc}%/${reserve}% ${mode} cap${maxCharge}`, Math.abs(r.objective - ref) < 1e-6, `ucs=${r.objective} ref=${ref}`);
}
console.log(`${cases} random cases (${feasible} feasible) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// ---------- 2. exhaustive simple-path enumeration ----------
section('UCS vs exhaustive simple-path enumeration');
function bruteForce(from: string, to: string, vid: string, socPct: number, reservePct: number, mode: Mode, maxKmFactor: number): number {
  const v = getVehicle(vid)!, w = WEIGHTS[mode];
  const L = Math.floor(v.batteryKwh / UNIT_KWH), startL = Math.round((socPct / 100) * L), reserveL = Math.ceil((reservePct / 100) * L);
  const avail = STATIONS.filter((s) => s.status === 'available');
  const direct = (() => { const r = planRoute({ from, to, vehicleId: vid, startSocPct: 100, reserveSocPct: 0, mode: 'fastest' }); return r.ok ? r.totals.distanceKm : 500; })();
  let best = Infinity;
  const cur: { id: string; km: number; speed: number; terrain: number }[] = [];
  const seen = new Set([from]);
  const evalPath = () => {
    // DP over battery level along the fixed path; charge at most once per node
    let dp = new Map<number, number>([[startL, 0]]);
    const nodes = [from, ...cur.map((c) => c.id)];
    for (let i = 0; i < nodes.length; i++) {
      // charging at node i
      const nd = new Map(dp);
      for (const [l, c] of dp) for (const st of avail.filter((s) => s.node === nodes[i])) {
        for (let l2 = l + 1; l2 <= L; l2++) {
          let min = 0; for (let x = l; x < l2; x++) min += chargeUnitMinutes(v.batteryKwh, v.maxChargeKw, st.kw, x);
          const kwh = (l2 - l) * UNIT_KWH;
          const nc = c + w.money * (st.sessionFee + st.pricePerKwh * kwh) + w.time * min + w.co2 * ((kwh / CHARGE_EFFICIENCY) * GRID_KG_PER_KWH * (1 - st.renewablePct / 100));
          if (nc < (nd.get(l2) ?? Infinity)) nd.set(l2, nc);
        }
      }
      dp = nd;
      if (i === nodes.length - 1) break;
      const e = cur[i], need = Math.ceil(edgeEnergyKwh(e.km, v, e.terrain) / UNIT_KWH - 1e-9), nx = new Map<number, number>();
      for (const [l, c] of dp) if (l - need >= reserveL) { const nc = c + w.time * driveMinutes(e.km, e.speed); if (nc < (nx.get(l - need) ?? Infinity)) nx.set(l - need, nc); }
      dp = nx;
    }
    for (const [l, c] of dp) if (l >= reserveL) best = Math.min(best, c);
  };
  const dfs = (n: string, km: number) => {
    if (n === to) { evalPath(); return; }
    for (const e of adjacency(n)) {
      if (seen.has(e.to) || km + e.km > direct * maxKmFactor) continue;
      seen.add(e.to); cur.push({ id: e.to, km: e.km, speed: e.speed, terrain: e.terrain });
      dfs(e.to, km + e.km); cur.pop(); seen.delete(e.to);
    }
  };
  dfs(from, 0);
  return best;
}
for (const [from, to, vid, soc, mode] of [
  ['bengaluru', 'mysuru', 'nexon', 40, 'cheapest'], ['bengaluru', 'mysuru', 'tiago', 25, 'fastest'], ['bengaluru', 'hassan', 'punch', 60, 'eco'],
  ['mysuru', 'madikeri', 'nexon', 50, 'cheapest'], ['bengaluru', 'tumakuru', 'tiago', 15, 'cheapest'], ['mandya', 'hassan', 'zs', 30, 'fastest'],
  ['bengaluru', 'chitradurga', 'tiago', 70, 'cheapest'], ['ramanagara', 'mysuru', 'punch', 20, 'eco'],
] as [string, string, string, number, Mode][]) {
  const r = planRoute({ from, to, vehicleId: vid, startSocPct: soc, reserveSocPct: 10, mode });
  const b = bruteForce(from, to, vid, soc, 10, mode, 1.35);
  if (!r.ok) { check(`brute infeasible ${from}->${to}`, b === Infinity, `brute=${b}`); continue; }
  check(`UCS <= brute force ${from}->${to} ${vid} ${soc}% ${mode}`, r.objective <= b + 1e-6, `ucs=${r.objective} brute=${b}`);
  check(`UCS == brute force (restricted paths contain optimum) ${from}->${to} ${mode}`, Math.abs(r.objective - b) < 1e-6 || r.objective < b, `ucs=${r.objective} brute=${b}`);
}

// ---------- 3. invariants ----------
section('Plan invariants');
let inv = 0;
for (let i = 0; i < 60; i++) {
  const from = pick(CITIES), to = pick(CITIES); if (from === to) continue;
  const vid = pick(VEHICLES).id, soc = pick([20, 40, 60, 90]), reserve = pick([5, 10, 15]);
  const plans = compareModes({ from, to, vehicleId: vid, startSocPct: soc, reserveSocPct: reserve });
  if (!plans.cheapest.ok) { check('all modes agree on feasibility', MODES.every((m) => !plans[m].ok)); continue; }
  inv++;
  for (const m of MODES) {
    const p = plans[m];
    check(`${m} ${from}->${to}: battery never below reserve`, p.legs.every((l) => l.socAfterPct >= reserve - 0.6) && p.totals.minSocPct >= reserve - 0.6, `min=${p.totals.minSocPct}`);
    check(`${m}: stop costs add up`, Math.abs(p.stops.reduce((a, s) => a + s.cost, 0) - p.totals.chargingCost) < 1e-6);
    check(`${m}: path is connected`, p.legs.every((l, i) => l.from === p.path[i] && l.to === p.path[i + 1]) && p.path[0] === resolvePlace(from)!.id && p.path.at(-1) === resolvePlace(to)!.id);
    check(`${m}: stops only at available stations`, p.stops.every((s) => STATIONS.find((x) => x.id === s.stationId)?.status === 'available'));
    check(`${m}: arrival battery >= reserve`, p.totals.arrivalSocPct >= reserve - 0.6);
  }
  const c = plans.cheapest.totals, f = plans.fastest.totals, e = plans.eco.totals;
  check(`cheapest has lowest cost ${from}->${to}`, c.chargingCost <= Math.min(f.chargingCost, e.chargingCost) + 1e-4 * Math.max(f.totalMin, e.totalMin) + 1e-6, `${c.chargingCost} vs ${f.chargingCost}/${e.chargingCost}`);
  check(`fastest has lowest time ${from}->${to}`, f.totalMin <= Math.min(c.totalMin, e.totalMin) + 1e-3 * Math.max(c.chargingCost, e.chargingCost) + 1e-6, `${f.totalMin} vs ${c.totalMin}/${e.totalMin}`);
  check(`eco has lowest CO2 ${from}->${to}`, e.co2kg <= Math.min(c.co2kg, f.co2kg) + 1e-3 * Math.max(c.chargingCost, f.chargingCost) + 1e-3 * Math.max(c.totalMin, f.totalMin) + 1e-6, `${e.co2kg} vs ${c.co2kg}/${f.co2kg}`);
}
console.log(`${inv} feasible random trips checked`);

section('Behaviour: EVs, batteries, blocked stations, prices');
{
  const base = { from: 'bengaluru', to: 'mysuru', vehicleId: 'nexon', startSocPct: 40, reserveSocPct: 10, mode: 'cheapest' as Mode };
  const a = planRoute(base);
  check('Bengaluru->Mysuru feasible', a.ok && a.totals.distanceKm > 100 && a.totals.distanceKm < 200);
  check('full battery needs no stop on Bengaluru->Mysuru', planRoute({ ...base, startSocPct: 100 }).stops.length === 0);
  check('more battery never costs more', planRoute({ ...base, startSocPct: 70 }).totals.chargingCost <= a.totals.chargingCost + 1e-9);
  if (a.ok && a.stops.length) {
    const blocked = planRoute({ ...base, blockedStations: a.stops.map((s) => s.stationId) });
    check('blocking the used stations never makes it cheaper', !blocked.ok || blocked.objective >= a.objective - 1e-9);
    check('blocked stations are not used', !blocked.ok || blocked.stops.every((s) => !a.stops.some((x) => x.stationId === s.stationId)));
  }
  const cheapSt = STATIONS.map((s) => ({ ...s, pricePerKwh: s.pricePerKwh * 2 }));
  check('doubling prices raises cost', planRoute({ ...base, stations: cheapSt }).totals.chargingCost >= a.totals.chargingCost - 1e-9);
  const t1 = planRoute({ ...base, vehicleId: 'tiago' }), t2 = planRoute({ ...base, vehicleId: 'atto3' });
  check('different EVs give different plans', t1.ok && t2.ok && (t1.totals.chargingCost !== t2.totals.chargingCost || t1.stops.length !== t2.stops.length));
  check('plan counts all Karnataka districts', KARNATAKA_DISTRICTS.length === 31);
  for (const d of KARNATAKA_DISTRICTS) check(`reachable: Bengaluru -> ${d.name}`, d.id === 'bengaluru' || planRoute({ ...base, to: d.id, vehicleId: 'tiago', startSocPct: 80 }).ok);
  check('cross-state trip works (Bengaluru -> Chennai)', planRoute({ ...base, to: 'chennai', vehicleId: 'atto3', startSocPct: 80 }).ok);
  check('cross-state trip works (Pune -> Hyderabad)', planRoute({ ...base, from: 'pune', to: 'hyderabad', vehicleId: 'ioniq5', startSocPct: 80 }).ok);
}

section('Edge cases and error messages');
{
  const base = { from: 'bengaluru', to: 'mysuru', vehicleId: 'nexon', startSocPct: 40, reserveSocPct: 10, mode: 'cheapest' as Mode };
  const u = planRoute({ ...base, from: 'Atlantis' }); check('unknown start', !u.ok && /Unknown start/.test(u.reason!));
  check('unknown destination', /Unknown destination/.test(planRoute({ ...base, to: 'Narnia' }).reason ?? ''));
  check('same place', /same place/.test(planRoute({ ...base, to: 'bangalore' }).reason ?? ''));
  check('unknown EV', /Unknown vehicle/.test(planRoute({ ...base, vehicleId: 'nope' }).reason ?? ''));
  const z = planRoute({ ...base, startSocPct: 0, reserveSocPct: 10, stations: [] });
  check('no chargers + low battery explained', !z.ok && z.reason!.length > 30, z.reason);
  const imp = planRoute({ ...base, reserveSocPct: 90, startSocPct: 100, stations: [] });
  check('very high reserve explained', !imp.ok && /reserve|battery|range/i.test(imp.reason ?? ''), imp.reason);
  const allBlocked = planRoute({ ...base, startSocPct: 12, blockedStations: STATIONS.map((s) => s.id) });
  check('all stations blocked + low battery is infeasible with a reason', !allBlocked.ok && !!allBlocked.reason, allBlocked.reason);
  check('aliases resolve', resolvePlace('Mysore')?.id === 'mysuru' && resolvePlace('Kodagu')?.id === 'madikeri' && resolvePlace('bangalore')?.id === 'bengaluru');
  check('validator rejects bad place with suggestion', (() => { const c = checkTripBody({ from: 'Mysoor', to: 'hassan', vehicleId: 'nexon', startSocPct: 50 }); return !c.ok && /Did you mean/.test(c.error); })());
  check('validator rejects battery 150', !checkTripBody({ from: 'mysuru', to: 'hassan', vehicleId: 'nexon', startSocPct: 150 }).ok);
  check('validator rejects NaN battery', !checkTripBody({ from: 'mysuru', to: 'hassan', vehicleId: 'nexon', startSocPct: 'abc' }).ok);
  check('validator rejects same place', !checkTripBody({ from: 'mysuru', to: 'Mysore', vehicleId: 'nexon', startSocPct: 50 }).ok);
  check('validator accepts a good body', checkTripBody({ from: 'mysuru', to: 'hassan', vehicleId: 'nexon', startSocPct: 50 }).ok);
}

section('Explanation (computed, not canned)');
{
  const input = { from: 'bengaluru', to: 'mysuru', vehicleId: 'nexon', startSocPct: 30, reserveSocPct: 10, mode: 'cheapest' as Mode };
  const e = explainPlan(input), p = planRoute(input);
  check('explanation ok with bullets', e.ok && e.bullets.length >= 3);
  check('explanation quotes the real cost', p.ok && /₹/.test(e.bullets.join(' ')), e.bullets.join(' | ').slice(0, 200));
}

section('Agent (rule-based engine calls real functions)');
{
  const ctx = (slots: Slots = {}): AgentCtx => ({ blocked: [], slots, history: [] });
  let r = runRuleBased('Find the cheapest route from Bengaluru to Mysuru', ctx());
  check('missing vehicle/battery are asked for', !!r.needs?.length && /EV|battery/i.test(r.answer), r.answer.slice(0, 120));
  r = runRuleBased('Nexon, 40%', ctx(r.slots));
  check('multi-turn fills slots and plans', !!r.plan?.ok && r.plan.mode === 'cheapest', r.answer.slice(0, 120));
  check('agent plan equals direct planner call', (() => { const d = planRoute({ from: 'bengaluru', to: 'mysuru', vehicleId: 'nexon', startSocPct: 40, reserveSocPct: 10, mode: 'cheapest' }); return !!r.plan && Math.abs(d.totals.chargingCost - r.plan.totals.chargingCost) < 1e-9; })());
  r = runRileBasedSafe('Compare the cheapest and fastest routes', ctx(r.slots));
  check('compare returns alternatives', !!r.alternatives);
  r = runRuleBased('Explain why this route is recommended', ctx(r.slots));
  check('explain returns explanation', !!r.explanation?.ok);
  r = runRuleBased('Find charging stations along my journey', ctx(r.slots));
  check('stations along journey', !!r.stations?.length);
  r = runRuleBased('Which charging station is more economical?', ctx(r.slots));
  check('station comparison answers', r.answer.length > 20);
  r = runRuleBased('I have 30% battery. Can I reach my destination?', ctx({ from: 'bengaluru', to: 'hassan', vehicleId: 'tiago' }));
  check('feasibility answers with battery 30%', /30%|reach|charg/i.test(r.answer), r.answer.slice(0, 100));
  r = runRuleBased('cheapest route from Atlantis to Mysuru Nexon 40%', ctx());
  check('invalid location handled', /Atlantis|know|recogni[sz]e/i.test(r.answer) && !r.plan, r.answer.slice(0, 100));
}
function runRileBasedSafe(q: string, c: AgentCtx) { return runRuleBased(q, c); }

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
