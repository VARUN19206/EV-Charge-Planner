// Agentic layer. The assistant perceives a natural-language request, extracts trip "slots", asks for anything missing,
// calls real application tools (UCS planner, station finder, explainer ...), observes the results, and explains.
//
// Engines (all use the SAME tools, so numbers always come from the planner - never from generated text):
//   "gemini"      : GEMINI_API_KEY set  -> Gemini function-calling loop
//   "claude"      : ANTHROPIC_API_KEY   -> Claude tool-use loop
//   "rule-based"  : no key / LLM error  -> deterministic NLU + the same tools (works offline)

import {
  NODES, VEHICLES, STATIONS, PLACE_ALIASES, DATA_SOURCE_NOTE, resolvePlace, suggestPlaces, getVehicle, getNode, getStation,
  haversineKm, vehicleRangeKm, placeLabel, type Station,
} from './data';
import { chargeEstimate, compareModes, planRoute, usableStations, MODES, type Mode, type PlanResult } from './ucs';
import { explainPlan, type Explanation } from './explain';
import { MODE_LABEL, MODE_SHORT, fmtMin, inr } from './format';

export type Intent = 'plan' | 'feasibility' | 'stations_along' | 'stations_near' | 'compare_modes' | 'compare_stations' | 'explain' | 'vehicle_info' | 'help';
export interface Slots { from?: string; to?: string; vehicleId?: string; socPct?: number; reservePct?: number; mode?: Mode; place?: string; pending?: Intent }
export interface AgentStep { kind: 'perceive' | 'think' | 'tool' | 'observe' | 'answer'; title: string; detail?: string; tool?: string; input?: unknown; output?: unknown }
export interface StationRow {
  id: string; name: string; place: string; state: string; pricePerKwh: number; kw: number; sessionFee: number; renewablePct: number;
  status: Station['status']; usedInPlan?: boolean; km?: number; totalCost?: number; effectivePerKwh?: number; minutes?: number;
}
export interface AgentRun {
  engine: 'gemini' | 'claude' | 'rule-based'; steps: AgentStep[]; answer: string; slots: Slots;
  plan?: PlanResult; alternatives?: Record<Mode, PlanResult>; stations?: StationRow[]; explanation?: Explanation;
  needs?: string[]; quickReplies?: string[]; note?: string;
}
export interface HistoryMsg { role: 'user' | 'assistant'; text: string }
export interface AgentCtx { blocked: string[]; slots: Slots; history: HistoryMsg[] }

// ---------------------------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------------------------
const VEHICLE_IDS = VEHICLES.map((v) => v.id);
const tripProps = {
  from: { type: 'string', description: 'Start place (any Karnataka district or listed city)' },
  to: { type: 'string', description: 'Destination place' },
  vehicle_id: { type: 'string', enum: VEHICLE_IDS },
  start_soc_pct: { type: 'number', description: 'Current battery percentage 0-100' },
  reserve_pct: { type: 'number', description: 'Minimum battery reserve %, default 10' },
};
export const TOOL_DEFS = [
  { name: 'resolve_place', description: `Resolve a place name (aliases like Bangalore, Mysore, Kodagu allowed) to a node. Known: all 31 Karnataka districts plus cities in South/West India (${NODES.length} places).`, input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'list_vehicles', description: 'List supported EV models with battery, consumption and range.', input_schema: { type: 'object', properties: {} } },
  { name: 'get_vehicle_info', description: 'Battery, consumption, range and charging details for one EV model.', input_schema: { type: 'object', properties: { vehicle_id: { type: 'string', enum: VEHICLE_IDS } }, required: ['vehicle_id'] } },
  { name: 'find_stations_near', description: 'Find charging stations near a place (sorted by distance) with price, power and availability. Data is SAMPLE data.', input_schema: { type: 'object', properties: { place: { type: 'string' }, radius_km: { type: 'number' } }, required: ['place'] } },
  { name: 'stations_along_route', description: 'Plan the cheapest journey and list every charging station located along the road route, marking those used by the plan.', input_schema: { type: 'object', properties: tripProps, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
  { name: 'compare_stations', description: 'Compare charging stations on cost and time for a given energy amount. Give station_ids OR a place.', input_schema: { type: 'object', properties: { station_ids: { type: 'array', items: { type: 'string' } }, place: { type: 'string' }, kwh: { type: 'number', description: 'Energy to charge, default 20' }, vehicle_id: { type: 'string', enum: VEHICLE_IDS } } } },
  { name: 'check_reachability', description: 'Can the EV reach the destination from the current battery? Checks both without charging and with charging stops.', input_schema: { type: 'object', properties: tripProps, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
  { name: 'plan_route', description: 'Run Uniform Cost Search to plan a journey with optimal charging stops. mode: cheapest (default), fastest or eco.', input_schema: { type: 'object', properties: { ...tripProps, mode: { type: 'string', enum: ['cheapest', 'fastest', 'eco'] } }, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
  { name: 'compare_modes', description: 'Plan the same journey in all three modes and compare cost, time and CO2.', input_schema: { type: 'object', properties: tripProps, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
  { name: 'explain_route', description: 'Explain why a route was recommended (computed from real alternative plans).', input_schema: { type: 'object', properties: { ...tripProps, mode: { type: 'string', enum: ['cheapest', 'fastest', 'eco'] } }, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
] as const;

const summarize = (p: PlanResult) =>
  !p.ok ? { ok: false, mode: p.mode, reason: p.reason } : {
    ok: true, mode: p.mode, route: p.path.map((id) => getNode(id)?.name), distanceKm: p.totals.distanceKm,
    totalTime: fmtMin(p.totals.totalMin), drivingTime: fmtMin(p.totals.driveMin), chargingTime: fmtMin(p.totals.chargeMin),
    chargingCostInr: Math.round(p.totals.chargingCost), co2kg: Math.round(p.totals.co2kg * 10) / 10, arrivalSocPct: Math.round(p.totals.arrivalSocPct),
    nodesExpandedByUCS: p.stats.expanded,
    stops: p.stops.map((s) => ({ stationId: s.stationId, station: s.stationName, place: s.nodeName, arriveSocPct: Math.round(s.arriveSocPct), leaveSocPct: Math.round(s.leaveSocPct), kwh: Math.round(s.kwh * 10) / 10, costInr: Math.round(s.cost), pricePerKwh: s.pricePerKwh, minutes: Math.round(s.minutes) })),
  };

const row = (s: Station, extra: Partial<StationRow> = {}): StationRow => ({
  id: s.id, name: s.name, place: getNode(s.node)?.name ?? s.node, state: getNode(s.node)?.state ?? '', pricePerKwh: s.pricePerKwh, kw: s.kw,
  sessionFee: s.sessionFee, renewablePct: s.renewablePct, status: s.status, ...extra,
});

interface ToolOut { result: unknown; plan?: PlanResult; alternatives?: Record<Mode, PlanResult>; stations?: StationRow[]; explanation?: Explanation; slots?: Partial<Slots> }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function tripBase(a: any, ctx: AgentCtx) {
  return { from: String(a.from ?? ''), to: String(a.to ?? ''), vehicleId: String(a.vehicle_id ?? ''), startSocPct: Number(a.start_soc_pct), reserveSocPct: a.reserve_pct === undefined ? 10 : Number(a.reserve_pct), blockedStations: ctx.blocked };
}
const slotsOf = (a: ReturnType<typeof tripBase>, mode?: Mode): Partial<Slots> => ({
  from: resolvePlace(a.from)?.id, to: resolvePlace(a.to)?.id, vehicleId: getVehicle(a.vehicleId)?.id, socPct: a.startSocPct, reservePct: a.reserveSocPct, ...(mode ? { mode } : {}),
});
function badTrip(a: ReturnType<typeof tripBase>): string | null {
  for (const [k, v] of [['start', a.from], ['destination', a.to]] as const) {
    if (!resolvePlace(v)) { const s = suggestPlaces(v).map((n) => n.name); return `Unknown ${k} "${v}".${s.length ? ` Did you mean ${s.join(', ')}?` : ''}`; }
  }
  if (resolvePlace(a.from)!.id === resolvePlace(a.to)!.id) return 'Start and destination are the same place.';
  if (!getVehicle(a.vehicleId)) return `Unknown vehicle "${a.vehicleId}". Options: ${VEHICLE_IDS.join(', ')}.`;
  if (!Number.isFinite(a.startSocPct) || a.startSocPct < 0 || a.startSocPct > 100) return 'Battery percentage must be between 0 and 100.';
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function execTool(name: string, a: any, ctx: AgentCtx): ToolOut {
  try {
    switch (name) {
      case 'resolve_place': {
        const n = resolvePlace(String(a.query ?? ''));
        if (n) return { result: { id: n.id, name: n.name, district: n.district, state: n.state, kind: n.kind } };
        return { result: { error: `Unknown place "${a.query}"`, suggestions: suggestPlaces(String(a.query ?? '')).map((x) => x.name) } };
      }
      case 'list_vehicles':
        return { result: VEHICLES.map((v) => ({ id: v.id, name: v.name, batteryKwh: v.batteryKwh, kwhPerKm: v.kwhPerKm, rangeKm: vehicleRangeKm(v), maxChargeKw: v.maxChargeKw })) };
      case 'get_vehicle_info': {
        const v = getVehicle(String(a.vehicle_id));
        if (!v) return { result: { error: `Unknown vehicle "${a.vehicle_id}"`, options: VEHICLE_IDS } };
        const fast = chargeEstimate(v, { ...STATIONS[0], kw: 500 }, 10, 80);
        return { result: { id: v.id, name: v.name, batteryKwh: v.batteryKwh, consumptionKwhPerKm: v.kwhPerKm, estimatedRangeKm: vehicleRangeKm(v), usableRangeWith10PctReserveKm: Math.round(vehicleRangeKm(v) * 0.9), maxDcChargeKw: v.maxChargeKw, connector: v.connector, minutes10to80PctAtMaxPower: Math.round(fast.minutes) }, slots: { vehicleId: v.id } };
      }
      case 'find_stations_near': {
        const n = resolvePlace(String(a.place ?? ''));
        if (!n) return { result: { error: `Unknown place "${a.place}"`, suggestions: suggestPlaces(String(a.place ?? '')).map((x) => x.name) } };
        const r = Number(a.radius_km ?? 60);
        const list = STATIONS.map((s) => { const sn = getNode(s.node)!; return { s, d: haversineKm(n.lat, n.lon, sn.lat, sn.lon) }; })
          .filter((x) => x.d <= r).sort((x, y) => x.d - y.d).slice(0, 12)
          .map(({ s, d }) => row(s, { km: Math.round(d) }));
        return { result: { place: n.name, radiusKm: r, count: list.length, stations: list, note: DATA_SOURCE_NOTE }, stations: list, slots: { place: n.id } };
      }
      case 'stations_along_route': {
        const base = tripBase(a, ctx); const bad = badTrip(base); if (bad) return { result: { error: bad } };
        const plan = planRoute({ ...base, mode: 'cheapest' });
        if (!plan.ok) return { result: { error: plan.reason }, plan, slots: slotsOf(base) };
        const used = new Set(plan.stops.map((s) => s.stationId));
        const blocked = new Set(ctx.blocked);
        let cum = 0; const out: StationRow[] = [];
        plan.path.forEach((id, i) => {
          if (i > 0) cum += plan.legs[i - 1].km;
          STATIONS.filter((s) => s.node === id).forEach((s) => out.push(row(s, { km: Math.round(cum), usedInPlan: used.has(s.id), status: blocked.has(s.id) ? 'maintenance' : s.status })));
        });
        return { result: { route: plan.path.map((id) => getNode(id)!.name), distanceKm: plan.totals.distanceKm, stationsOnRoute: out.length, available: out.filter((s) => s.status === 'available').length, usedInCheapestPlan: plan.stops.map((s) => s.stationName), note: DATA_SOURCE_NOTE, stations: out }, plan, stations: out, slots: slotsOf(base) };
      }
      case 'compare_stations': {
        const v = getVehicle(String(a.vehicle_id ?? 'nexon')) ?? getVehicle('nexon')!;
        const kwh = Math.max(1, Number(a.kwh ?? 20));
        let list: Station[] = [];
        if (Array.isArray(a.station_ids) && a.station_ids.length) list = a.station_ids.map((id: string) => getStation(id)).filter(Boolean) as Station[];
        else if (a.place) {
          const n = resolvePlace(String(a.place));
          if (!n) return { result: { error: `Unknown place "${a.place}"`, suggestions: suggestPlaces(String(a.place)).map((x) => x.name) } };
          list = STATIONS.map((s) => ({ s, d: haversineKm(n.lat, n.lon, getNode(s.node)!.lat, getNode(s.node)!.lon) })).filter((x) => x.d <= 60).sort((x, y) => x.d - y.d).slice(0, 6).map((x) => x.s);
        }
        if (list.length < 2) return { result: { error: 'I need at least two stations (or a place with stations nearby) to compare.' } };
        const toPct = Math.min(100, 20 + (kwh / v.batteryKwh) * 100);
        const rows = list.map((s) => { const e = chargeEstimate(v, s, 20, toPct); return row(s, { totalCost: e.cost, effectivePerKwh: e.effectivePerKwh, minutes: e.minutes }); })
          .sort((x, y) => (x.totalCost ?? 0) - (y.totalCost ?? 0));
        const usable = rows.filter((r) => r.status === 'available');
        const best = usable[0] ?? rows[0];
        const quickest = [...usable].sort((x, y) => (x.minutes ?? 0) - (y.minutes ?? 0))[0];
        return { result: { kwh: Math.round(kwh * 10) / 10, vehicle: v.name, mostEconomical: best?.name, fastest: quickest?.name, ranking: rows, note: DATA_SOURCE_NOTE }, stations: rows };
      }
      case 'check_reachability': {
        const base = tripBase(a, ctx); const bad = badTrip(base); if (bad) return { result: { error: bad } };
        const v = getVehicle(base.vehicleId)!;
        const direct = planRoute({ ...base, mode: 'fastest', stations: [] });
        const withCharging = planRoute({ ...base, mode: 'cheapest' });
        const rangeKm = Math.max(0, Math.round((((base.startSocPct - base.reserveSocPct) / 100) * v.batteryKwh) / v.kwhPerKm));
        return {
          result: {
            rangeNowKm: rangeKm, reachableWithoutCharging: direct.ok, directDistanceKm: direct.ok ? direct.totals.distanceKm : undefined,
            arrivalSocPctWithoutCharging: direct.ok ? Math.round(direct.totals.arrivalSocPct) : undefined,
            feasibleWithCharging: withCharging.ok, plan: summarize(withCharging), reason: withCharging.ok ? undefined : withCharging.reason,
          },
          plan: withCharging.ok ? withCharging : direct.ok ? direct : withCharging, slots: slotsOf(base),
        };
      }
      case 'plan_route': {
        const base = tripBase(a, ctx); const bad = badTrip(base); if (bad) return { result: { error: bad } };
        const mode = (MODES as string[]).includes(a.mode) ? (a.mode as Mode) : 'cheapest';
        const plan = planRoute({ ...base, mode });
        return { result: summarize(plan), plan, slots: slotsOf(base, mode) };
      }
      case 'compare_modes': {
        const base = tripBase(a, ctx); const bad = badTrip(base); if (bad) return { result: { error: bad } };
        const alt = compareModes(base);
        return { result: MODES.map((m) => summarize(alt[m])), alternatives: alt, plan: alt.cheapest, slots: slotsOf(base) };
      }
      case 'explain_route': {
        const base = tripBase(a, ctx); const bad = badTrip(base); if (bad) return { result: { error: bad } };
        const mode = (MODES as string[]).includes(a.mode) ? (a.mode as Mode) : 'cheapest';
        const ex = explainPlan({ ...base, mode });
        return { result: ex, explanation: ex, plan: planRoute({ ...base, mode }), slots: slotsOf(base, mode) };
      }
      default:
        return { result: { error: `Unknown tool ${name}` } };
    }
  } catch (e) {
    return { result: { error: String(e) } };
  }
}

// ---------------------------------------------------------------------------------------------
// Rule-based natural-language understanding
// ---------------------------------------------------------------------------------------------
const VEHICLE_KEYWORDS: [RegExp, string][] = [
  [/tiago/i, 'tiago'], [/punch/i, 'punch'], [/nexon/i, 'nexon'], [/curvv/i, 'curvv'], [/xuv\s?400|mahindra/i, 'xuv400'],
  [/windsor/i, 'windsor'], [/\bzs\b|\bmg\b/i, 'zs'], [/atto|byd/i, 'atto3'], [/ioniq|hyundai/i, 'ioniq5'],
];

const PLACE_NAMES: [string, string][] = [
  ...NODES.map((n) => [n.name.toLowerCase(), n.id] as [string, string]),
  ...NODES.filter((n) => n.district && n.district !== n.name).map((n) => [n.district!.toLowerCase(), n.id] as [string, string]),
  ...Object.entries(PLACE_ALIASES),
].sort((a, b) => b[0].length - a[0].length);

function findPlaceHits(lower: string) {
  const hits: { id: string; index: number; len: number }[] = [];
  for (const [name, id] of PLACE_NAMES) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower))) {
      const mi = m.index;
      if (!hits.some((h) => mi < h.index + h.len && mi + name.length > h.index)) hits.push({ id, index: mi, len: name.length });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}
const TAIL = '(?=\\s+(?:in|with|using|on|at|by|for|if|and|when|via|while|having|my|i|please|battery|charge)\\b|\\s+\\d|[,.?!;]|$)';

interface Parsed { slots: Slots; intent: Intent | null; invalid: string[]; stationHits: Station[]; mentionedVehicle: boolean; mentionedPlaceOnly?: string }

function parse(text: string, prev: Slots): Parsed {
  const lower = text.toLowerCase();
  const slots: Slots = { ...prev };
  const invalid: string[] = [];
  const isPlaceyWord = (s: string) => !/^(the|a|an|my|this|that|it|here|there|home|destination|start|origin|city|town)$/i.test(s.trim());

  // --- places ---
  const ft = new RegExp(`\\bfrom\\s+(.+?)\\s+to\\s+(.+?)${TAIL}`, 'i').exec(text);
  let setFrom = false, setTo = false;
  if (ft) {
    for (const [raw, key] of [[ft[1], 'from'], [ft[2], 'to']] as const) {
      const hit = resolvePlace(raw) ?? (() => { const h = findPlaceHits(raw.toLowerCase())[0]; return h ? getNode(h.id)! : null; })();
      if (hit) { slots[key] = hit.id; if (key === 'from') setFrom = true; else setTo = true; }
      else if (isPlaceyWord(raw)) invalid.push(raw.trim());
    }
  }
  const hits = findPlaceHits(lower);
  if (!setFrom || !setTo) {
    const rest = hits.filter((h) => h.id !== slots.from || !setFrom).filter((h) => !(setFrom && h.id === slots.from) && !(setTo && h.id === slots.to));
    for (const h of rest) {
      const before = lower.slice(Math.max(0, h.index - 10), h.index);
      if (/\b(to|towards|reach|at)\s+$/.test(before) && !setTo) { slots.to = h.id; setTo = true; }
      else if (/\bfrom\s+$/.test(before) && !setFrom) { slots.from = h.id; setFrom = true; }
    }
    const remain = rest.filter((h) => h.id !== slots.from || !setFrom).filter((h) => !(setFrom && h.id === slots.from) && !(setTo && h.id === slots.to));
    if (!setFrom && !setTo && remain.length >= 2) { slots.from = remain[0].id; slots.to = remain[1].id; setFrom = setTo = true; }
    else if (remain.length === 1 && !setFrom && !setTo) {
      // a single bare place: remember as "place" (used by station questions) - and as destination/start if one is missing
      slots.place = remain[0].id;
      if (!prev.from && prev.to) slots.from = remain[0].id; else if (!prev.to && prev.from) slots.to = remain[0].id;
      else if (!prev.from && !prev.to) { /* ambiguous: keep as place */ }
    }
  }
  // "to X" / "from X" where X is unknown -> invalid location (only when it clearly follows to/from and looks like a name)
  const loose = /\b(?:to|from)\s+([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+)?)/g;
  let lm: RegExpExecArray | null;
  while ((lm = loose.exec(text))) {
    const cand = lm[1];
    if (!resolvePlace(cand) && !findPlaceHits(cand.toLowerCase()).length && !VEHICLE_KEYWORDS.some(([re]) => re.test(cand)) && isPlaceyWord(cand) && !/^(Plan|Find|Compare|Explain|Show|Mysuru|Which|What|How|Can|Is|Are|Do|Does)$/i.test(cand) && !invalid.includes(cand)) invalid.push(cand);
  }

  // --- vehicle ---
  const veh = VEHICLE_KEYWORDS.find(([re]) => re.test(text));
  if (veh) slots.vehicleId = veh[1];

  // --- battery / reserve ---
  const pcts = [...text.matchAll(/(\d{1,3}(?:\.\d+)?)\s*(?:%|percent|per cent)/gi)];
  let socSet = false;
  for (const m of pcts) {
    const idx = m.index ?? 0;
    const around = lower.slice(Math.max(0, idx - 28), idx) + '|' + lower.slice(idx + m[0].length, idx + m[0].length + 14);
    const val = Math.min(100, Number(m[1]));
    if (/(reserve|buffer|minimum|min\.|keep|margin)/.test(around)) slots.reservePct = Math.min(90, val);
    else if (!socSet) { slots.socPct = val; socSet = true; }
  }
  if (!socSet) { const m = /battery\s*(?:is|at|:)?\s*(\d{1,3})\b/.exec(lower); if (m) slots.socPct = Math.min(100, Number(m[1])); }

  // --- mode ---
  const modeHit = /\b(fastest|quickest|fast|quick|shortest time)\b/.test(lower) ? 'fastest' : /\b(eco|green|greener|renewable|emission|carbon|co2|clean)\b/.test(lower) ? 'eco' : /\b(cheapest|cheaper|cheap|lowest cost|economical|least expensive|save money|budget)\b/.test(lower) ? 'cheapest' : null;
  if (modeHit && !/\bcompare\b/.test(lower)) slots.mode = modeHit as Mode;

  // --- stations named in the message ---
  const stationHits = STATIONS.filter((s) => lower.includes(s.name.toLowerCase()) || (lower.includes(getNode(s.node)!.name.toLowerCase()) && lower.includes(s.operator.toLowerCase())));

  // --- intent ---
  let intent: Intent | null = null;
  const hasStation = /\b(stations?|chargers?|charging points?|charge points?)\b/.test(lower);
  if (/^\s*(hi|hello|hey|help)\b|what can you do|how do (you|i)|what do you do/.test(lower)) intent = 'help';
  else if (/\b(explain|why)\b|justify|reason for/.test(lower)) intent = 'explain';
  else if (hasStation && /(economical|cheaper|cheapest|affordable|compare|better|best value|which|worth)/.test(lower) && !/\b(route|journey|trip)s?\b.*\b(cheapest|fastest)\b/.test(lower) ) intent = 'compare_stations';
  else if (/\bcompare\b|\bversus\b|\bvs\b|side by side/.test(lower)) intent = 'compare_modes';
  else if (/\b(can i|could i|will i|am i able|able to|enough (battery|charge)|make it|reach)\b/.test(lower)) intent = 'feasibility';
  else if (hasStation) intent = /\b(along|route|journey|trip|on my way|en route|path|way)\b/.test(lower) ? 'stations_along' : (slots.place || hits.length === 1) && !(setFrom && setTo) ? 'stations_near' : 'stations_along';
  else if (/\b(range|battery capacity|consumption|how far|specs?|specifications|tell me about|ev info)\b/.test(lower) && (veh || /\bev\b|vehicle|car/.test(lower))) intent = 'vehicle_info';
  else if (hits.length || ft || /\b(route|trip|plan|go|travel|drive|cheapest|fastest|eco|journey|way|navigate)\b/.test(lower)) intent = 'plan';

  return { slots, intent, invalid, stationHits, mentionedVehicle: !!veh };
}

const REQUIRED: Record<Intent, ('from' | 'to' | 'vehicle' | 'battery' | 'place')[]> = {
  plan: ['from', 'to', 'vehicle', 'battery'], feasibility: ['from', 'to', 'vehicle', 'battery'], stations_along: ['from', 'to', 'vehicle', 'battery'],
  compare_modes: ['from', 'to', 'vehicle', 'battery'], explain: ['from', 'to', 'vehicle', 'battery'], stations_near: ['place'], compare_stations: [],
  vehicle_info: ['vehicle'], help: [],
};
const NEED_LABEL = { from: 'your starting location', to: 'your destination', vehicle: 'your EV model (e.g. Nexon, Tiago, Atto 3)', battery: 'your current battery %', place: 'a place' } as const;

function missing(intent: Intent, s: Slots): string[] {
  return REQUIRED[intent].filter((k) => (k === 'from' ? !s.from : k === 'to' ? !s.to : k === 'vehicle' ? !s.vehicleId : k === 'battery' ? s.socPct === undefined : !s.place));
}

const tripArgs = (s: Slots) => ({ from: s.from, to: s.to, vehicle_id: s.vehicleId, start_soc_pct: s.socPct, reserve_pct: s.reservePct ?? 10 });
const rows = (plan: PlanResult) => plan.stops.map((s, i) => `  ${i + 1}. ${s.nodeName} – ${s.stationName}: ${Math.round(s.arriveSocPct)}% → ${Math.round(s.leaveSocPct)}% · ${s.kwh.toFixed(1)} kWh @ ₹${s.pricePerKwh}/kWh${s.sessionFee ? ` + ₹${s.sessionFee} fee` : ''} = ${inr(s.cost)} · ${Math.round(s.minutes)} min`).join('\n');
const nm = (id?: string) => (id ? getNode(id)?.name ?? id : '?');

function describePlan(p: PlanResult): string {
  const v = getVehicle(p.vehicleId!)!;
  return `${MODE_LABEL[p.mode]} · ${v.name}\n${nm(p.from)} → ${nm(p.to)} · ${p.totals.distanceKm} km · ${fmtMin(p.totals.totalMin)} (drive ${fmtMin(p.totals.driveMin)}, charge ${fmtMin(p.totals.chargeMin)})\nRoute: ${p.path.map(nm).join(' → ')}\n` +
    (p.stops.length ? `Charging stops (${p.stops.length}):\n${rows(p)}\n` : 'No charging stop needed.\n') +
    `Charging cost ${inr(p.totals.chargingCost)} (${p.totals.costPerKm.toFixed(2)} ₹/km) · arrive with ${Math.round(p.totals.arrivalSocPct)}% · ${p.totals.co2kg.toFixed(1)} kg CO₂`;
}

export function runRuleBased(query: string, ctx: AgentCtx): AgentRun {
  const steps: AgentStep[] = [{ kind: 'perceive', title: 'Received request', detail: query }];
  const parsed = parse(query, ctx.slots);
  let intent = parsed.intent;
  const slots: Slots = { ...parsed.slots };
  const done = (answer: string, extra: Partial<AgentRun> = {}): AgentRun => {
    steps.push({ kind: 'answer', title: 'Reply', detail: answer });
    return { engine: 'rule-based', steps, answer, slots, ...extra };
  };

  // Answering a previous question ("Nexon, 40%")? continue the pending task.
  if ((!intent || intent === 'plan') && ctx.slots.pending && !parsed.invalid.length) {
    const onlySlotInfo = !/\b(route|trip|plan|journey|cheapest|fastest|eco)\b/.test(query.toLowerCase());
    if (!intent || onlySlotInfo) intent = ctx.slots.pending;
  }
  if (!intent) intent = ctx.slots.from && ctx.slots.to ? 'plan' : 'help';
  steps.push({ kind: 'think', title: `Understood intent: ${intent.replace('_', ' ')}`, detail: JSON.stringify({ ...slots, pending: undefined }, null, 1) });

  if (parsed.invalid.length) {
    const sug = parsed.invalid.map((x) => { const s = suggestPlaces(x).map((n) => n.name); return `"${x}"${s.length ? ` (did you mean ${s.join(' / ')}?)` : ''}`; });
    return done(`I couldn't find ${sug.join(' and ')} in my map. I know all 31 Karnataka districts plus major cities across South & West India (e.g. Bengaluru, Mysuru, Mangaluru, Belagavi, Kalaburagi, Chennai, Hyderabad, Kochi, Pune, Mumbai, Panaji). Please re-enter the location.`, { slots: { ...slots, pending: intent }, needs: ['valid location'] });
  }
  if (slots.from && slots.to && slots.from === slots.to && ['plan', 'feasibility', 'compare_modes', 'explain', 'stations_along'].includes(intent)) {
    return done('Your start and destination are the same place. Tell me a different destination.', { slots: { ...slots, to: undefined, pending: intent }, needs: ['to'] });
  }

  // Station comparison can work from names, a place, or a trip.
  if (intent === 'compare_stations') {
    const ids = parsed.stationHits.map((s) => s.id);
    const haveTrip = slots.from && slots.to && slots.vehicleId && slots.socPct !== undefined;
    if (ids.length < 2 && !slots.place && !haveTrip) {
      return done('Which stations or which place should I compare? You can name two stations, give a place ("stations near Mysuru"), or give a trip (from, to, EV and battery %) and I will compare the chargers along it.', { slots: { ...slots, pending: intent }, needs: ['stations or place'] });
    }
  } else {
    const need = missing(intent, slots);
    if (need.length) {
      const q = `To do that I still need ${need.map((k) => (NEED_LABEL as Record<string, string>)[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` + (['plan', 'feasibility', 'compare_modes', 'explain', 'stations_along'].includes(intent) ? ' (I will use a 10% safety reserve unless you tell me otherwise.)' : '');
      return done(q, { slots: { ...slots, pending: intent }, needs: need, quickReplies: need.includes('vehicle') ? VEHICLES.slice(0, 6).map((v) => v.name.replace(/ \(.*\)/, '')) : undefined });
    }
  }
  slots.pending = undefined;

  const call = (tool: string, args: unknown, title: string) => {
    const out = execTool(tool, args, ctx);
    steps.push({ kind: 'tool', title, tool, input: args, output: out.result });
    return out;
  };
  const sample = `\n(${DATA_SOURCE_NOTE})`;
  const errOf = (out: ToolOut) => { const r = out.result as { error?: string } | undefined; return r?.error; };
  const blockedNote = ctx.blocked.length ? `\nNote: ${ctx.blocked.length} station(s) you marked unavailable were excluded.` : '';

  switch (intent) {
    case 'help':
      return done('I\'m your EV trip-planning assistant. I use the Uniform Cost Search planner and station finder to:\n• find the cheapest / fastest / eco route between any Karnataka district or major South-West India city\n• tell you if you can reach a destination with your battery\n• list charging stations along a journey or near a place\n• compare journeys or compare chargers on cost\n• explain why a route was recommended\nTry: "Find the cheapest route from Bengaluru to Mysuru in a Nexon EV with 40% battery".', { slots });

    case 'vehicle_info': {
      const out = call('get_vehicle_info', { vehicle_id: slots.vehicleId }, 'Look up EV specifications');
      const r = out.result as { name: string; batteryKwh: number; consumptionKwhPerKm: number; estimatedRangeKm: number; maxDcChargeKw: number; connector: string; minutes10to80PctAtMaxPower: number };
      return done(`${r.name}\n• Battery ${r.batteryKwh} kWh · consumption ${r.consumptionKwhPerKm} kWh/km\n• Estimated range ~${r.estimatedRangeKm} km on a full charge (planner model)\n• Max DC charging ${r.maxDcChargeKw} kW (${r.connector}) – about ${r.minutes10to80PctAtMaxPower} min for 10→80% on a fast enough charger\nPick it in the Planner to see how routes change.`, { slots });
    }

    case 'stations_near': {
      const out = call('find_stations_near', { place: slots.place, radius_km: 60 }, 'Find stations near the place');
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const st = out.stations ?? [];
      const lines = st.slice(0, 8).map((s) => `• ${s.name} (${s.place}, ${s.km} km) – ₹${s.pricePerKwh}/kWh, ${s.kw} kW${s.sessionFee ? `, ₹${s.sessionFee} fee` : ''}${s.status === 'maintenance' ? ' – OFFLINE' : ''}`);
      return done(`Charging stations near ${nm(slots.place)}:\n${lines.join('\n')}${sample}`, { slots, stations: st });
    }

    case 'stations_along': {
      const out = call('stations_along_route', tripArgs(slots), 'Plan route and list stations along it');
      if (errOf(out)) return done(`Couldn't build that journey: ${errOf(out)}`, { slots, plan: out.plan });
      const st = out.stations ?? [];
      const avail = st.filter((s) => s.status === 'available');
      const cheapest = [...avail].sort((a, b) => a.pricePerKwh - b.pricePerKwh).slice(0, 3);
      const used = st.filter((s) => s.usedInPlan);
      return done(`${out.plan!.path.map(nm).join(' → ')} (${out.plan!.totals.distanceKm} km) has ${st.length} charging stations along the road, ${avail.length} available.\n★ Used by the cheapest plan: ${used.length ? used.map((s) => `${s.name} (${s.place}, ₹${s.pricePerKwh}/kWh)`).join('; ') : 'none – no charging needed'}\nCheapest per kWh on this route: ${cheapest.map((s) => `${s.name} (${s.place}) ₹${s.pricePerKwh}`).join('; ')}${blockedNote}${sample}`, { slots, plan: out.plan, stations: st });
    }

    case 'feasibility': {
      const out = call('check_reachability', tripArgs(slots), 'Check if the destination is reachable');
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const r = out.result as { rangeNowKm: number; reachableWithoutCharging: boolean; directDistanceKm?: number; arrivalSocPctWithoutCharging?: number; feasibleWithCharging: boolean; reason?: string };
      const v = getVehicle(slots.vehicleId!)!;
      const head = `${v.name} at ${slots.socPct}% (${slots.reservePct ?? 10}% reserve) has about ${r.rangeNowKm} km of usable range.`;
      if (r.reachableWithoutCharging) return done(`✅ Yes – you can reach ${nm(slots.to)} from ${nm(slots.from)} without charging. ${head}\nDistance ${r.directDistanceKm} km; you would arrive with about ${r.arrivalSocPctWithoutCharging}%.`, { slots, plan: out.plan });
      if (r.feasibleWithCharging) {
        const p = out.plan!;
        return done(`⚠️ Not on this charge alone, but yes with charging. ${head}\n${describePlan(p)}${blockedNote}${sample}`, { slots, plan: p });
      }
      return done(`❌ No – ${r.reason}\n${head}`, { slots, plan: out.plan });
    }

    case 'compare_modes': {
      const out = call('compare_modes', tripArgs(slots), 'Plan cheapest, fastest and eco journeys');
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const alt = out.alternatives!;
      const lines = MODES.map((m) => alt[m].ok ? `• ${MODE_SHORT[m]}: ${inr(alt[m].totals.chargingCost)} · ${fmtMin(alt[m].totals.totalMin)} · ${alt[m].stops.length} stop(s) · ${alt[m].totals.co2kg.toFixed(1)} kg CO₂` : `• ${MODE_SHORT[m]}: not feasible (${alt[m].reason})`);
      const c = alt.cheapest, f = alt.fastest;
      const trade = c.ok && f.ok ? `\nCheapest saves ${inr(f.totals.chargingCost - c.totals.chargingCost)} but takes ${fmtMin(Math.max(0, c.totals.totalMin - f.totals.totalMin))} longer than the fastest.` : '';
      steps.push({ kind: 'think', title: 'Reflection: trade-offs', detail: trade.trim() });
      return done(`${nm(slots.from)} → ${nm(slots.to)} with ${getVehicle(slots.vehicleId!)!.name} from ${slots.socPct}%:\n${lines.join('\n')}${trade}${blockedNote}`, { slots, alternatives: alt, plan: alt[slots.mode ?? 'cheapest'].ok ? alt[slots.mode ?? 'cheapest'] : c });
    }

    case 'explain': {
      const mode = slots.mode ?? 'cheapest';
      const out = call('explain_route', { ...tripArgs(slots), mode }, 'Explain the recommendation');
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const ex = out.explanation!;
      return done(`${ex.headline}\n${ex.bullets.map((b) => `• ${b}`).join('\n')}`, { slots, plan: out.plan, explanation: ex });
    }

    case 'compare_stations': {
      const ids = parsed.stationHits.map((s) => s.id);
      let args: Record<string, unknown>;
      if (ids.length >= 2) args = { station_ids: ids, vehicle_id: slots.vehicleId, kwh: 20 };
      else if (slots.from && slots.to && slots.vehicleId && slots.socPct !== undefined) {
        const along = call('stations_along_route', tripArgs(slots), 'Find stations along the journey');
        if (errOf(along)) return done(String(errOf(along)), { slots });
        const top = [...(along.stations ?? [])].filter((s) => s.status === 'available').sort((a, b) => a.pricePerKwh - b.pricePerKwh).slice(0, 5).map((s) => s.id);
        args = { station_ids: top, vehicle_id: slots.vehicleId, kwh: 20 };
      } else args = { place: slots.place, vehicle_id: slots.vehicleId, kwh: 20 };
      const out = call('compare_stations', args, 'Compare stations on cost and charging time');
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const r = out.result as { kwh: number; mostEconomical: string; fastest: string; ranking: StationRow[] };
      const lines = r.ranking.map((s, i) => `${i + 1}. ${s.name} (${s.place}) – ${inr(s.totalCost ?? 0)} for ${r.kwh} kWh (₹${(s.effectivePerKwh ?? 0).toFixed(1)}/kWh incl. fee), ~${Math.round(s.minutes ?? 0)} min${s.status === 'maintenance' ? ' – OFFLINE' : ''}`);
      return done(`For ${r.kwh} kWh:\n${lines.join('\n')}\n💰 Most economical: ${r.mostEconomical}. ⚡ Quickest: ${r.fastest}.${sample}`, { slots, stations: out.stations });
    }

    case 'plan':
    default: {
      const mode = slots.mode ?? 'cheapest';
      const out = call('plan_route', { ...tripArgs(slots), mode }, `Plan ${MODE_SHORT[mode].toLowerCase()} journey with Uniform Cost Search`);
      if (errOf(out)) return done(String(errOf(out)), { slots });
      const plan = out.plan!;
      if (!plan.ok) return done(`❌ ${plan.reason}`, { slots, plan });
      const cmp = call('compare_modes', tripArgs(slots), 'Compare with the other journey types');
      const alt = cmp.alternatives!;
      const others = MODES.filter((m) => m !== mode && alt[m].ok).map((m) => `${MODE_SHORT[m]}: ${inr(alt[m].totals.chargingCost)}, ${fmtMin(alt[m].totals.totalMin)}`).join(' | ');
      steps.push({ kind: 'observe', title: 'Observed UCS results', detail: `${plan.stats.expanded.toLocaleString()} states expanded in ${plan.stats.ms.toFixed(0)} ms. ${others}` });
      return done(`${describePlan(plan)}\nAlternatives – ${others}.${blockedNote}\nAsk "why this route?" for the reasoning.`, { slots, plan, alternatives: alt });
    }
  }
}

// ---------------------------------------------------------------------------------------------
// LLM engines (Gemini / Claude) - same tools
// ---------------------------------------------------------------------------------------------
const SYSTEM = `You are an EV trip-planning assistant for India (all 31 Karnataka districts plus major South & West India cities).
Rules:
- ALWAYS use the tools for facts: distances, prices, stops, costs, times, availability. Never invent numbers.
- A trip needs: start, destination, EV model and current battery %. If any is missing, ask the user for it BEFORE calling planning tools (a 10% reserve is the default). Use earlier messages in the conversation to fill gaps.
- If a place is unknown, say so and suggest alternatives from the tool result.
- Station data is SAMPLE data (no live API): say so when you quote prices.
- After planning, explain briefly: route, each charging stop (station, battery before/after, cost), total cost, time, arrival battery, and the cost-vs-time trade-off. For "why" questions call explain_route. Currency is Indian rupees (₹). Be concise.`;

function mergeSlots(prev: Slots, parts: (Partial<Slots> | undefined)[]): Slots {
  const s: Slots = { ...prev, pending: undefined };
  for (const p of parts) if (p) for (const [k, v] of Object.entries(p)) if (v !== undefined) (s as Record<string, unknown>)[k] = v;
  return s;
}

interface LoopState { steps: AgentStep[]; plan?: PlanResult; alternatives?: Record<Mode, PlanResult>; stations?: StationRow[]; explanation?: Explanation; slotParts: (Partial<Slots> | undefined)[] }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function runTool(st: LoopState, name: string, args: any, ctx: AgentCtx) {
  const out = execTool(name, args ?? {}, ctx);
  if (out.plan) st.plan = out.plan;
  if (out.alternatives) st.alternatives = out.alternatives;
  if (out.stations) st.stations = out.stations;
  if (out.explanation) st.explanation = out.explanation;
  st.slotParts.push(out.slots);
  const slim = out.stations && Array.isArray((out.result as { stations?: unknown[] })?.stations) ? { ...(out.result as object), stations: `[${out.stations.length} stations]` } : out.result;
  st.steps.push({ kind: 'tool', title: `Call ${name}`, tool: name, input: args, output: slim });
  return out;
}

class GeminiModelError extends Error {}
// Google retires model names often ("no longer available to new users"), so never rely on one hardcoded name:
// try GEMINI_MODEL, then the rolling "-latest" aliases, then whatever ListModels says this key can use.
async function runGemini(query: string, key: string, ctx: AgentCtx): Promise<AgentRun> {
  const tried: string[] = [];
  const base = [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.0-flash'].filter((m): m is string => !!m);
  let discovered = false, queue = [...new Set(base)];
  while (queue.length) {
    const model = queue.shift()!; tried.push(model);
    try { return await runGeminiModel(query, key, ctx, model); } catch (e) {
      if (!(e instanceof GeminiModelError)) throw e;
      if (!queue.length && !discovered) {
        discovered = true;
        try {
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
          const d = await r.json();
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ok: string[] = (d.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /gemini-[\d.]+-(flash|pro)(-lite)?$|flash-latest$/.test(m.name)).map((m: any) => String(m.name).replace('models/', ''));
          queue = ok.filter((m) => !tried.includes(m)).slice(0, 4);
        } catch { /* ignore */ }
      }
      if (!queue.length) throw new Error(`no usable Gemini model (tried ${tried.join(', ')}): ${e.message}`);
    }
  }
  throw new Error('no Gemini model available');
}
async function runGeminiModel(query: string, key: string, ctx: AgentCtx, model: string): Promise<AgentRun> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const decls = (TOOL_DEFS as readonly any[]).map((t) => ({ name: t.name, description: t.description, ...(Object.keys(t.input_schema.properties).length ? { parameters: t.input_schema } : {}) }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contents: any[] = [...ctx.history.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })), { role: 'user', parts: [{ text: query }] }];
  const st: LoopState = { steps: [{ kind: 'perceive', title: 'Received request', detail: query }], slotParts: [] };
  let answer = '';
  for (let i = 0; i < 8; i++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents, tools: [{ functionDeclarations: decls }], generationConfig: { temperature: 0.2 } }),
    });
    if (!res.ok) { const msg = `Gemini API ${res.status}: ${(await res.text()).slice(0, 200)}`; throw res.status === 404 || res.status === 400 && /model/i.test(msg) ? new GeminiModelError(msg) : new Error(msg); }
    const data = await res.json();
    const content = data.candidates?.[0]?.content;
    if (!content) throw new Error(`Gemini returned no content (${data.candidates?.[0]?.finishReason ?? data.promptFeedback?.blockReason ?? 'unknown'})`);
    contents.push(content);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parts: any[] = content.parts ?? [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calls = parts.filter((p: any) => p.functionCall);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const text = parts.filter((p: any) => typeof p.text === 'string' && !p.thought).map((p: any) => p.text).join('\n').trim();
    if (!calls.length) { answer = text; st.steps.push({ kind: 'answer', title: 'Reply', detail: text }); break; }
    if (text) st.steps.push({ kind: 'think', title: 'Reasoning', detail: text });
    const replies = calls.map((c: { functionCall: { name: string; args?: unknown } }) => {
      const out = runTool(st, c.functionCall.name, c.functionCall.args, ctx);
      return { functionResponse: { name: c.functionCall.name, response: { result: out.result } } };
    });
    contents.push({ role: 'user', parts: replies });
  }
  if (!answer) answer = 'I could not finish that request. Please try rephrasing.';
  return { engine: 'gemini', steps: st.steps, answer, plan: st.plan, alternatives: st.alternatives, stations: st.stations, explanation: st.explanation, slots: mergeSlots(ctx.slots, st.slotParts) };
}

async function runClaude(query: string, key: string, ctx: AgentCtx): Promise<AgentRun> {
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [...ctx.history.slice(-8).map((m) => ({ role: m.role, content: m.text })), { role: 'user', content: query }];
  const st: LoopState = { steps: [{ kind: 'perceive', title: 'Received request', detail: query }], slotParts: [] };
  let answer = '';
  for (let i = 0; i < 8; i++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1500, system: SYSTEM, tools: TOOL_DEFS, messages }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    messages.push({ role: 'assistant', content: data.content });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const toolUses = data.content.filter((b: any) => b.type === 'tool_use');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const text = data.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
    if (!toolUses.length || data.stop_reason !== 'tool_use') { answer = text; st.steps.push({ kind: 'answer', title: 'Reply', detail: text }); break; }
    if (text) st.steps.push({ kind: 'think', title: 'Reasoning', detail: text });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    messages.push({ role: 'user', content: toolUses.map((tu: any) => ({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(runTool(st, tu.name, tu.input, ctx).result) })) });
  }
  if (!answer) answer = 'I could not finish that request. Please try rephrasing.';
  return { engine: 'claude', steps: st.steps, answer, plan: st.plan, alternatives: st.alternatives, stations: st.stations, explanation: st.explanation, slots: mergeSlots(ctx.slots, st.slotParts) };
}

export async function runAgent(query: string, ctx: AgentCtx): Promise<AgentRun> {
  const gemKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  const errors: string[] = [];
  if (gemKey) { try { return await runGemini(query, gemKey, ctx); } catch (e) { errors.push(`Gemini: ${String(e).slice(0, 160)}`); } }
  if (claudeKey) { try { return await runClaude(query, claudeKey, ctx); } catch (e) { errors.push(`Claude: ${String(e).slice(0, 160)}`); } }
  const r = runRuleBased(query, ctx);
  if (errors.length) r.note = `LLM engine unavailable (${errors.join(' | ')}); the built-in rule-based assistant answered using the same planner tools.`;
  return r;
}

export { usableStations };
