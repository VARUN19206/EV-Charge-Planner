'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VEHICLES, getNode, getVehicle, vehicleRangeKm } from '../../../lib/data';
import { MODES, type Mode, type PlanResult } from '../../../lib/ucs';
import { MODE_LABEL, MODE_NOTE, fmtMin, inr } from '../../../lib/format';
import { postJSON } from '../../../lib/client';
import { useBlocked } from '../../../lib/storage';
import PlaceSelect from '../../../components/PlaceSelect';
import RouteMap from '../../../components/RouteMap';
import ModeCards, { CompareTable, MODE_META } from '../../../components/ModeCards';
import { ErrorBox, Spinner, EmptyState } from '../../../components/ui';
import { ScaleIcon } from '../../../components/Icons';

type Plans = Record<Mode, PlanResult>;
const METRICS: { label: string; get: (p: PlanResult) => number; fmt: (n: number) => string }[] = [
  { label: 'Charging cost', get: (p) => p.totals.chargingCost, fmt: inr },
  { label: 'Total time', get: (p) => p.totals.totalMin, fmt: fmtMin },
  { label: 'CO₂ emitted', get: (p) => p.totals.co2kg, fmt: (n) => `${n.toFixed(1)} kg` },
];

export default function Compare() {
  const blocked = useBlocked();
  const [from, setFrom] = useState('bengaluru'), [to, setTo] = useState('hassan'), [veh, setVeh] = useState('nexon'), [soc, setSoc] = useState(50), [reserve, setReserve] = useState(10);
  const [plans, setPlans] = useState<Plans | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState(''), [sel, setSel] = useState<Mode>('cheapest');
  const first = useRef(true);

  const run = useCallback(async () => {
    if (from === to) { setError('Start and destination are the same place – choose two different locations.'); return; }
    setLoading(true); setError('');
    const r = await postJSON<{ plans: Plans }>('/api/plan', { from, to, vehicleId: veh, startSocPct: soc, reserveSocPct: reserve, blockedStations: blocked });
    setLoading(false);
    if (!r.ok) { setError(r.error); setPlans(null); return; }
    setPlans(r.data.plans);
  }, [from, to, veh, soc, reserve, blocked]);
  useEffect(() => { if (first.current) { first.current = false; run(); } }, [run]);

  const ok = plans ? MODES.filter((m) => plans[m].ok) : [];
  return (
    <>
      <h1 className="page-title">Route Comparison</h1>
      <p className="page-sub">Cheapest vs Fastest vs Eco-friendly for the same trip, computed by Uniform Cost Search with a different cost function for each.</p>
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <div className="row">
          <PlaceSelect id="cf" label="From" value={from} onChange={setFrom} exclude={to} /><PlaceSelect id="ct" label="To" value={to} onChange={setTo} exclude={from} />
          <div className="field"><label htmlFor="cv">Electric vehicle</label><select id="cv" className="select" value={veh} onChange={(e) => setVeh(e.target.value)}>{VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.name} · ~{vehicleRangeKm(v)} km</option>)}</select></div>
        </div>
        <div className="row">
          <div className="field"><label htmlFor="cs">Battery {soc}%</label><input id="cs" type="range" min={0} max={100} value={soc} onChange={(e) => setSoc(+e.target.value)} /></div>
          <div className="field"><label htmlFor="cr">Reserve {reserve}%</label><input id="cr" type="range" min={0} max={50} value={reserve} onChange={(e) => setReserve(+e.target.value)} /></div>
          <button className="btn" type="submit" disabled={loading}>{loading ? <><Spinner /> Comparing…</> : 'Compare routes'}</button>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
      </form>

      {!plans && !loading && !error && <div className="card mt"><EmptyState icon={<ScaleIcon />} title="Nothing to compare yet">Choose a trip and press Compare routes.</EmptyState></div>}
      {loading && !plans && <div className="card mt"><div className="empty"><Spinner dark /><p>Running three searches…</p></div></div>}
      {plans && ok.length === 0 && <div className="card mt"><ErrorBox title="No feasible journey">{plans.cheapest.reason}</ErrorBox></div>}

      {plans && ok.length > 0 && (
        <>
          <div className="grid2 mt">
            <div className="card"><div className="head"><h3>{getNode(from)?.name} → {getNode(to)?.name} · {getVehicle(veh)?.name}</h3></div><ModeCards plans={plans} selected={sel} onSelect={setSel} /></div>
            <div className="card"><div className="head"><h3>Side by side</h3></div><CompareTable plans={plans} /></div>
          </div>
          <div className="grid2 mt">
            <div className="card">
              <div className="head"><h3>Where each plan wins</h3></div>
              <div className="bigbar">
                {METRICS.map((m) => {
                  const vals = ok.map((k) => m.get(plans[k])), mx = Math.max(...vals, 1e-9), mn = Math.min(...vals);
                  return (
                    <div key={m.label}><div className="sub" style={{ margin: '0 0 8px' }}>{m.label}</div>
                      {ok.map((k) => { const v = m.get(plans[k]); return (
                        <div className="hbar" key={k} style={{ marginBottom: 6 }}><span>{MODE_LABEL[k].replace(' Journey', '')}</span>
                          <div className="track"><i style={{ width: `${Math.max(4, (v / mx) * 100)}%`, background: MODE_META[k].color, color: MODE_META[k].color }} /></div>
                          <b style={v === mn && vals.some((x) => x !== vals[0]) ? { color: '#4ade80' } : undefined}>{m.fmt(v)}</b></div>); })}
                    </div>);
                })}
              </div>
              <p className="hint" style={{ marginTop: 12 }}>{MODE_NOTE[sel]}</p>
            </div>
            <div className="card">
              <div className="head"><h3>Routes on the map</h3></div>
              <RouteMap paths={[sel, ...MODES.filter((m) => m !== sel)].filter((m) => plans[m].ok).map((m, i) => ({ path: plans[m].path, color: MODE_META[m].color, dashed: i > 0 }))}
                stops={plans[sel].ok ? plans[sel].stops.map((s) => ({ node: s.node })) : []} from={from} to={to} showStations height={380} />
              <div className="legend">{MODES.filter((m) => plans[m].ok).map((m) => <span key={m}><i style={{ background: MODE_META[m].color }} />{MODE_LABEL[m]}</span>)}</div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
