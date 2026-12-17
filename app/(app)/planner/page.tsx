'use client';
import { useCallback, useEffect, useState } from 'react';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { ClockIcon, CoinIcon, LeafIcon, SearchIcon } from '../../../components/Icons';
import { NODES, VEHICLES, getNode } from '../../../lib/data';
import type { Mode, PlanResult } from '../../../lib/ucs';
import { MODE_LABEL, MODE_NOTE, fmtMin, inr } from '../../../lib/format';
import { saveTrip } from '../../../lib/trips';

type Plans = Record<Mode, PlanResult>;
const ORDER: Mode[] = ['fastest', 'cheapest', 'eco'];
const ICON = { fastest: ClockIcon, cheapest: CoinIcon, eco: LeafIcon } as const;
const TINT = { fastest: ['#e1ecff', '#1f63e6'], cheapest: ['#fff1d6', '#d97706'], eco: ['#def7e7', '#16a34a'] } as const;

export default function Planner() {
  const [from, setFrom] = useState('bengaluru');
  const [to, setTo] = useState('mysuru');
  const [vehicle, setVehicle] = useState('nexon');
  const [soc, setSoc] = useState(40);
  const [reserve, setReserve] = useState(10);
  const [plans, setPlans] = useState<Plans | null>(null);
  const [mode, setMode] = useState<Mode>('cheapest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const run = useCallback(async () => {
    setLoading(true); setError(''); setSaved(false);
    try {
      const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from, to, vehicleId: vehicle, startSocPct: soc, reserveSocPct: reserve }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Request failed');
      setPlans(j.plans);
    } catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    setLoading(false);
  }, [from, to, vehicle, soc, reserve]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, []);

  const cur = plans?.[mode];
  const cheapestCost = plans?.cheapest.ok ? plans.cheapest.totals.chargingCost : null;

  const save = () => {
    if (!cur?.ok) return;
    saveTrip({ id: String(Date.now()), from: cur.from!, to: cur.to!, date: new Date().toISOString(), km: cur.totals.distanceKm, cost: cur.totals.chargingCost, co2: cur.totals.co2kg, mode: cur.mode, path: cur.path });
    setSaved(true);
  };

  return (
    <>
      <h1 className="page-title">Trip Planner</h1>
      <p className="page-sub">Plan your EV trip with optimal charging stops — powered by Uniform Cost Search</p>

      <div className="card">
        <div className="row">
          <div className="field"><label>From</label>
            <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>{NODES.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></div>
          <div className="field"><label>To</label>
            <select className="select" value={to} onChange={(e) => setTo(e.target.value)}>{NODES.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></div>
          <div className="field" style={{ minWidth: 220 }}><label>Vehicle</label>
            <select className="select" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>{VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <div className="field"><label>Starting battery: {soc}%</label><input type="range" min={5} max={100} value={soc} onChange={(e) => setSoc(+e.target.value)} /></div>
          <div className="field"><label>Safety reserve: {reserve}%</label><input type="range" min={0} max={30} value={reserve} onChange={(e) => setReserve(+e.target.value)} /></div>
          <button className="btn" onClick={run} disabled={loading} style={{ minWidth: 150, justifyContent: 'center' }}>
            {loading ? <span className="spinner" /> : <SearchIcon style={{ width: 16, height: 16 }} />}Plan Route
          </button>
        </div>
      </div>

      {error && <div className="err mt">{error}</div>}

      {plans && (
        <div className="grid2 mt" style={{ gridTemplateColumns: 'minmax(300px, 1fr) minmax(320px, 1.2fr)' }}>
          <div className="card">
            <div className="head"><h3>Route Options</h3></div>
            <div className="opts">
              {ORDER.map((m) => {
                const p = plans[m]; const Ic = ICON[m];
                return (
                  <button key={m} className={`opt ${mode === m ? 'sel' : ''}`} onClick={() => { setMode(m); setSaved(false); }}>
                    <span className="oi" style={{ background: TINT[m][0] }}><Ic style={{ width: 20, height: 20, color: TINT[m][1] }} /></span>
                    <span className="ot"><b>{MODE_LABEL[m]}{m === 'cheapest' && p.ok && <span className="best">UCS</span>}</b>
                      <span>{p.ok ? `${fmtMin(p.totals.totalMin)} · ${p.totals.distanceKm} km · ${p.stops.length} charging stop${p.stops.length === 1 ? '' : 's'}` : 'Not feasible'}</span></span>
                    <span className="or">{p.ok ? <><b>{inr(p.totals.chargingCost)}</b><span>{p.totals.co2kg.toFixed(1)} kg CO₂</span></> : <span>—</span>}</span>
                  </button>
                );
              })}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>{MODE_NOTE[mode]}. {cheapestCost !== null && plans.fastest.ok && <>Cheapest saves <b>{inr(plans.fastest.totals.chargingCost - cheapestCost)}</b> versus the fastest plan.</>}</p>
          </div>

          <div className="card">
            <div className="head"><h3>{getNode(from)?.name} → {getNode(to)?.name}</h3>
              {cur?.ok && <button className="btn small ghost" onClick={save}>{saved ? '✓ Saved to dashboard' : 'Save trip'}</button>}</div>
            <RouteMap path={cur?.path} stopNodes={cur?.stops.map((s) => s.node)} from={from} to={to} />
            <MapLegend />
          </div>
        </div>
      )}

      {cur && !cur.ok && <div className="err mt">{cur.reason}</div>}

      {cur?.ok && (
        <>
          <div className="card mt">
            <div className="head"><h3>Charging plan · {MODE_LABEL[mode]}</h3><span className="pill blue">Arrive with {cur.totals.arrivalSocPct.toFixed(0)}%</span></div>
            <div className="kv">
              <div><span>Charging cost</span><b>{inr(cur.totals.chargingCost)}</b></div>
              <div><span>Energy added</span><b>{cur.totals.kwhCharged.toFixed(1)} kWh</b></div>
              <div><span>Drive / charge time</span><b>{fmtMin(cur.totals.driveMin)} / {fmtMin(cur.totals.chargeMin)}</b></div>
              <div><span>CO₂ from charging</span><b>{cur.totals.co2kg.toFixed(1)} kg</b></div>
            </div>
            <div className="tablewrap" style={{ marginTop: 14 }}>
              {cur.stops.length ? (
                <table className="t"><thead><tr><th>#</th><th>Station</th><th>Place</th><th>Battery</th><th>Energy</th><th>Rate</th><th>Time</th><th>Cost</th></tr></thead>
                  <tbody>{cur.stops.map((s, i) => (
                    <tr key={i}><td>{i + 1}</td><td><b>{s.stationName}</b></td><td>{s.nodeName}</td><td>{s.arriveSocPct.toFixed(0)}% → {s.leaveSocPct.toFixed(0)}%</td><td>{s.kwh.toFixed(1)} kWh</td><td>₹{s.pricePerKwh}/kWh · {s.kw} kW</td><td>{Math.round(s.minutes)} min</td><td><b>{inr(s.cost)}</b></td></tr>
                  ))}</tbody></table>
              ) : <p className="hint">No charging stop needed — your battery covers the whole trip with the reserve intact.</p>}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Route: {cur.path.map((id) => getNode(id)!.name).join(' → ')}</p>
          </div>

          <div className="card mt">
            <div className="head"><h3>How UCS searched</h3><span className="pill purple">{cur.stats.expanded.toLocaleString()} states expanded</span></div>
            <p className="hint">State = (place, battery level, just-charged). UCS always pops the lowest-cost state from a min-heap, so the first time it reaches the destination (with the reserve intact) the plan is optimal. Generated {cur.stats.generated.toLocaleString()} states out of {cur.stats.states.toLocaleString()} possible in {cur.stats.ms.toFixed(1)} ms.</p>
            <div className="tablewrap" style={{ marginTop: 10 }}>
              <table className="t"><thead><tr><th>Pop #</th><th>Place</th><th>Battery</th><th>Path cost g(n)</th><th></th></tr></thead>
                <tbody>{cur.trace.map((t) => (
                  <tr key={t.step}><td className="mono">{t.step}</td><td>{t.place}</td><td>{t.socPct}%</td><td className="mono">{t.cost.toFixed(2)}</td><td>{t.charged ? <span className="pill green">after charging</span> : ''}</td></tr>
                ))}</tbody></table>
            </div>
            <p className="hint" style={{ marginTop: 8 }}>First 15 expansions shown. Cost = ₹ charging (fee + rate × kWh) + small time tie-break (cheapest mode).</p>
          </div>
        </>
      )}
    </>
  );
}
