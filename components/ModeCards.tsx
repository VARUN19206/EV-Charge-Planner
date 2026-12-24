'use client';
import { CoinIcon, ClockIcon, LeafIcon } from './Icons';
import { MODES, type Mode, type PlanResult } from '../lib/ucs';
import { MODE_LABEL, MODE_NOTE, fmtMin, inr } from '../lib/format';

export const MODE_META: Record<Mode, { Icon: typeof CoinIcon; bg: string; fg: string; color: string }> = {
  cheapest: { Icon: CoinIcon, bg: 'rgba(74,222,128,.16)', fg: '#4ade80', color: '#4ade80' },
  fastest: { Icon: ClockIcon, bg: 'rgba(79,140,255,.2)', fg: '#7db0ff', color: '#5aa2ff' },
  eco: { Icon: LeafIcon, bg: 'rgba(167,139,250,.2)', fg: '#c4b5fd', color: '#c084fc' },
};

const headline = (m: Mode, p: PlanResult) => m === 'cheapest' ? inr(p.totals.chargingCost) : m === 'fastest' ? fmtMin(p.totals.totalMin) : `${p.totals.co2kg.toFixed(1)} kg CO₂`;
const second = (m: Mode, p: PlanResult) => m === 'cheapest' ? `${fmtMin(p.totals.totalMin)} · ${p.stops.length} stop${p.stops.length === 1 ? '' : 's'}` : m === 'fastest' ? `${inr(p.totals.chargingCost)} · ${p.stops.length} stop${p.stops.length === 1 ? '' : 's'}` : `${inr(p.totals.chargingCost)} · ${fmtMin(p.totals.totalMin)}`;

export default function ModeCards({ plans, selected, onSelect }: { plans: Record<Mode, PlanResult>; selected: Mode; onSelect: (m: Mode) => void }) {
  return (
    <div className="opts">
      {MODES.map((m) => {
        const p = plans[m], { Icon, bg, fg } = MODE_META[m];
        return (
          <button key={m} type="button" className={`opt ${selected === m ? 'sel' : ''}`} onClick={() => onSelect(m)} aria-pressed={selected === m}>
            <span className="oi" style={{ background: bg, color: fg }}><Icon style={{ width: 22, height: 22 }} /></span>
            <span className="ot"><b>{MODE_LABEL[m]}</b><span>{p.ok ? MODE_NOTE[m] : p.reason}</span></span>
            {p.ok ? <span className="or"><b>{headline(m, p)}</b><span>{second(m, p)}</span></span> : <span className="pill red">Not possible</span>}
          </button>
        );
      })}
    </div>
  );
}

const ROWS: { label: string; get: (p: PlanResult) => number; fmt: (n: number) => string }[] = [
  { label: 'Charging cost', get: (p) => p.totals.chargingCost, fmt: inr },
  { label: 'Total time', get: (p) => p.totals.totalMin, fmt: fmtMin },
  { label: 'CO₂ (grid electricity)', get: (p) => p.totals.co2kg, fmt: (n) => `${n.toFixed(1)} kg` },
  { label: 'Charging stops', get: (p) => p.stops.length, fmt: (n) => String(n) },
  { label: 'Distance', get: (p) => p.totals.distanceKm, fmt: (n) => `${n} km` },
  { label: 'Energy charged', get: (p) => p.totals.kwhCharged, fmt: (n) => `${n.toFixed(1)} kWh` },
  { label: 'Cost per km', get: (p) => p.totals.costPerKm, fmt: (n) => `₹${n.toFixed(2)}` },
  { label: 'Arrival battery', get: (p) => p.totals.arrivalSocPct, fmt: (n) => `${n.toFixed(0)}%` },
];

/** Side-by-side comparison; the best value per row (lowest, except arrival battery) is highlighted. */
export function CompareTable({ plans }: { plans: Record<Mode, PlanResult> }) {
  const okModes = MODES.filter((m) => plans[m].ok);
  return (
    <div className="tablewrap">
      <table className="t cmp">
        <thead><tr><th />{MODES.map((m) => <th key={m}>{MODE_LABEL[m].replace(' Journey', '')}</th>)}</tr></thead>
        <tbody>
          {ROWS.map((r) => {
            const vals = okModes.map((m) => r.get(plans[m]));
            const best = r.label === 'Arrival battery' ? Math.max(...vals) : Math.min(...vals);
            const allSame = vals.every((v) => Math.abs(v - vals[0]) < 1e-6);
            return (
              <tr key={r.label}>
                <td>{r.label}</td>
                {MODES.map((m) => plans[m].ok
                  ? <td key={m} className={!allSame && Math.abs(r.get(plans[m]) - best) < 1e-6 ? 'win' : ''}>{r.fmt(r.get(plans[m]))}</td>
                  : <td key={m}>–</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
