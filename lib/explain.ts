// "Why was this route chosen?" - every number is computed by re-running the planner (no canned text).
import { getNode, getVehicle } from './data';
import { MODES, OBJECTIVE_UNIT, WEIGHTS, compareModes, planRoute, type Mode, type PlanInput, type PlanResult } from './ucs';
import { MODE_LABEL, fmtMin, inr } from './format';

export interface Explanation { headline: string; bullets: string[]; ok: boolean }

const names = (p: PlanResult) => p.path.map((id) => getNode(id)!.name).join(' → ');
const stopNames = (p: PlanResult) => (p.stops.length ? p.stops.map((s) => `${s.stationName} (${s.nodeName})`).join(', ') : 'no charging stops');

const COST_DEFINITION: Record<Mode, string> = {
  cheapest: 'cost = Σ (session fee + ₹/kWh × kWh charged) over all stops; driving time is only a tiny tie-breaker',
  fastest: 'cost = total minutes = driving time + charging time (charging slows above 80% battery); money is only a tie-breaker',
  eco: 'cost = kg CO₂ = Σ (kWh charged ÷ 0.92 charger efficiency) × 0.71 kg/kWh grid factor × (1 − station renewable share); money and time are tie-breakers',
};

export function explainPlan(input: PlanInput): Explanation {
  const { mode, ...base } = input;
  const all = compareModes(base);
  const plan = all[mode];
  if (!plan.ok) return { ok: false, headline: 'No feasible plan', bullets: [plan.reason ?? 'The trip cannot be completed with these settings.'] };

  const veh = getVehicle(plan.vehicleId!)!;
  const b: string[] = [];
  const unit = OBJECTIVE_UNIT[mode];

  b.push(`Method: Uniform Cost Search expanded ${plan.stats.expanded.toLocaleString()} (place, battery) states in ${plan.stats.ms.toFixed(0)} ms, always taking the lowest-cost state first. The first time it reached ${getNode(plan.to!)!.name} with the reserve intact, no cheaper plan could exist - so the result is optimal for the ${MODE_LABEL[mode].toLowerCase()} objective (${unit}).`);
  b.push(`Cost function: ${COST_DEFINITION[mode]}.`);
  b.push(`Route: ${names(plan)} - ${plan.totals.distanceKm} km, ${fmtMin(plan.totals.driveMin)} driving for ${plan.totals.energyUsedKwh.toFixed(1)} kWh (${veh.name} uses ${veh.kwhPerKm} kWh/km; hilly ghat roads add 15%).`);

  if (!plan.stops.length) {
    b.push(`No charging is needed: you start with ${plan.startSocPct}% and arrive with ${plan.totals.arrivalSocPct.toFixed(0)}%, never below ${plan.totals.minSocPct.toFixed(0)}% (reserve ${plan.reserveSocPct}%).`);
  }

  // For each stop: what would happen if this charger were unavailable?
  plan.stops.slice(0, 5).forEach((s, i) => {
    const alt = planRoute({ ...input, blockedStations: [...(input.blockedStations ?? []), s.stationId] });
    let line = `Stop ${i + 1} - ${s.stationName}, ${s.nodeName}: ${s.arriveSocPct.toFixed(0)}% → ${s.leaveSocPct.toFixed(0)}% (${s.kwh.toFixed(1)} kWh at ₹${s.pricePerKwh}/kWh${s.sessionFee ? ` + ₹${s.sessionFee} fee` : ''}, ${s.kw} kW, ${s.renewablePct}% renewable) = ${inr(s.cost)}, ${Math.round(s.minutes)} min.`;
    if (alt.ok) {
      const dCost = alt.totals.chargingCost - plan.totals.chargingCost, dMin = alt.totals.totalMin - plan.totals.totalMin;
      const metric = mode === 'cheapest' ? `${dCost >= 0 ? '+' : '−'}${inr(Math.abs(dCost))}` : mode === 'fastest' ? `${dMin >= 0 ? '+' : '−'}${fmtMin(Math.abs(dMin))}` : `${(alt.totals.co2kg - plan.totals.co2kg) >= 0 ? '+' : '−'}${Math.abs(alt.totals.co2kg - plan.totals.co2kg).toFixed(2)} kg CO₂`;
      line += ` If this charger were unavailable the best alternative (${stopNames(alt)}) would be ${metric} worse or equal.`;
    } else line += ' It is essential: without this charger the trip becomes infeasible.';
    b.push(line);
  });

  b.push(`Battery safety: the battery never drops below ${plan.totals.minSocPct.toFixed(0)}% (reserve ${plan.reserveSocPct}%); you arrive with ${plan.totals.arrivalSocPct.toFixed(0)}%.`);

  // trade-offs against the other two modes
  for (const m of MODES) {
    if (m === mode || !all[m].ok) continue;
    const o = all[m];
    const dC = o.totals.chargingCost - plan.totals.chargingCost, dT = o.totals.totalMin - plan.totals.totalMin, dE = o.totals.co2kg - plan.totals.co2kg;
    const samePath = o.path.join() === plan.path.join();
    b.push(`Versus ${MODE_LABEL[m]}: ${dC >= 0 ? 'saves' : 'costs'} ${inr(Math.abs(dC))}, ${dT >= 0 ? 'saves' : 'adds'} ${fmtMin(Math.abs(dT))}, ${dE >= 0 ? 'emits' : 'saves'} ${Math.abs(dE).toFixed(1)} kg ${dE >= 0 ? 'less' : 'more'} CO₂; ${samePath ? 'same road route' : 'different road route (' + o.totals.distanceKm + ' km)'}, stops: ${stopNames(o)}.`);
  }

  const w = WEIGHTS[mode];
  return {
    ok: true,
    headline: `${MODE_LABEL[mode]} recommended: ${inr(plan.totals.chargingCost)} charging, ${fmtMin(plan.totals.totalMin)}, ${plan.stops.length} stop${plan.stops.length === 1 ? '' : 's'}, ${plan.totals.co2kg.toFixed(1)} kg CO₂ (weights money ${w.money}, time ${w.time}, CO₂ ${w.co2}).`,
    bullets: b,
  };
}
