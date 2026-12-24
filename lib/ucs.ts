// Uniform Cost Search (UCS) planner for EV trips with charging stops.
//
// State  = (place, battery level in 0.5 kWh units, justCharged flag)
// Moves  = DRIVE along a road   -> uses energy (km x kWh/km x terrain), adds travel time; never below the safety reserve
//          CHARGE at a station  -> to any higher level; adds money (session fee + Rs/kWh x kWh), charge time, and CO2
// Cost   = money x w.money + minutes x w.time + kgCO2 x w.co2   (weights depend on the journey mode, see WEIGHTS)
// UCS always expands the cheapest frontier state first (binary min-heap). All costs are >= 0, so the first time a
// goal state (destination with battery >= reserve) is popped, the plan is optimal for that cost function.
//
//  cheapest : minimise charging expenditure (Rs). Time is only a vanishingly small tie-breaker.
//  fastest  : minimise total journey time = driving + charging minutes. Money is only a tie-breaker.
//  eco      : minimise estimated CO2 (kg) of the electricity bought:
//             CO2 = (kWh charged / charger efficiency) x grid factor x (1 - station renewable share).
//             Shorter / less hilly routes need less energy, so they emit less. Money and time are tie-breakers.

import { EDGES, NODES, STATIONS, getNode, getVehicle, resolvePlace, type Station, type Vehicle } from './data';

export type Mode = 'cheapest' | 'fastest' | 'eco';
export const MODES: Mode[] = ['cheapest', 'fastest', 'eco'];

export const WEIGHTS: Record<Mode, { money: number; time: number; co2: number }> = {
  cheapest: { money: 1, time: 0.0001, co2: 0 },
  fastest: { money: 0.001, time: 1, co2: 0 },
  eco: { money: 0.0005, time: 0.0002, co2: 1 },
};
export const OBJECTIVE_UNIT: Record<Mode, string> = { cheapest: '₹ (charging cost)', fastest: 'minutes (drive + charge)', eco: 'kg CO₂' };

export const UNIT_KWH = 0.5;
export const GRID_KG_PER_KWH = 0.71; // India grid average (approx.)
export const CHARGE_EFFICIENCY = 0.92; // grid energy -> battery
export const TAPER_AT = 0.8; // charging power halves above 80% battery

export interface PlanInput {
  from: string; to: string; vehicleId: string;
  startSocPct: number; reserveSocPct?: number; maxChargePct?: number; mode: Mode;
  blockedStations?: string[]; // station ids the user reports as unavailable
  stations?: Station[]; // override station list (tests / what-if prices)
}
export interface Leg { from: string; to: string; km: number; minutes: number; kwh: number; socBeforePct: number; socAfterPct: number; road: string }
export interface Stop {
  stationId: string; stationName: string; node: string; nodeName: string;
  arriveSocPct: number; leaveSocPct: number; kwh: number; minutes: number; cost: number; pricePerKwh: number; sessionFee: number; kw: number; renewablePct: number; co2kg: number;
}
export interface PlanTotals {
  distanceKm: number; driveMin: number; chargeMin: number; totalMin: number; chargingCost: number; kwhCharged: number;
  co2kg: number; arrivalSocPct: number; energyUsedKwh: number; minSocPct: number; costPerKm: number;
}
export interface PlanResult {
  ok: boolean; reason?: string; mode: Mode;
  from?: string; to?: string; vehicleId?: string; startSocPct?: number; reserveSocPct?: number;
  path: string[]; legs: Leg[]; stops: Stop[]; totals: PlanTotals;
  stats: { expanded: number; generated: number; ms: number; states: number };
  objective: number;
  trace: { step: number; place: string; socPct: number; cost: number; charged: boolean }[];
}

const emptyTotals: PlanTotals = { distanceKm: 0, driveMin: 0, chargeMin: 0, totalMin: 0, chargingCost: 0, kwhCharged: 0, co2kg: 0, arrivalSocPct: 0, energyUsedKwh: 0, minSocPct: 0, costPerKm: 0 };
const fail = (mode: Mode, reason: string): PlanResult => ({
  ok: false, reason, mode, path: [], legs: [], stops: [], totals: { ...emptyTotals },
  stats: { expanded: 0, generated: 0, ms: 0, states: 0 }, objective: 0, trace: [],
});

// ---------- graph helpers ----------
type Adj = { to: string; km: number; speed: number; road: string; terrain: number };
const ADJ = new Map<string, Adj[]>();
for (const n of NODES) ADJ.set(n.id, []);
for (const e of EDGES) {
  ADJ.get(e.a)!.push({ to: e.b, km: e.km, speed: e.speed, road: e.road, terrain: e.terrain });
  ADJ.get(e.b)!.push({ to: e.a, km: e.km, speed: e.speed, road: e.road, terrain: e.terrain });
}
export const adjacency = (id: string) => ADJ.get(id) ?? [];
const NODE_IDX = new Map(NODES.map((n, i) => [n.id, i]));

export const driveMinutes = (km: number, speed: number) => (km / speed) * 60;
export const edgeEnergyKwh = (km: number, v: Vehicle, terrain: number) => km * v.kwhPerKm * terrain;

/** Minutes to add one 0.5 kWh unit starting from battery level `level` (taper above 80%). */
export function chargeUnitMinutes(batteryKwh: number, maxChargeKw: number, stationKw: number, level: number) {
  const power = Math.min(stationKw, maxChargeKw);
  const soc = ((level + 0.5) * UNIT_KWH) / batteryKwh;
  const p = soc > TAPER_AT ? power * 0.5 : power;
  return (UNIT_KWH / p) * 60;
}
/** Time / cost / CO2 to charge `kwh` at a station for a given vehicle starting at `fromPct` (used by the station calculator). */
export function chargeEstimate(v: Vehicle, st: Station, fromPct: number, toPct: number) {
  const L = Math.floor(v.batteryKwh / UNIT_KWH);
  const a = Math.round((fromPct / 100) * L), b = Math.round((toPct / 100) * L);
  let minutes = 0;
  for (let l = a; l < b; l++) minutes += chargeUnitMinutes(v.batteryKwh, v.maxChargeKw, st.kw, l);
  const kwh = Math.max(0, (b - a) * UNIT_KWH);
  return {
    kwh, minutes, cost: kwh > 0 ? st.sessionFee + st.pricePerKwh * kwh : 0,
    co2kg: (kwh / CHARGE_EFFICIENCY) * GRID_KG_PER_KWH * (1 - st.renewablePct / 100),
    effectivePerKwh: kwh > 0 ? (st.sessionFee + st.pricePerKwh * kwh) / kwh : st.pricePerKwh,
    powerKw: Math.min(st.kw, v.maxChargeKw),
  };
}

// ---------- min-heap ----------
class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) {
    let i = this.k.length;
    this.k.push(key); this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= this.k[i]) break;
      [this.k[p], this.k[i]] = [this.k[i], this.k[p]];
      [this.v[p], this.v[i]] = [this.v[i], this.v[p]];
      i = p;
    }
  }
  pop(): [number, number] | undefined {
    if (!this.k.length) return undefined;
    const top: [number, number] = [this.k[0], this.v[0]];
    const lk = this.k.pop()!, lv = this.v.pop()!;
    if (this.k.length) {
      this.k[0] = lk; this.v[0] = lv;
      let i = 0; const n = this.k.length;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < n && this.k[l] < this.k[m]) m = l;
        if (r < n && this.k[r] < this.k[m]) m = r;
        if (m === i) break;
        [this.k[m], this.k[i]] = [this.k[i], this.k[m]];
        [this.v[m], this.v[i]] = [this.v[i], this.v[m]];
        i = m;
      }
    }
    return top;
  }
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Stations that can actually be used: available, not user-blocked. */
export function usableStations(input: Pick<PlanInput, 'blockedStations' | 'stations'>): Station[] {
  const blocked = new Set(input.blockedStations ?? []);
  return (input.stations ?? STATIONS).filter((s) => s.status === 'available' && !blocked.has(s.id));
}

export function planRoute(input: PlanInput): PlanResult {
  const t0 = now();
  const mode = input.mode;
  const w = WEIGHTS[mode];
  const veh = getVehicle(input.vehicleId);
  if (!veh) return fail(mode, `Unknown vehicle "${input.vehicleId}".`);
  const src = resolvePlace(input.from), dst = resolvePlace(input.to);
  if (!src) return fail(mode, `Unknown start location "${input.from}".`);
  if (!dst) return fail(mode, `Unknown destination "${input.to}".`);
  if (src.id === dst.id) return fail(mode, 'Start and destination are the same place.');
  if (!Number.isFinite(input.startSocPct)) return fail(mode, 'Battery percentage must be a number between 0 and 100.');

  const stations = usableStations(input);
  const stationsAt = new Map<string, number[]>();
  stations.forEach((s, i) => { if (!stationsAt.has(s.node)) stationsAt.set(s.node, []); stationsAt.get(s.node)!.push(i); });

  const L = Math.floor(veh.batteryKwh / UNIT_KWH);
  const startL = clamp(Math.round((clamp(input.startSocPct, 0, 100) / 100) * L), 0, L);
  const reservePct = clamp(input.reserveSocPct ?? 10, 0, 90);
  const reserveL = clamp(Math.ceil((reservePct / 100) * L), 0, L);
  const maxL = clamp(Math.floor((clamp(input.maxChargePct ?? 100, 10, 100) / 100) * L), 0, L);
  const W = L + 1;
  const N = NODES.length;
  const S = N * W * 2;
  const enc = (ni: number, l: number, f: number) => (ni * W + l) * 2 + f;
  const needUnits = (km: number, terrain: number) => Math.ceil(edgeEnergyKwh(km, veh, terrain) / UNIT_KWH - 1e-9);

  const dist = new Float64Array(S).fill(Infinity);
  const par = new Int32Array(S).fill(-1);
  const actStation = new Int16Array(S).fill(-1); // >=0 => charged at stations[idx]; -1 => drove
  const closed = new Uint8Array(S);
  const heap = new MinHeap();

  const s0 = enc(NODE_IDX.get(src.id)!, startL, 0);
  dist[s0] = 0;
  heap.push(0, s0);
  const dstIdx = NODE_IDX.get(dst.id)!;

  let expanded = 0, generated = 1, goal = -1;
  const trace: PlanResult['trace'] = [];

  while (heap.size) {
    const [c, s] = heap.pop()!;
    if (closed[s] || c > dist[s]) continue;
    closed[s] = 1;
    expanded++;
    const f = s & 1, t = s >> 1, l = t % W, ni = (t - l) / W;
    if (trace.length < 15) trace.push({ step: expanded, place: NODES[ni].name, socPct: Math.round(((l * UNIT_KWH) / veh.batteryKwh) * 100), cost: Math.round(c * 1000) / 1000, charged: f === 1 });
    if (ni === dstIdx && l >= reserveL) { goal = s; break; }

    const node = NODES[ni];
    // DRIVE
    for (const e of adjacency(node.id)) {
      const nl = l - needUnits(e.km, e.terrain);
      if (nl < reserveL) continue;
      const ns = enc(NODE_IDX.get(e.to)!, nl, 0);
      const nc = c + w.time * driveMinutes(e.km, e.speed);
      if (nc < dist[ns]) { dist[ns] = nc; par[ns] = s; actStation[ns] = -1; heap.push(nc, ns); generated++; }
    }
    // CHARGE (only if we did not just charge here)
    if (f === 0) {
      for (const si of stationsAt.get(node.id) ?? []) {
        const st = stations[si];
        let minutes = 0;
        for (let nl = l + 1; nl <= maxL; nl++) {
          minutes += chargeUnitMinutes(veh.batteryKwh, veh.maxChargeKw, st.kw, nl - 1);
          const kwh = (nl - l) * UNIT_KWH;
          const money = st.sessionFee + st.pricePerKwh * kwh;
          const co2 = (kwh / CHARGE_EFFICIENCY) * GRID_KG_PER_KWH * (1 - st.renewablePct / 100);
          const nc = c + w.money * money + w.time * minutes + w.co2 * co2;
          const ns = enc(ni, nl, 1);
          if (nc < dist[ns]) { dist[ns] = nc; par[ns] = s; actStation[ns] = si; heap.push(nc, ns); generated++; }
        }
      }
    }
  }

  const ms = now() - t0;
  if (goal < 0) {
    return { ...fail(mode, diagnose(src.id, dst.id, veh, startL, reserveL, maxL, L, reservePct, input, stations, stationsAt)), stats: { expanded, generated, ms, states: S } };
  }

  // ----- reconstruct -----
  const states: number[] = [];
  for (let s = goal; s !== -1; s = par[s]) states.push(s);
  states.reverse();
  const dec = (s: number) => { const t = s >> 1, l = t % W; return { ni: (t - l) / W, l, f: s & 1 }; };
  const pct = (l: number) => Math.round(((l * UNIT_KWH) / veh.batteryKwh) * 1000) / 10;

  const path: string[] = [src.id];
  const legs: Leg[] = [];
  const stops: Stop[] = [];
  let driveMin = 0, chargeMin = 0, money = 0, kwhTotal = 0, co2 = 0, dKm = 0, energy = 0, minSoc = pct(startL);

  for (let i = 1; i < states.length; i++) {
    const a = dec(states[i - 1]), b = dec(states[i]);
    const si = actStation[states[i]];
    if (si >= 0) {
      const st = stations[si];
      let minutes = 0;
      for (let l = a.l; l < b.l; l++) minutes += chargeUnitMinutes(veh.batteryKwh, veh.maxChargeKw, st.kw, l);
      const kwh = (b.l - a.l) * UNIT_KWH;
      const cost = st.sessionFee + st.pricePerKwh * kwh;
      const c2 = (kwh / CHARGE_EFFICIENCY) * GRID_KG_PER_KWH * (1 - st.renewablePct / 100);
      stops.push({ stationId: st.id, stationName: st.name, node: st.node, nodeName: NODES[a.ni].name, arriveSocPct: pct(a.l), leaveSocPct: pct(b.l), kwh, minutes, cost, pricePerKwh: st.pricePerKwh, sessionFee: st.sessionFee, kw: Math.min(st.kw, veh.maxChargeKw), renewablePct: st.renewablePct, co2kg: c2 });
      chargeMin += minutes; money += cost; kwhTotal += kwh; co2 += c2;
    } else {
      const from = NODES[a.ni], to = NODES[b.ni];
      const e = adjacency(from.id).find((x) => x.to === to.id)!;
      const minutes = driveMinutes(e.km, e.speed);
      legs.push({ from: from.id, to: to.id, km: e.km, minutes, kwh: edgeEnergyKwh(e.km, veh, e.terrain), socBeforePct: pct(a.l), socAfterPct: pct(b.l), road: e.road });
      path.push(to.id);
      driveMin += minutes; dKm += e.km; energy += edgeEnergyKwh(e.km, veh, e.terrain);
      minSoc = Math.min(minSoc, pct(b.l));
    }
  }
  const end = dec(goal);
  return {
    ok: true, mode, from: src.id, to: dst.id, vehicleId: veh.id, startSocPct: input.startSocPct, reserveSocPct: reservePct, path, legs, stops,
    totals: {
      distanceKm: dKm, driveMin, chargeMin, totalMin: driveMin + chargeMin, chargingCost: money, kwhCharged: kwhTotal, co2kg: co2,
      arrivalSocPct: pct(end.l), energyUsedKwh: energy, minSocPct: minSoc, costPerKm: dKm ? money / dKm : 0,
    },
    stats: { expanded, generated, ms, states: S }, objective: dist[goal], trace,
  };
}

export function compareModes(base: Omit<PlanInput, 'mode'>): Record<Mode, PlanResult> {
  return { cheapest: planRoute({ ...base, mode: 'cheapest' }), fastest: planRoute({ ...base, mode: 'fastest' }), eco: planRoute({ ...base, mode: 'eco' }) };
}

// ---------------------------------------------------------------------------------------------
// Why is a trip impossible? Plain-language diagnosis (uses graph searches, not guesses).
// ---------------------------------------------------------------------------------------------
function diagnose(
  srcId: string, dstId: string, veh: Vehicle, startL: number, reserveL: number, maxL: number, L: number, reservePct: number,
  input: PlanInput, stations: Station[], stationsAt: Map<string, number[]>,
): string {
  const srcName = getNode(srcId)!.name, dstName = getNode(dstId)!.name;
  const need = (km: number, terrain: number) => Math.ceil(edgeEnergyKwh(km, veh, terrain) / UNIT_KWH - 1e-9);
  const hasStation = (id: string) => (stationsAt.get(id)?.length ?? 0) > 0;
  const usableUnits = Math.max(0, maxL - reserveL);
  const usableKwh = (usableUnits * UNIT_KWH).toFixed(1);
  const pctOf = (l: number) => Math.round(((l * UNIT_KWH) / veh.batteryKwh) * 100);

  // A) Could the trip work at all with a full battery at the start? (recharge at every node that has an available charger)
  const reach = new Set<string>([srcId]);
  const queue = [srcId];
  while (queue.length) {
    const u = queue.pop()!;
    if (u !== srcId && !hasStation(u)) continue; // cannot continue from a place without a charger
    for (const e of adjacency(u)) {
      if (need(e.km, e.terrain) > usableUnits || reach.has(e.to)) continue;
      reach.add(e.to); queue.push(e.to);
    }
  }
  if (!reach.has(dstId)) {
    let gap: { a: string; b: string; km: number; kwh: number } | null = null;
    for (const u of reach) {
      if (u !== srcId && !hasStation(u)) continue;
      for (const e of adjacency(u)) {
        if (reach.has(e.to)) continue;
        const kwh = edgeEnergyKwh(e.km, veh, e.terrain);
        if (!gap || e.km < gap.km) gap = { a: u, b: e.to, km: e.km, kwh };
      }
    }
    const blockedHint = (input.blockedStations?.length ?? 0) > 0 ? ' Some stations are marked unavailable, which can also cut off the route.' : '';
    if (gap) {
      return `${veh.name} cannot complete this trip: the shortest uncharged gap on the way is ${getNode(gap.a)!.name} → ${getNode(gap.b)!.name} (${gap.km} km, ~${gap.kwh.toFixed(1)} kWh), but only ${usableKwh} kWh is usable with a ${reservePct}% reserve. Try a longer-range EV or a lower reserve.${blockedHint}`;
    }
    return `No chargers are available on the way to ${dstName}, so ${veh.name} cannot complete this trip.${blockedHint}`;
  }

  // B) Reachable with a full battery, but not from the current battery level: find what the current charge can reach.
  if (startL < reserveL) {
    return `Your battery (${pctOf(startL)}%) is already below the ${reservePct}% safety reserve and there is no available charger in ${srcName}. Charge the car first or lower the reserve.`;
  }
  const best = new Map<string, number>([[srcId, startL]]);
  const stack = [srcId];
  while (stack.length) {
    const u = stack.pop()!;
    const lu = best.get(u)!;
    for (const e of adjacency(u)) {
      const nl = lu - need(e.km, e.terrain);
      if (nl < reserveL) continue;
      if (nl > (best.get(e.to) ?? -1)) { best.set(e.to, nl); stack.push(e.to); }
    }
  }
  const chargeable = [...best.keys()].filter((id) => hasStation(id));
  const rangeKm = Math.round(((startL - reserveL) * UNIT_KWH) / veh.kwhPerKm);
  if (!chargeable.length) {
    // nearest available charger by road km (Dijkstra), and the battery needed to reach it
    const d = new Map<string, number>([[srcId, 0]]); const e0 = new Map<string, number>([[srcId, 0]]);
    const done = new Set<string>();
    for (;;) {
      let u: string | null = null;
      for (const [k, v] of d) if (!done.has(k) && (u === null || v < d.get(u)!)) u = k;
      if (u === null) break;
      done.add(u);
      if (u !== srcId && hasStation(u)) break;
      for (const e of adjacency(u)) {
        if (d.get(e.to) === undefined || d.get(u)! + e.km < d.get(e.to)!) { d.set(e.to, d.get(u)! + e.km); e0.set(e.to, (e0.get(u) ?? 0) + need(e.km, e.terrain)); }
      }
    }
    const nearest = [...done].filter((id) => id !== srcId && hasStation(id)).sort((a, b) => d.get(a)! - d.get(b)!)[0];
    if (nearest) {
      const unitsNeeded = (e0.get(nearest) ?? 0) + reserveL;
      const minPct = Math.min(100, Math.ceil(pctOf(unitsNeeded) / 5) * 5);
      return `Not enough battery: with ${pctOf(startL)}% charge and a ${reservePct}% reserve you can drive about ${rangeKm} km, but there is no available charger in ${srcName} and the nearest one is ${getNode(nearest)!.name} (${Math.round(d.get(nearest)!)} km by road). Start with at least ~${minPct}% battery, or lower the reserve.`;
    }
  }
  return `No feasible plan found with ${pctOf(startL)}% battery and a ${reservePct}% reserve (range about ${rangeKm} km before the reserve). Try a higher starting charge, a lower reserve, or a different EV.`;
}

/** Nodes/stations near a place (straight line), for the station finder. */
export { getNode };
