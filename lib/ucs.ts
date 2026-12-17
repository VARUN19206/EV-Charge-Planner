// Uniform Cost Search (UCS) planner for EV trips with charging stops.
//
// State  = (place, battery level in 0.5 kWh units, justCharged flag)
// Moves  = DRIVE along a road   -> uses energy, adds travel-time cost (never below the safety reserve)
//          CHARGE at a station  -> to any higher level; adds money (fee + Rs/kWh * kWh) + charge-time (+ CO2 for eco)
// Cost   = money*w.money + minutes*w.time + kgCO2*w.co2   (weights per mode)
// UCS always expands the cheapest frontier state first (min-heap), so the first time the goal
// (destination with battery >= reserve) is popped, the plan is optimal for that objective.

import { EDGES, STATIONS, NODES, getVehicle, resolvePlace, type Station } from './data';

export type Mode = 'cheapest' | 'fastest' | 'eco';
export const MODES: Mode[] = ['cheapest', 'fastest', 'eco'];

/** Objective weights. 'cheapest' is the assessment objective: minimise charging cost (time only breaks ties). */
export const WEIGHTS: Record<Mode, { money: number; time: number; co2: number }> = {
  cheapest: { money: 1, time: 0.02, co2: 0 },
  fastest: { money: 0.01, time: 1, co2: 0 },
  eco: { money: 1, time: 0.05, co2: 12 }, // Rs-equivalent penalty per kg CO2
};

export const UNIT_KWH = 0.5;
export const GRID_KG_PER_KWH = 0.71; // India grid average, rough
export const TAPER_AT = 0.8; // charging power halves above 80% SoC

export interface PlanInput {
  from: string; to: string; vehicleId: string;
  startSocPct: number; reserveSocPct?: number; maxChargePct?: number; mode: Mode;
}
export interface Leg { from: string; to: string; km: number; minutes: number; socBeforePct: number; socAfterPct: number; road: string }
export interface Stop {
  stationId: string; stationName: string; node: string; nodeName: string;
  arriveSocPct: number; leaveSocPct: number; kwh: number; minutes: number; cost: number; pricePerKwh: number; kw: number;
}
export interface PlanResult {
  ok: boolean; reason?: string; mode: Mode;
  from?: string; to?: string; vehicleId?: string;
  path: string[]; legs: Leg[]; stops: Stop[];
  totals: { distanceKm: number; driveMin: number; chargeMin: number; totalMin: number; chargingCost: number; kwhCharged: number; co2kg: number; arrivalSocPct: number };
  stats: { expanded: number; generated: number; ms: number; states: number };
  objective: number;
  trace: { step: number; place: string; socPct: number; cost: number; charged: boolean }[];
}

const emptyTotals = { distanceKm: 0, driveMin: 0, chargeMin: 0, totalMin: 0, chargingCost: 0, kwhCharged: 0, co2kg: 0, arrivalSocPct: 0 };
const fail = (mode: Mode, reason: string): PlanResult => ({
  ok: false, reason, mode, path: [], legs: [], stops: [], totals: { ...emptyTotals },
  stats: { expanded: 0, generated: 0, ms: 0, states: 0 }, objective: 0, trace: [],
});

// ---------- graph helpers ----------
type Adj = { to: string; km: number; speed: number; road: string };
const ADJ = new Map<string, Adj[]>();
for (const e of EDGES) {
  if (!ADJ.has(e.a)) ADJ.set(e.a, []);
  if (!ADJ.has(e.b)) ADJ.set(e.b, []);
  ADJ.get(e.a)!.push({ to: e.b, km: e.km, speed: e.speed, road: e.road });
  ADJ.get(e.b)!.push({ to: e.a, km: e.km, speed: e.speed, road: e.road });
}
export const adjacency = (id: string) => ADJ.get(id) ?? [];
const NODE_IDX = new Map(NODES.map((n, i) => [n.id, i]));
const STATION_LIST = STATIONS;
const STATIONS_AT = new Map<string, number[]>();
STATION_LIST.forEach((s, i) => {
  if (!STATIONS_AT.has(s.node)) STATIONS_AT.set(s.node, []);
  STATIONS_AT.get(s.node)!.push(i);
});
export const stationsAt = (node: string): Station[] => (STATIONS_AT.get(node) ?? []).map((i) => STATION_LIST[i]);

export const driveMinutes = (km: number, speed: number) => (km / speed) * 60;

/** Minutes to add one 0.5 kWh unit starting from battery level `level` (taper above 80%). */
export function chargeUnitMinutes(batteryKwh: number, maxChargeKw: number, stationKw: number, level: number) {
  const power = Math.min(stationKw, maxChargeKw);
  const soc = ((level + 0.5) * UNIT_KWH) / batteryKwh;
  const p = soc > TAPER_AT ? power * 0.5 : power;
  return (UNIT_KWH / p) * 60;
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

export function planRoute(input: PlanInput): PlanResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const mode = input.mode;
  const w = WEIGHTS[mode];
  const veh = getVehicle(input.vehicleId);
  if (!veh) return fail(mode, `Unknown vehicle "${input.vehicleId}".`);
  const src = resolvePlace(input.from), dst = resolvePlace(input.to);
  if (!src) return fail(mode, `Unknown start place "${input.from}".`);
  if (!dst) return fail(mode, `Unknown destination "${input.to}".`);
  if (src.id === dst.id) return fail(mode, 'Start and destination are the same place.');

  const L = Math.floor(veh.batteryKwh / UNIT_KWH);
  const startL = clamp(Math.round((clamp(input.startSocPct, 0, 100) / 100) * L), 0, L);
  const reserveL = clamp(Math.ceil((clamp(input.reserveSocPct ?? 10, 0, 90) / 100) * L), 0, L);
  const maxL = clamp(Math.floor((clamp(input.maxChargePct ?? 100, 10, 100) / 100) * L), 0, L);
  const W = L + 1;
  const N = NODES.length;
  const S = N * W * 2;
  const enc = (ni: number, l: number, f: number) => (ni * W + l) * 2 + f;

  const dist = new Float64Array(S).fill(Infinity);
  const par = new Int32Array(S).fill(-1);
  const actStation = new Int16Array(S).fill(-1); // >=0 => charge at that station, -1 => drive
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
    if (trace.length < 15) trace.push({ step: expanded, place: NODES[ni].name, socPct: Math.round(((l * UNIT_KWH) / veh.batteryKwh) * 100), cost: Math.round(c * 100) / 100, charged: f === 1 });
    if (ni === dstIdx && l >= reserveL) { goal = s; break; }

    const node = NODES[ni];
    // DRIVE
    for (const e of adjacency(node.id)) {
      const need = Math.ceil((e.km * veh.kwhPerKm) / UNIT_KWH);
      const nl = l - need;
      if (nl < reserveL) continue;
      const ns = enc(NODE_IDX.get(e.to)!, nl, 0);
      const nc = c + w.time * driveMinutes(e.km, e.speed);
      if (nc < dist[ns]) { dist[ns] = nc; par[ns] = s; actStation[ns] = -1; heap.push(nc, ns); generated++; }
    }
    // CHARGE (only if we did not just charge here)
    if (f === 0) {
      for (const si of STATIONS_AT.get(node.id) ?? []) {
        const st = STATION_LIST[si];
        let minutes = 0;
        for (let nl = l + 1; nl <= maxL; nl++) {
          minutes += chargeUnitMinutes(veh.batteryKwh, veh.maxChargeKw, st.kw, nl - 1);
          const kwh = (nl - l) * UNIT_KWH;
          const money = st.sessionFee + st.pricePerKwh * kwh;
          const co2 = kwh * GRID_KG_PER_KWH * (1 - st.renewablePct / 100);
          const nc = c + w.money * money + w.time * minutes + w.co2 * co2;
          const ns = enc(ni, nl, 1);
          if (nc < dist[ns]) { dist[ns] = nc; par[ns] = s; actStation[ns] = si; heap.push(nc, ns); generated++; }
        }
      }
    }
  }

  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  if (goal < 0) {
    return { ...fail(mode, 'No feasible plan. The battery cannot bridge the gap between chargers with this start charge / reserve. Try a higher start charge or a lower reserve.'), stats: { expanded, generated, ms, states: S } };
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
  let driveMin = 0, chargeMin = 0, money = 0, kwhTotal = 0, co2 = 0, dKm = 0;

  for (let i = 1; i < states.length; i++) {
    const a = dec(states[i - 1]), b = dec(states[i]);
    const si = actStation[states[i]];
    if (si >= 0) {
      const st = STATION_LIST[si];
      let minutes = 0;
      for (let l = a.l; l < b.l; l++) minutes += chargeUnitMinutes(veh.batteryKwh, veh.maxChargeKw, st.kw, l);
      const kwh = (b.l - a.l) * UNIT_KWH;
      const cost = st.sessionFee + st.pricePerKwh * kwh;
      stops.push({ stationId: st.id, stationName: st.name, node: st.node, nodeName: NODES[a.ni].name, arriveSocPct: pct(a.l), leaveSocPct: pct(b.l), kwh, minutes, cost, pricePerKwh: st.pricePerKwh, kw: Math.min(st.kw, veh.maxChargeKw) });
      chargeMin += minutes; money += cost; kwhTotal += kwh;
      co2 += kwh * GRID_KG_PER_KWH * (1 - st.renewablePct / 100);
    } else {
      const from = NODES[a.ni], to = NODES[b.ni];
      const e = adjacency(from.id).find((x) => x.to === to.id)!;
      const minutes = driveMinutes(e.km, e.speed);
      legs.push({ from: from.id, to: to.id, km: e.km, minutes, socBeforePct: pct(a.l), socAfterPct: pct(b.l), road: e.road });
      path.push(to.id);
      driveMin += minutes; dKm += e.km;
    }
  }
  const end = dec(goal);
  return {
    ok: true, mode, from: src.id, to: dst.id, vehicleId: veh.id, path, legs, stops,
    totals: {
      distanceKm: dKm, driveMin, chargeMin, totalMin: driveMin + chargeMin,
      chargingCost: money, kwhCharged: kwhTotal, co2kg: co2, arrivalSocPct: pct(end.l),
    },
    stats: { expanded, generated, ms, states: S }, objective: dist[goal], trace,
  };
}

export function compareModes(base: Omit<PlanInput, 'mode'>): Record<Mode, PlanResult> {
  return { cheapest: planRoute({ ...base, mode: 'cheapest' }), fastest: planRoute({ ...base, mode: 'fastest' }), eco: planRoute({ ...base, mode: 'eco' }) };
}
