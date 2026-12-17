// Agentic layer: the agent perceives a natural-language request, decides which tools to call,
// observes the results, reflects (compares alternatives) and answers.
//
// Two engines share the SAME tools (so results are always produced by the UCS planner, never invented):
//  - "gemini": if GEMINI_API_KEY (Google AI Studio) is set, a Gemini model runs a function-calling loop.
//  - "claude": if ANTHROPIC_API_KEY is set, a Claude model runs a tool-use loop.
//  - "rule-based": zero-config fallback with deterministic reasoning (works offline, great for demos / viva).

import { NODES, VEHICLES, STATIONS, PLACE_ALIASES, resolvePlace, getVehicle, getNode, haversineKm } from './data';
import { planRoute, compareModes, MODES, type Mode, type PlanResult } from './ucs';
import { inr, fmtMin, MODE_LABEL } from './format';

export interface AgentStep {
  kind: 'perceive' | 'think' | 'tool' | 'observe' | 'answer';
  title: string; detail?: string; tool?: string; input?: unknown; output?: unknown;
}
export interface AgentRun {
  engine: 'gemini' | 'claude' | 'rule-based'; steps: AgentStep[]; answer: string;
  plan?: PlanResult; alternatives?: Record<Mode, PlanResult>; note?: string;
}

// ---------------- tools ----------------
export const TOOL_DEFS = [
  { name: 'resolve_place', description: 'Resolve a city/town name (aliases like Bangalore, Mysore allowed) to a node in the road network. Known places: ' + NODES.map((n) => n.name).join(', ') + '.', input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'list_vehicles', description: 'List supported EV models with battery size and consumption.', input_schema: { type: 'object', properties: {} } },
  { name: 'find_stations', description: 'Find charging stations within a radius (km) of a place, with price per kWh and power.', input_schema: { type: 'object', properties: { place: { type: 'string' }, radius_km: { type: 'number' } }, required: ['place'] } },
  { name: 'plan_route', description: 'Run Uniform Cost Search to plan a trip with optimal charging stops. mode: cheapest (min charging cost, the default), fastest, or eco.', input_schema: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, vehicle_id: { type: 'string', enum: VEHICLES.map((v) => v.id) }, start_soc_pct: { type: 'number' }, reserve_pct: { type: 'number' }, mode: { type: 'string', enum: ['cheapest', 'fastest', 'eco'] } }, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
  { name: 'compare_modes', description: 'Plan the same trip in all three modes and return a side-by-side comparison.', input_schema: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, vehicle_id: { type: 'string', enum: VEHICLES.map((v) => v.id) }, start_soc_pct: { type: 'number' }, reserve_pct: { type: 'number' } }, required: ['from', 'to', 'vehicle_id', 'start_soc_pct'] } },
] as const;

const summarize = (p: PlanResult) =>
  !p.ok ? { ok: false, mode: p.mode, reason: p.reason } : {
    ok: true, mode: p.mode, route: p.path.map((id) => getNode(id)?.name), distanceKm: p.totals.distanceKm,
    totalTime: fmtMin(p.totals.totalMin), chargingCostInr: Math.round(p.totals.chargingCost), co2kg: Math.round(p.totals.co2kg * 10) / 10,
    arrivalSocPct: p.totals.arrivalSocPct, nodesExpandedByUCS: p.stats.expanded,
    stops: p.stops.map((s) => ({ station: s.stationName, place: s.nodeName, arriveSocPct: s.arriveSocPct, leaveSocPct: s.leaveSocPct, kwh: s.kwh, costInr: Math.round(s.cost), pricePerKwh: s.pricePerKwh, minutes: Math.round(s.minutes) })),
  };

interface ToolOut { result: unknown; plan?: PlanResult; alternatives?: Record<Mode, PlanResult> }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function execTool(name: string, a: any): ToolOut {
  try {
    switch (name) {
      case 'resolve_place': {
        const n = resolvePlace(String(a.query ?? ''));
        return { result: n ? { id: n.id, name: n.name } : { error: `Unknown place "${a.query}"`, known: NODES.map((x) => x.name) } };
      }
      case 'list_vehicles':
        return { result: VEHICLES.map((v) => ({ id: v.id, name: v.name, batteryKwh: v.batteryKwh, kwhPerKm: v.kwhPerKm })) };
      case 'find_stations': {
        const n = resolvePlace(String(a.place ?? ''));
        if (!n) return { result: { error: `Unknown place "${a.place}"` } };
        const r = Number(a.radius_km ?? 30);
        const list = STATIONS.map((s) => { const sn = getNode(s.node)!; return { s, d: haversineKm(n.lat, n.lon, sn.lat, sn.lon) }; })
          .filter((x) => x.d <= r).sort((x, y) => x.d - y.d)
          .map(({ s, d }) => ({ name: s.name, place: getNode(s.node)!.name, km: Math.round(d), pricePerKwh: s.pricePerKwh, kw: s.kw, renewablePct: s.renewablePct }));
        return { result: list };
      }
      case 'plan_route': {
        const plan = planRoute({ from: a.from, to: a.to, vehicleId: a.vehicle_id, startSocPct: Number(a.start_soc_pct), reserveSocPct: a.reserve_pct, mode: (a.mode as Mode) || 'cheapest' });
        return { result: summarize(plan), plan };
      }
      case 'compare_modes': {
        const alt = compareModes({ from: a.from, to: a.to, vehicleId: a.vehicle_id, startSocPct: Number(a.start_soc_pct), reserveSocPct: a.reserve_pct });
        return { result: MODES.map((m) => summarize(alt[m])), alternatives: alt, plan: alt.cheapest };
      }
      default:
        return { result: { error: `Unknown tool ${name}` } };
    }
  } catch (e) {
    return { result: { error: String(e) } };
  }
}

// ---------------- rule-based engine ----------------
const VEHICLE_KEYWORDS: [RegExp, string][] = [
  [/nexon/i, 'nexon'], [/tiago/i, 'tiago'], [/xuv|mahindra/i, 'xuv400'], [/\bzs\b|\bmg\b/i, 'zs'], [/atto|byd/i, 'atto3'],
];

function findPlaces(text: string) {
  const names: [string, string][] = [
    ...NODES.map((n) => [n.name.toLowerCase(), n.id] as [string, string]),
    ...Object.entries(PLACE_ALIASES).map(([k, v]) => [k, v] as [string, string]),
  ].sort((a, b) => b[0].length - a[0].length);
  const lower = text.toLowerCase();
  const hits: { id: string; index: number; len: number }[] = [];
  for (const [name, id] of names) {
    const re = new RegExp(`\\b${name}\\b`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower))) {
      if (!hits.some((h) => m!.index < h.index + h.len && m!.index + name.length > h.index)) hits.push({ id, index: m.index, len: name.length });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

export function runRuleBased(query: string): AgentRun {
  const steps: AgentStep[] = [{ kind: 'perceive', title: 'Received request', detail: query }];
  const hits = findPlaces(query);
  const lower = query.toLowerCase();
  let from: string | undefined, to: string | undefined;
  for (const h of hits) {
    const before = lower.slice(Math.max(0, h.index - 8), h.index);
    if (/\bto\s+$/.test(before) && !to) to = h.id;
    else if (/\bfrom\s+$/.test(before) && !from) from = h.id;
  }
  const rest = hits.filter((h) => h.id !== from && h.id !== to);
  if (!from && rest.length) from = rest.shift()!.id;
  if (!to && rest.length) to = rest.shift()!.id;

  const veh = VEHICLE_KEYWORDS.find(([re]) => re.test(query))?.[1] ?? 'nexon';
  const socM = query.match(/(\d{1,3})\s*(%|percent)/i);
  const soc = socM ? Math.min(100, Number(socM[1])) : 50;
  const mode: Mode = /fast|quick|hurry|urgent|shortest time/i.test(query) ? 'fastest' : /eco|green|renew|clean|carbon|co2/i.test(query) ? 'eco' : 'cheapest';

  steps.push({ kind: 'think', title: 'Understood the goal', detail: `Trip ${from ?? '?'} → ${to ?? '?'}, vehicle ${veh}, battery ${soc}%, priority: ${mode}.` });

  if (!from || !to) {
    const answer = `I need a start and a destination I know. I can plan between: ${NODES.map((n) => n.name).join(', ')}. Try: "Plan the cheapest trip from Bengaluru to Mysuru in a Nexon EV with 40% battery".`;
    steps.push({ kind: 'answer', title: 'Need more information', detail: answer });
    return { engine: 'rule-based', steps, answer };
  }

  for (const [label, id] of [['start', from], ['destination', to]] as const) {
    const t = execTool('resolve_place', { query: id });
    steps.push({ kind: 'tool', title: `Resolve ${label}`, tool: 'resolve_place', input: { query: id }, output: t.result });
  }
  const args = { from, to, vehicle_id: veh, start_soc_pct: soc, reserve_pct: 10 };
  const cmp = execTool('compare_modes', args);
  steps.push({ kind: 'tool', title: 'Plan all three modes with Uniform Cost Search', tool: 'compare_modes', input: args, output: cmp.result });
  const alt = cmp.alternatives!;
  const chosen = alt[mode];
  steps.push({
    kind: 'observe', title: 'Observed UCS results',
    detail: MODES.map((m) => alt[m].ok ? `${MODE_LABEL[m]}: ${inr(alt[m].totals.chargingCost)}, ${fmtMin(alt[m].totals.totalMin)}, ${alt[m].stops.length} stop(s), ${alt[m].stats.expanded} states expanded` : `${MODE_LABEL[m]}: infeasible`).join('\n'),
  });

  if (!chosen.ok) {
    const answer = `I could not find a feasible plan: ${chosen.reason}`;
    steps.push({ kind: 'answer', title: 'No feasible plan', detail: answer });
    return { engine: 'rule-based', steps, answer, alternatives: alt };
  }

  const cheap = alt.cheapest, fast = alt.fastest;
  const reflect = cheap.ok && fast.ok
    ? `Cheapest plan saves ${inr(fast.totals.chargingCost - cheap.totals.chargingCost)} vs the fastest, but takes ${fmtMin(Math.max(0, cheap.totals.totalMin - fast.totals.totalMin))} longer.` : '';
  if (reflect) steps.push({ kind: 'think', title: 'Reflection: cost vs time trade-off', detail: reflect });

  const f = getNode(from)!.name, t = getNode(to)!.name, v = getVehicle(veh)!;
  const stopsText = chosen.stops.length
    ? chosen.stops.map((s, i) => `${i + 1}. ${s.nodeName} – ${s.stationName}: ${s.arriveSocPct.toFixed(0)}% → ${s.leaveSocPct.toFixed(0)}% (${s.kwh.toFixed(1)} kWh @ ₹${s.pricePerKwh}/kWh = ${inr(s.cost)}, ${Math.round(s.minutes)} min)`).join('\n')
    : 'No charging stop is needed.';
  const answer =
    `${MODE_LABEL[mode]} for ${v.name}, ${f} → ${t} starting at ${soc}% battery:\n` +
    `Route: ${chosen.path.map((id) => getNode(id)!.name).join(' → ')} (${chosen.totals.distanceKm} km)\n` +
    `Charging stops:\n${stopsText}\n` +
    `Total charging cost ${inr(chosen.totals.chargingCost)} · trip time ${fmtMin(chosen.totals.totalMin)} · arrive with ${chosen.totals.arrivalSocPct.toFixed(0)}% · ${chosen.totals.co2kg.toFixed(1)} kg CO₂.` +
    (reflect ? `\n${reflect}` : '');
  steps.push({ kind: 'answer', title: 'Recommendation', detail: answer });
  return { engine: 'rule-based', steps, answer, plan: chosen, alternatives: alt };
}

// ---------------- Claude tool-use engine ----------------
const SYSTEM = `You are an EV trip-planning agent for the Bengaluru–Mysuru region of Karnataka, India.
You MUST use the tools; never invent prices, stops or distances. The planner uses Uniform Cost Search (UCS) to find the cheapest sequence of roads and charging stops.
Workflow: resolve the places, pick the vehicle (ask if unclear, default nexon), call plan_route (or compare_modes when the user is undecided), then explain the result briefly: route, each stop (station, SoC before/after, cost), total cost, time and arrival battery. Mention the cost-vs-time trade-off when relevant. Currency is Indian rupees (₹).`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function runClaude(query: string, key: string): Promise<AgentRun> {
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [{ role: 'user', content: query }];
  const steps: AgentStep[] = [{ kind: 'perceive', title: 'Received request', detail: query }];
  let plan: PlanResult | undefined, alternatives: Record<Mode, PlanResult> | undefined, answer = '';

  for (let i = 0; i < 8; i++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1500, system: SYSTEM, tools: TOOL_DEFS, messages }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    messages.push({ role: 'assistant', content: data.content });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const toolUses = data.content.filter((b: any) => b.type === 'tool_use');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const text = data.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
    if (!toolUses.length || data.stop_reason !== 'tool_use') { answer = text; steps.push({ kind: 'answer', title: 'Recommendation', detail: text }); break; }
    if (text) steps.push({ kind: 'think', title: 'Reasoning', detail: text });
    const results = [];
    for (const tu of toolUses) {
      const out = execTool(tu.name, tu.input);
      if (out.plan) plan = out.plan;
      if (out.alternatives) alternatives = out.alternatives;
      steps.push({ kind: 'tool', title: `Call ${tu.name}`, tool: tu.name, input: tu.input, output: out.result });
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(out.result) });
    }
    messages.push({ role: 'user', content: results });
  }
  if (!answer) answer = 'The agent stopped before producing a final answer.';
  return { engine: 'claude', steps, answer, plan, alternatives };
}


// ---------------- Gemini (Google AI Studio) function-calling engine ----------------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function runGemini(query: string, key: string): Promise<AgentRun> {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const decls = (TOOL_DEFS as readonly any[]).map((t) => ({
    name: t.name, description: t.description,
    ...(Object.keys(t.input_schema.properties).length ? { parameters: t.input_schema } : {}),
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contents: any[] = [{ role: 'user', parts: [{ text: query }] }];
  const steps: AgentStep[] = [{ kind: 'perceive', title: 'Received request', detail: query }];
  let plan: PlanResult | undefined, alternatives: Record<Mode, PlanResult> | undefined, answer = '';

  for (let i = 0; i < 8; i++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] }, contents,
        tools: [{ functionDeclarations: decls }], generationConfig: { temperature: 0.2 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    const content = data.candidates?.[0]?.content;
    if (!content) throw new Error(`Gemini returned no content (${data.candidates?.[0]?.finishReason ?? data.promptFeedback?.blockReason ?? 'unknown'})`);
    contents.push(content); // keep exactly as returned (preserves thought signatures)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parts: any[] = content.parts ?? [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calls = parts.filter((p: any) => p.functionCall);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const text = parts.filter((p: any) => typeof p.text === 'string' && !p.thought).map((p: any) => p.text).join('\n').trim();
    if (!calls.length) { answer = text; steps.push({ kind: 'answer', title: 'Recommendation', detail: text }); break; }
    if (text) steps.push({ kind: 'think', title: 'Reasoning', detail: text });
    const replies = [];
    for (const c of calls) {
      const { name, args } = c.functionCall;
      const out = execTool(name, args ?? {});
      if (out.plan) plan = out.plan;
      if (out.alternatives) alternatives = out.alternatives;
      steps.push({ kind: 'tool', title: `Call ${name}`, tool: name, input: args, output: out.result });
      replies.push({ functionResponse: { name, response: { result: out.result } } });
    }
    contents.push({ role: 'user', parts: replies });
  }
  if (!answer) answer = 'The agent stopped before producing a final answer.';
  return { engine: 'gemini', steps, answer, plan, alternatives };
}

export async function runAgent(query: string): Promise<AgentRun> {
  const gemKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  const errors: string[] = [];
  if (gemKey) {
    try { return await runGemini(query, gemKey); } catch (e) { errors.push(`Gemini: ${String(e).slice(0, 160)}`); }
  }
  if (claudeKey) {
    try { return await runClaude(query, claudeKey); } catch (e) { errors.push(`Claude: ${String(e).slice(0, 160)}`); }
  }
  const r = runRuleBased(query);
  if (errors.length) r.note = `LLM engine failed (${errors.join(' | ')}); used the built-in rule-based agent instead.`;
  return r;
}
