'use client';
import { useState } from 'react';
import { VEHICLES, getNode, getVehicle, vehicleRangeKm } from '../../../lib/data';
import { chargeEstimate, MODES, type Mode, type PlanResult } from '../../../lib/ucs';
import { STATIONS } from '../../../lib/data';
import { MODE_SHORT, fmtMin, inr } from '../../../lib/format';
import { postJSON } from '../../../lib/client';
import { useBlocked } from '../../../lib/storage';
import PlaceSelect from '../../../components/PlaceSelect';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { ErrorBox, Spinner } from '../../../components/ui';

type Row = { vehicleId: string; plan: PlanResult };
const ref = STATIONS.find((s) => s.id === 's02') ?? STATIONS.find((s) => s.kw >= 100)!;

export default function Vehicles() {
  const blocked = useBlocked();
  const [selId, setSelId] = useState('nexon');
  const [from, setFrom] = useState('bengaluru'), [to, setTo] = useState('hassan'), [soc, setSoc] = useState(60), [mode, setMode] = useState<Mode>('cheapest');
  const [rows, setRows] = useState<Row[] | null>(null), [loading, setLoading] = useState(false), [err, setErr] = useState('');
  const [view, setView] = useState<string | null>(null);

  const run = async () => {
    setLoading(true); setErr(''); setRows(null);
    const r = await postJSON<{ results: Row[] }>('/api/compare-vehicles', { from, to, startSocPct: soc, reserveSocPct: 10, mode, blockedStations: blocked });
    setLoading(false);
    if (!r.ok) { setErr(r.error); return; }
    setRows(r.data.results); setView(r.data.results.find((x) => x.plan.ok)?.vehicleId ?? null);
  };
  const okRows = rows?.filter((r) => r.plan.ok) ?? [];
  const bestCost = okRows.length ? Math.min(...okRows.map((r) => r.plan.totals.chargingCost)) : 0;
  const bestTime = okRows.length ? Math.min(...okRows.map((r) => r.plan.totals.totalMin)) : 0;
  const shown = rows?.find((r) => r.vehicleId === view)?.plan;
  const sv = getVehicle(selId)!;

  return (
    <>
      <h1 className="page-title">EV Models</h1>
      <p className="page-sub">Battery, consumption and charging data for each supported EV. Specifications are approximate catalogue values used by the planner.</p>
      <div className="vgrid">
        {VEHICLES.map((v) => {
          const range = vehicleRangeKm(v), e = chargeEstimate(v, ref, 10, 80);
          return (
            <button key={v.id} type="button" className={`vcard ${selId === v.id ? 'sel' : ''}`} onClick={() => setSelId(v.id)} aria-pressed={selId === v.id}>
              <h3>{v.name}</h3>
              <dl>
                <dt>Battery</dt><dd>{v.batteryKwh} kWh</dd><dt>Consumption</dt><dd>{(v.kwhPerKm * 1000).toFixed(0)} Wh/km</dd>
                <dt>Est. range</dt><dd>{range} km</dd><dt>Max DC charging</dt><dd>{v.maxChargeKw} kW</dd><dt>Connector</dt><dd>{v.connector}</dd>
                <dt>10→80% (120 kW unit)</dt><dd>{fmtMin(e.minutes)}</dd>
              </dl>
              <div className="rangebar"><i style={{ width: `${Math.min(100, (range / 500) * 100)}%` }} /></div>
            </button>
          );
        })}
      </div>

      <div className="card mt">
        <div className="head"><h3>See how the route changes with the EV</h3></div>
        <p className="hint" style={{ marginBottom: 12 }}>Runs the same UCS search for every EV on one trip. Selected: <b>{sv.name}</b> (highlighted in the table).</p>
        <div className="row">
          <PlaceSelect id="vf" label="From" value={from} onChange={setFrom} exclude={to} /><PlaceSelect id="vt" label="To" value={to} onChange={setTo} exclude={from} />
          <div className="field"><label htmlFor="vs">Starting battery {soc}%</label><input id="vs" type="range" min={0} max={100} value={soc} onChange={(e) => setSoc(+e.target.value)} /></div>
          <div className="field"><label htmlFor="vm">Journey type</label><select id="vm" className="select" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>{MODES.map((m) => <option key={m} value={m}>{MODE_SHORT[m]}</option>)}</select></div>
          <button type="button" className="btn" onClick={run} disabled={loading || from === to}>{loading ? <><Spinner /> Comparing…</> : 'Compare all EVs'}</button>
        </div>
        {err && <div style={{ marginTop: 12 }}><ErrorBox>{err}</ErrorBox></div>}
        {rows && (
          <div className="tablewrap" style={{ marginTop: 14 }}><table className="t"><thead><tr><th>EV</th><th>Result</th><th>Stops</th><th>Cost</th><th>Time</th><th>Arrive</th><th>Route</th></tr></thead><tbody>
            {rows.map(({ vehicleId, plan }) => (
              <tr key={vehicleId} className="clickable" onClick={() => plan.ok && setView(vehicleId)} style={vehicleId === selId ? { background: 'rgba(255,255,255,.07)' } : undefined}>
                <td><b>{getVehicle(vehicleId)?.name}</b></td>
                {plan.ok ? <>
                  <td><span className="pill green">Feasible</span></td><td>{plan.stops.length}{plan.stops.length ? ` (${plan.stops.map((s) => s.nodeName).join(', ')})` : ''}</td>
                  <td style={plan.totals.chargingCost === bestCost ? { color: '#4ade80', fontWeight: 700 } : undefined}>{inr(plan.totals.chargingCost)}</td>
                  <td style={plan.totals.totalMin === bestTime ? { color: '#4ade80', fontWeight: 700 } : undefined}>{fmtMin(plan.totals.totalMin)}</td>
                  <td>{plan.totals.arrivalSocPct.toFixed(0)}%</td><td className="hint">{plan.path.length - 1} legs, {plan.totals.distanceKm} km</td>
                </> : <><td><span className="pill red">Not possible</span></td><td colSpan={5} className="hint">{plan.reason}</td></>}
              </tr>))}
          </tbody></table></div>
        )}
        {shown?.ok && (
          <div style={{ marginTop: 14 }}>
            <div className="sub" style={{ marginTop: 0 }}>Route for {getVehicle(view!)?.name} ({getNode(from)?.name} → {getNode(to)?.name})</div>
            <RouteMap path={shown.path} legs={shown.legs} stops={shown.stops.map((s) => ({ node: s.node }))} from={from} to={to} showStations height={340} />
            <MapLegend />
          </div>
        )}
      </div>
    </>
  );
}
