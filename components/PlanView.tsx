'use client';
import { getNode, getVehicle } from '../lib/data';
import type { PlanResult } from '../lib/ucs';
import { MODE_LABEL, fmtMin, inr } from '../lib/format';

/** Detailed view of one plan: key numbers, step-by-step timeline and charging-stop table. */
export default function PlanView({ plan, onFocus }: { plan: PlanResult; onFocus?: (node: string | null) => void }) {
  if (!plan.ok) return null;
  const t = plan.totals;
  const veh = getVehicle(plan.vehicleId!);
  const stopAt = new Map(plan.stops.map((s, i) => [s.node, { s, i }]));

  return (
    <div>
      <div className="kv">
        <div><span>Distance</span><b>{t.distanceKm} km</b></div>
        <div><span>Journey time</span><b>{fmtMin(t.totalMin)}</b></div>
        <div><span>Charging cost</span><b>{inr(t.chargingCost)}</b></div>
        <div><span>Arrive with</span><b>{t.arrivalSocPct.toFixed(0)}%</b></div>
      </div>
      <div className="kv" style={{ marginTop: 10 }}>
        <div><span>Charging stops</span><b>{plan.stops.length}</b></div>
        <div><span>Energy used / added</span><b>{t.energyUsedKwh.toFixed(1)} / {t.kwhCharged.toFixed(1)} kWh</b></div>
        <div><span>Drive · charge time</span><b style={{ fontSize: 15 }}>{fmtMin(t.driveMin)} · {fmtMin(t.chargeMin)}</b></div>
        <div><span>CO₂ · lowest battery</span><b style={{ fontSize: 15 }}>{t.co2kg.toFixed(1)} kg · {t.minSocPct.toFixed(0)}%</b></div>
      </div>

      <h4 className="sub">Journey timeline · {MODE_LABEL[plan.mode]}{veh ? ` · ${veh.name}` : ''}</h4>
      <ol className="timeline">
        {plan.path.map((id, i) => {
          const n = getNode(id)!, st = stopAt.get(id), leg = plan.legs[i];
          return (
            <li key={id + i}>
              <div className={`tl-node ${i === 0 ? 'start' : i === plan.path.length - 1 ? 'end' : ''}`} onMouseEnter={() => onFocus?.(id)} onMouseLeave={() => onFocus?.(null)}>
                <b>{n.name}</b>
                <span>{i === 0 ? `Start · ${plan.startSocPct}% battery` : i === plan.path.length - 1 ? `Arrive · ${t.arrivalSocPct.toFixed(0)}% battery` : leg || i ? `${Math.round(plan.legs[i - 1].socAfterPct)}% battery on arrival` : ''}</span>
              </div>
              {st && (
                <div className="tl-charge" onMouseEnter={() => onFocus?.(id)} onMouseLeave={() => onFocus?.(null)}>
                  <b>⚡ Stop {st.i + 1}: {st.s.stationName}</b>
                  <span>{st.s.arriveSocPct.toFixed(0)}% → {st.s.leaveSocPct.toFixed(0)}% · {st.s.kwh.toFixed(1)} kWh · ₹{st.s.pricePerKwh}/kWh{st.s.sessionFee ? ` + ₹${st.s.sessionFee} fee` : ''} · {st.s.kw} kW · {Math.round(st.s.minutes)} min · <b>{inr(st.s.cost)}</b></span>
                </div>
              )}
              {leg && <div className="tl-leg">↓ {leg.km} km · {Math.round(leg.minutes)} min · {leg.road}</div>}
            </li>
          );
        })}
      </ol>

      {plan.stops.length > 0 && (
        <div className="tablewrap" style={{ marginTop: 12 }}>
          <table className="t">
            <thead><tr><th>#</th><th>Station</th><th>Place</th><th>Battery</th><th>Energy</th><th>Rate · power</th><th>Time</th><th>Cost</th></tr></thead>
            <tbody>
              {plan.stops.map((s, i) => (
                <tr key={s.stationId} onMouseEnter={() => onFocus?.(s.node)} onMouseLeave={() => onFocus?.(null)}>
                  <td>{i + 1}</td><td><b>{s.stationName}</b></td><td>{s.nodeName}</td>
                  <td>{s.arriveSocPct.toFixed(0)}% → {s.leaveSocPct.toFixed(0)}%</td><td>{s.kwh.toFixed(1)} kWh</td>
                  <td>₹{s.pricePerKwh}/kWh · {s.kw} kW</td><td>{Math.round(s.minutes)} min</td><td><b>{inr(s.cost)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
