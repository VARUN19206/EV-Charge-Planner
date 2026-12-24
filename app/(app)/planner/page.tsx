'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { VEHICLES, getNode, getVehicle, resolvePlace, vehicleRangeKm } from '../../../lib/data';
import { MODES, type Mode, type PlanResult } from '../../../lib/ucs';
import { MODE_LABEL, MODE_SHORT, fmtMin, inr } from '../../../lib/format';
import { postJSON } from '../../../lib/client';
import { bumpStat, clearBlocked, saveTrip, useBlocked } from '../../../lib/storage';
import PlaceSelect from '../../../components/PlaceSelect';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import ModeCards, { CompareTable, MODE_META } from '../../../components/ModeCards';
import PlanView from '../../../components/PlanView';
import { EmptyState, ErrorBox, Notice, Spinner } from '../../../components/ui';
import { ArrowIcon, CheckIcon, PinIcon, SaveIcon, SwapIcon } from '../../../components/Icons';

type Plans = Record<Mode, PlanResult>;
interface Expl { headline: string; bullets: string[]; ok: boolean }

function Planner() {
  const qp = useSearchParams();
  const blocked = useBlocked();
  const [from, setFrom] = useState('bengaluru');
  const [to, setTo] = useState('mysuru');
  const [vehicleId, setVehicleId] = useState('nexon');
  const [soc, setSoc] = useState(40);
  const [reserve, setReserve] = useState(10);
  const [maxCharge, setMaxCharge] = useState(100);
  const [mode, setMode] = useState<Mode>('cheapest');
  const [plans, setPlans] = useState<Plans | null>(null);
  const [ran, setRan] = useState<{ from: string; to: string; vehicleId: string; soc: number; reserve: number; maxCharge: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expl, setExpl] = useState<Expl | null>(null);
  const [explLoading, setExplLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const reqId = useRef(0);

  const veh = getVehicle(vehicleId)!;
  const fullRange = vehicleRangeKm(veh);
  const usableNow = Math.max(0, Math.round((fullRange * (soc - reserve)) / 100));

  const run = useCallback(async (inp: { from: string; to: string; vehicleId: string; soc: number; reserve: number; maxCharge: number }, keepMode?: Mode) => {
    const id = ++reqId.current;
    setLoading(true); setError(''); setSaved(false); setExpl(null);
    const r = await postJSON<{ plans: Plans }>('/api/plan', { from: inp.from, to: inp.to, vehicleId: inp.vehicleId, startSocPct: inp.soc, reserveSocPct: inp.reserve, maxChargePct: inp.maxCharge, blockedStations: blocked });
    if (id !== reqId.current) return;
    setLoading(false);
    if (!r.ok) { setError(r.error); setPlans(null); return; }
    setPlans(r.data.plans); setRan(inp); bumpStat('plansRun');
    if (keepMode) setMode(keepMode);
  }, [blocked]);

  // Pre-fill from links such as /planner?from=mysuru&to=hassan (dashboard quick plan, saved trips "re-plan")
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    const f = resolvePlace(qp.get('from') ?? ''), t = resolvePlace(qp.get('to') ?? '');
    const v = getVehicle(qp.get('vehicle') ?? ''), m = qp.get('mode') as Mode | null;
    const s = Number(qp.get('soc')), rs = Number(qp.get('reserve'));
    const next = { from: f?.id ?? from, to: t?.id ?? to, vehicleId: v?.id ?? vehicleId, soc: Number.isFinite(s) && qp.get('soc') ? Math.min(100, Math.max(0, s)) : soc, reserve: Number.isFinite(rs) && qp.get('reserve') ? Math.min(90, Math.max(0, rs)) : reserve, maxCharge };
    setFrom(next.from); setTo(next.to); setVehicleId(next.vehicleId); setSoc(next.soc); setReserve(next.reserve);
    if (m && (MODES as string[]).includes(m)) setMode(m);
    if (f && t) run(next, m && (MODES as string[]).includes(m) ? m : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = plans?.[mode];
  // "Why this route?" - fetched automatically for the selected journey type
  useEffect(() => {
    if (!plan?.ok || !ran) return;
    let off = false;
    setExplLoading(true);
    postJSON<{ explanation: Expl }>('/api/explain', { from: ran.from, to: ran.to, vehicleId: ran.vehicleId, startSocPct: ran.soc, reserveSocPct: ran.reserve, maxChargePct: ran.maxCharge, mode, blockedStations: blocked }).then((r) => {
      if (off) return; setExplLoading(false); setExpl(r.ok ? r.data.explanation : null);
    });
    return () => { off = true; };
  }, [plan, ran, mode, blocked]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (from === to) { setError('Start and destination are the same place – choose two different locations.'); return; }
    if (reserve >= soc && soc > 0 && reserve > 0) { /* allowed: planner will explain */ }
    run({ from, to, vehicleId, soc, reserve, maxCharge });
  };

  const mapPaths = useMemo(() => {
    if (!plans) return [];
    const order = [mode, ...MODES.filter((m) => m !== mode)];
    const seen = new Set<string>();
    return order.filter((m) => plans[m].ok).flatMap((m, i) => {
      const key = plans[m].path.join('>') + (i === 0 ? '' : '');
      if (i > 0 && seen.has(key)) return [];
      seen.add(key);
      return [{ path: plans[m].path, color: MODE_META[m].color, dashed: i > 0, label: MODE_SHORT[m] }];
    });
  }, [plans, mode]);

  const okAny = plans && MODES.some((m) => plans[m].ok);
  const doSave = () => {
    if (!plan?.ok || !ran) return;
    saveTrip({ name: `${getNode(ran.from)!.name} → ${getNode(ran.to)!.name} · ${MODE_SHORT[mode]}`, from: ran.from, to: ran.to, vehicleId: ran.vehicleId, startSocPct: ran.soc, reserveSocPct: ran.reserve, mode, plan: { ...plan, trace: [] } });
    setSaved(true);
  };
  const stale = ran && (ran.from !== from || ran.to !== to || ran.vehicleId !== vehicleId || ran.soc !== soc || ran.reserve !== reserve || ran.maxCharge !== maxCharge);

  return (
    <>
      <h1 className="page-title">Trip Planner</h1>
      <p className="page-sub">Pick a route and your EV – Uniform Cost Search finds the best charging stops for each journey type.</p>

      <div className="split">
        <form className="card stack" onSubmit={submit}>
          <div className="form-grid">
            <PlaceSelect id="from" label="Start" value={from} onChange={setFrom} />
            <button type="button" className="swapbtn" aria-label="Swap start and destination" onClick={() => { setFrom(to); setTo(from); }}><SwapIcon /></button>
            <PlaceSelect id="to" label="Destination" value={to} onChange={setTo} />
          </div>
          <div className="field">
            <label htmlFor="veh">Electric vehicle</label>
            <select id="veh" className="select" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              {VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.batteryKwh} kWh · ~{vehicleRangeKm(v)} km</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="soc">Current battery</label>
            <div className="sliderrow"><input id="soc" type="range" min={0} max={100} value={soc} onChange={(e) => setSoc(+e.target.value)} /><output>{soc}%</output></div>
          </div>
          <div className="field">
            <label htmlFor="res">Minimum reserve (never go below)</label>
            <div className="sliderrow"><input id="res" type="range" min={0} max={50} value={reserve} onChange={(e) => setReserve(+e.target.value)} /><output>{reserve}%</output></div>
          </div>
          <div className="field">
            <label htmlFor="mc">Charge up to (limit per stop)</label>
            <div className="sliderrow"><input id="mc" type="range" min={30} max={100} step={5} value={maxCharge} onChange={(e) => setMaxCharge(+e.target.value)} /><output>{maxCharge}%</output></div>
          </div>
          <div className="hint">
            <b>{veh.name}</b>: ~{fullRange} km on a full charge. With {soc}% and a {reserve}% reserve you can drive about <b>{usableNow} km</b> before the first charge.
          </div>
          {blocked.length > 0 && (
            <Notice>{blocked.length} station{blocked.length > 1 ? 's are' : ' is'} marked unavailable and will be avoided. <button type="button" className="chip" onClick={clearBlocked}>Clear</button></Notice>
          )}
          <button className="btn" type="submit" disabled={loading}>{loading ? <><Spinner /> Searching…</> : <>Find best routes <ArrowIcon /></>}</button>
          {error && <ErrorBox>{error}</ErrorBox>}
        </form>

        <div className="stack" style={{ minWidth: 0 }}>
          <div className="card">
            <div className="head"><h3>Journey map</h3>{plans && okAny && <MapLegend />}</div>
            <RouteMap paths={mapPaths} legs={plan?.ok ? plan.legs : undefined} stops={plan?.ok ? plan.stops.map((s) => ({ node: s.node })) : []}
              from={ran?.from ?? from} to={ran?.to ?? to} focusNode={focus} showStations fitNodes={plans ? undefined : [from, to]}
              path={plans ? undefined : [from, to]} height={400}
              nodeNote={(id) => plan?.ok ? plan.stops.filter((s) => s.node === id).map((s) => `⚡ ${s.stationName}: ${inr(s.cost)}`).join(' · ') || undefined : undefined} />
            {!plans && !loading && <p className="hint" style={{ marginTop: 10 }}>The straight line only previews your start and destination. Press <b>Find best routes</b> to compute the real road route.</p>}
          </div>
        </div>
      </div>

      {loading && !plans && <div className="card mt"><div className="empty"><Spinner dark /><p>Running Uniform Cost Search over the road network…</p></div></div>}

      {!plans && !loading && !error && (
        <div className="card mt"><EmptyState icon={<PinIcon />} title="No route yet">Choose where you are going and press <b>Find best routes</b>. You will see Cheapest, Fastest and Eco-Friendly options side by side.</EmptyState></div>
      )}

      {plans && !okAny && (
        <div className="card mt">
          <ErrorBox title="No feasible journey with these settings">{plans.cheapest.reason}</ErrorBox>
          <p className="hint" style={{ marginTop: 10 }}>Try a higher starting battery, a lower reserve, a vehicle with more range, or clear the stations you marked unavailable.</p>
        </div>
      )}

      {plans && okAny && ran && (
        <>
          {stale && <div style={{ marginTop: 18 }}><Notice tone="blue">Inputs changed since this result – press <b>Find best routes</b> to refresh.</Notice></div>}
          <div className="grid2 mt">
            <div className="card" style={{ opacity: loading ? 0.6 : 1 }}>
              <div className="head"><h3>Journey options</h3><span className="hint">{getNode(ran.from)!.name} → {getNode(ran.to)!.name}</span></div>
              <ModeCards plans={plans} selected={mode} onSelect={setMode} />
            </div>
            <div className="card">
              <div className="head"><h3>Side-by-side comparison</h3><span className="pill amber" title="Illustrative prices">Sample prices</span></div>
              <CompareTable plans={plans} />
            </div>
          </div>

          {plan && !plan.ok && <div className="card mt"><ErrorBox title={`${MODE_LABEL[mode]} is not possible`}>{plan.reason}</ErrorBox></div>}

          {plan?.ok && (
            <div className="grid2 mt">
              <div className="card">
                <div className="head">
                  <h3>{MODE_LABEL[mode]} – details</h3>
                  <button type="button" className="btn small" onClick={doSave} disabled={saved}>{saved ? <><CheckIcon /> Saved</> : <><SaveIcon /> Save trip</>}</button>
                </div>
                {saved && <p className="hint" style={{ marginBottom: 10 }}>Saved. Find it under <Link href="/trips" style={{ color: 'var(--blue)', fontWeight: 600 }}>Saved Trips</Link>.</p>}
                <PlanView plan={plan} onFocus={setFocus} />
              </div>
              <div className="stack">
                <div className="card">
                  <div className="head"><h3>Why this route?</h3>{explLoading && <Spinner dark />}</div>
                  {expl ? (
                    <><p style={{ fontWeight: 600, lineHeight: 1.5 }}>{expl.headline}</p><ul className="expl">{expl.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul></>
                  ) : !explLoading ? <p className="hint">Explanation unavailable.</p> : <p className="hint">Computing alternatives…</p>}
                </div>
                <div className="card">
                  <div className="head"><h3>Search statistics</h3></div>
                  <div className="kv" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                    <div><span>States expanded</span><b>{plan.stats.expanded.toLocaleString('en-IN')}</b></div>
                    <div><span>States generated</span><b>{plan.stats.generated.toLocaleString('en-IN')}</b></div>
                    <div><span>Optimal cost</span><b>{mode === 'cheapest' ? inr(plan.totals.chargingCost) : mode === 'fastest' ? fmtMin(plan.totals.totalMin) : `${plan.totals.co2kg.toFixed(1)} kg`}</b></div>
                    <div><span>Search time</span><b>{plan.stats.ms.toFixed(0)} ms</b></div>
                  </div>
                  <details style={{ marginTop: 12 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--blue)', fontWeight: 600, fontSize: 13 }}>Show UCS expansion order (first 15)</summary>
                    <div className="tablewrap"><table className="t"><thead><tr><th>#</th><th>Place</th><th>Battery</th><th>Cost so far</th><th /></tr></thead>
                      <tbody>{plan.trace.slice(0, 15).map((t) => <tr key={t.step}><td>{t.step}</td><td>{getNode(t.place)?.name ?? t.place}</td><td>{t.socPct.toFixed(0)}%</td><td>{t.cost.toFixed(2)}</td><td>{t.charged ? '⚡' : ''}</td></tr>)}</tbody></table></div>
                  </details>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function PlannerPage() {
  return <Suspense fallback={<div className="card"><div className="empty"><Spinner dark /></div></div>}><Planner /></Suspense>;
}
