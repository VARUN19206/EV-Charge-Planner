'use client';
import { useMemo, useState } from 'react';
import { NODES, STATIONS, STATE_ORDER, VEHICLES, getNode, getVehicle, haversineKm, DATA_SOURCE_NOTE, placeLabel, type Station } from '../../../lib/data';
import { chargeEstimate, type PlanResult } from '../../../lib/ucs';
import { fmtMin, inr } from '../../../lib/format';
import { postJSON } from '../../../lib/client';
import { toggleBlocked, useBlocked } from '../../../lib/storage';
import PlaceSelect from '../../../components/PlaceSelect';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { EmptyState, ErrorBox, Notice, SampleBadge, Spinner } from '../../../components/ui';
import { PlugIcon } from '../../../components/Icons';

type Tab = 'search' | 'near' | 'along';
const CONNECTORS = ['CCS2', 'Type 2', 'CHAdeMO', 'Bharat DC-001'];

export default function Stations() {
  const blocked = useBlocked();
  const [tab, setTab] = useState<Tab>('search');
  const [q, setQ] = useState(''), [state, setState] = useState(''), [minKw, setMinKw] = useState(0), [maxPrice, setMaxPrice] = useState(30), [conn, setConn] = useState(''), [availOnly, setAvailOnly] = useState(false);
  const [nearPlace, setNearPlace] = useState('bengaluru'), [radius, setRadius] = useState(60);
  const [from, setFrom] = useState('bengaluru'), [to, setTo] = useState('mysuru'), [veh, setVeh] = useState('nexon'), [soc, setSoc] = useState(40);
  const [along, setAlong] = useState<PlanResult | null>(null), [alongLoading, setAlongLoading] = useState(false), [alongErr, setAlongErr] = useState('');
  const [nodeSel, setNodeSel] = useState<string | null>(null);
  const [cmp, setCmp] = useState<string[]>([]);
  const [cv, setCv] = useState('nexon'), [cFrom, setCFrom] = useState(20), [cTo, setCTo] = useState(80);

  const runAlong = async () => {
    setAlongLoading(true); setAlongErr(''); setAlong(null);
    const r = await postJSON<{ plans: Record<string, PlanResult> }>('/api/plan', { from, to, vehicleId: veh, startSocPct: soc, reserveSocPct: 10, blockedStations: blocked });
    setAlongLoading(false);
    if (!r.ok) { setAlongErr(r.error); return; }
    if (!r.data.plans.cheapest.ok) { setAlongErr(r.data.plans.cheapest.reason ?? 'No feasible route.'); return; }
    setAlong(r.data.plans.cheapest);
  };

  const rows = useMemo(() => {
    const n0 = getNode(nearPlace)!;
    const alongNodes = new Set(along?.path ?? []);
    const used = new Set(along?.stops.map((s) => s.stationId));
    let list = STATIONS.map((s) => {
      const n = getNode(s.node)!;
      return { s, n, km: tab === 'near' ? haversineKm(n0.lat, n0.lon, n.lat, n.lon) : undefined, used: used.has(s.id) };
    });
    if (tab === 'near') list = list.filter((r) => r.km! <= radius);
    if (tab === 'along') list = list.filter((r) => alongNodes.has(r.s.node));
    const t = q.trim().toLowerCase();
    if (t) list = list.filter((r) => `${r.s.name} ${r.n.name} ${r.n.district ?? ''} ${r.n.state} ${r.s.operator}`.toLowerCase().includes(t));
    if (state) list = list.filter((r) => r.n.state === state);
    if (nodeSel) list = list.filter((r) => r.s.node === nodeSel);
    if (conn) list = list.filter((r) => r.s.connectors.includes(conn));
    if (availOnly) list = list.filter((r) => r.s.status === 'available' && !blocked.includes(r.s.id));
    list = list.filter((r) => r.s.kw >= minKw && r.s.pricePerKwh <= maxPrice);
    if (tab === 'near') list.sort((a, b) => a.km! - b.km!);
    else if (tab === 'along' && along) { const idx = new Map(along.path.map((id, i) => [id, i])); list.sort((a, b) => idx.get(a.s.node)! - idx.get(b.s.node)! || a.s.pricePerKwh - b.s.pricePerKwh); }
    else list.sort((a, b) => a.s.pricePerKwh - b.s.pricePerKwh);
    return list;
  }, [tab, q, state, minKw, maxPrice, conn, availOnly, nearPlace, radius, along, nodeSel, blocked]);

  const shown = rows.slice(0, 60);
  const toggleCmp = (id: string) => setCmp((c) => c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? [...c.slice(1), id] : [...c, id]);
  const cmpStations = cmp.map((id) => STATIONS.find((s) => s.id === id)!).filter(Boolean) as Station[];
  const vehicle = getVehicle(cv)!;
  const calc = cmpStations.map((s) => ({ s, e: chargeEstimate(vehicle, s, cFrom, Math.max(cFrom, cTo)) }));
  const bestCalc = calc.length ? Math.min(...calc.map((c) => c.e.cost)) : 0;
  const isOff = (s: Station) => s.status !== 'available' || blocked.includes(s.id);

  return (
    <>
      <h1 className="page-title">Charging Stations</h1>
      <p className="page-sub">{STATIONS.length} stations across {STATE_ORDER.length} states: all 31 Karnataka districts plus Tamil Nadu, Kerala, Goa, Maharashtra, Telangana and Andhra Pradesh.</p>
      <Notice>{DATA_SOURCE_NOTE} Prices, power and availability are <b>sample</b> values, not live. You can mark a station as unavailable and the planner will avoid it.</Notice>

      <div className="tabs mt" role="tablist">
        {([['search', 'Search all'], ['near', 'Near a place'], ['along', 'Along a journey']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setNodeSel(null); }}>{l}</button>)}
      </div>

      <div className="card mt stack">
        {tab === 'near' && <div className="row"><PlaceSelect id="np" label="Place" value={nearPlace} onChange={setNearPlace} /><div className="field"><label htmlFor="rad">Radius</label><div className="sliderrow"><input id="rad" type="range" min={10} max={300} step={10} value={radius} onChange={(e) => setRadius(+e.target.value)} /><output>{radius} km</output></div></div></div>}
        {tab === 'along' && (
          <div className="row">
            <PlaceSelect id="af" label="From" value={from} onChange={setFrom} exclude={to} /><PlaceSelect id="at" label="To" value={to} onChange={setTo} exclude={from} />
            <div className="field"><label htmlFor="av">EV</label><select id="av" className="select" value={veh} onChange={(e) => setVeh(e.target.value)}>{VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
            <div className="field" style={{ maxWidth: 170 }}><label htmlFor="as">Battery {soc}%</label><input id="as" type="range" min={0} max={100} value={soc} onChange={(e) => setSoc(+e.target.value)} /></div>
            <button type="button" className="btn" onClick={runAlong} disabled={alongLoading || from === to}>{alongLoading ? <><Spinner /> Finding…</> : 'Find stations'}</button>
          </div>
        )}
        {alongErr && <ErrorBox>{alongErr}</ErrorBox>}
        <div className="row">
          <div className="field" style={{ flex: 2 }}><label htmlFor="sq">Search (station, town, district, operator)</label><input id="sq" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Madikeri, Kodagu, Fast Hub" /></div>
          <div className="field"><label htmlFor="ss">State</label><select id="ss" className="select" value={state} onChange={(e) => setState(e.target.value)}><option value="">All states</option>{STATE_ORDER.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label htmlFor="sc">Connector</label><select id="sc" className="select" value={conn} onChange={(e) => setConn(e.target.value)}><option value="">Any</option>{CONNECTORS.map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>
        <div className="row">
          <div className="field"><label htmlFor="sk">Min power {minKw} kW</label><input id="sk" type="range" min={0} max={120} step={10} value={minKw} onChange={(e) => setMinKw(+e.target.value)} /></div>
          <div className="field"><label htmlFor="sp">Max price ₹{maxPrice}/kWh</label><input id="sp" type="range" min={10} max={30} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} /></div>
          <label className="chip" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={availOnly} onChange={(e) => setAvailOnly(e.target.checked)} /> Available only</label>
          {(q || state || conn || minKw > 0 || maxPrice < 30 || availOnly || nodeSel) && <button type="button" className="chip" onClick={() => { setQ(''); setState(''); setConn(''); setMinKw(0); setMaxPrice(30); setAvailOnly(false); setNodeSel(null); }}>Reset filters</button>}
        </div>
      </div>

      <div className="split mt" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,420px)' }}>
        <div className="card">
          <div className="head"><h3>{rows.length} station{rows.length === 1 ? '' : 's'}{nodeSel ? ` at ${getNode(nodeSel)?.name}` : ''}</h3><SampleBadge /></div>
          {tab === 'along' && !along && !alongLoading && <EmptyState icon={<PlugIcon />} title="Choose a journey">Pick start, destination, EV and battery, then press <b>Find stations</b> to list chargers along the cheapest route.</EmptyState>}
          {alongLoading && <div className="empty"><Spinner dark /><p>Planning the journey…</p></div>}
          {!(tab === 'along' && !along) && rows.length === 0 && <EmptyState icon={<PlugIcon />} title="No stations match">Try a wider radius, a lower minimum power or reset the filters.</EmptyState>}
          {rows.length > 0 && !(tab === 'along' && !along) && (
            <div className="tablewrap"><table className="t">
              <thead><tr><th>Compare</th><th>Station</th>{tab === 'near' && <th>Distance</th>}<th>₹/kWh</th><th>Fee</th><th>Power</th><th>Connectors</th><th>Status</th></tr></thead>
              <tbody>{shown.map(({ s, n, km, used }) => (
                <tr key={s.id} style={isOff(s) ? { opacity: .65 } : undefined}>
                  <td><input type="checkbox" aria-label={`Compare ${s.name}`} checked={cmp.includes(s.id)} onChange={() => toggleCmp(s.id)} /></td>
                  <td><b>{used ? '★ ' : ''}{s.name}</b><div className="hint">{placeLabel(n)}, {n.state} · {s.operator}</div></td>
                  {tab === 'near' && <td>{km!.toFixed(0)} km</td>}
                  <td><b>{s.pricePerKwh}</b></td><td>{s.sessionFee ? `₹${s.sessionFee}` : '–'}</td><td>{s.kw} kW</td><td className="hint">{s.connectors.join(', ')}</td>
                  <td>{isOff(s) ? <span className="pill red">{blocked.includes(s.id) ? 'Reported down' : 'Maintenance'}</span> : <span className="pill green">Available</span>}
                    {s.status === 'available' && <div><button type="button" className="chip" style={{ marginTop: 4 }} onClick={() => toggleBlocked(s.id)}>{blocked.includes(s.id) ? 'Mark available' : 'Report unavailable'}</button></div>}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          {rows.length > shown.length && <p className="hint" style={{ marginTop: 10 }}>Showing the first {shown.length} of {rows.length}. Narrow the search to see the rest.</p>}
          {tab === 'along' && along && <p className="hint" style={{ marginTop: 10 }}>★ = used by the cheapest plan ({inr(along.totals.chargingCost)}, {along.stops.length} stops).</p>}
        </div>

        <div className="stack">
          <div className="card">
            <div className="head"><h3>Map</h3>{nodeSel && <button type="button" className="chip" onClick={() => setNodeSel(null)}>Show all</button>}</div>
            <RouteMap path={along && tab === 'along' ? along.path : undefined} stops={along && tab === 'along' ? along.stops.map((s) => ({ node: s.node })) : []} showStations labels="auto"
              selectedNode={nodeSel} onSelectNode={(id) => setNodeSel(id === nodeSel ? null : id)} height={380}
              from={tab === 'along' ? along?.from : undefined} to={tab === 'along' ? along?.to : undefined}
              fitNodes={tab === 'near' ? [nearPlace] : undefined}
              nodeNote={(id) => { const c = STATIONS.filter((s) => s.node === id && !isOff(s)); return c.length ? `from ₹${Math.min(...c.map((s) => s.pricePerKwh))}/kWh` : undefined; }} />
            <MapLegend items={[{ color: '#16a34a', label: 'Has available chargers' }, { color: '#94a3b8', label: 'All down' }, { color: '#1f63e6', label: 'Selected' }]} />
            <p className="hint" style={{ marginTop: 6 }}>Click a town to filter the list to its chargers.</p>
          </div>

          <div className="card">
            <div className="head"><h3>Charging calculator</h3></div>
            {cmpStations.length === 0 ? <p className="hint">Tick up to 3 stations in the list to compare cost and time for your EV.</p> : (
              <div className="stack">
                <div className="field"><label htmlFor="cv">Vehicle</label><select id="cv" className="select" value={cv} onChange={(e) => setCv(e.target.value)}>{VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.maxChargeKw} kW max)</option>)}</select></div>
                <div className="row"><div className="field"><label htmlFor="cf">From {cFrom}%</label><input id="cf" type="range" min={0} max={95} value={cFrom} onChange={(e) => setCFrom(+e.target.value)} /></div><div className="field"><label htmlFor="ct">To {cTo}%</label><input id="ct" type="range" min={5} max={100} value={cTo} onChange={(e) => setCTo(+e.target.value)} /></div></div>
                {cTo <= cFrom ? <ErrorBox>Target battery must be higher than the current battery.</ErrorBox> : (
                  <div className="tablewrap"><table className="t cmp"><thead><tr><th /> {calc.map((c) => <th key={c.s.id}>{c.s.name.slice(0, 18)}</th>)}</tr></thead><tbody>
                    <tr><td>Place</td>{calc.map((c) => <td key={c.s.id}>{getNode(c.s.node)?.name}</td>)}</tr>
                    <tr><td>Energy</td>{calc.map((c) => <td key={c.s.id}>{c.e.kwh.toFixed(1)} kWh</td>)}</tr>
                    <tr><td>Power used</td>{calc.map((c) => <td key={c.s.id}>{c.e.powerKw} kW</td>)}</tr>
                    <tr><td>Time</td>{calc.map((c) => <td key={c.s.id}>{fmtMin(c.e.minutes)}</td>)}</tr>
                    <tr><td>Total cost</td>{calc.map((c) => <td key={c.s.id} className={calc.length > 1 && Math.abs(c.e.cost - bestCalc) < 0.01 ? 'win' : ''}>{inr(c.e.cost)}</td>)}</tr>
                    <tr><td>Effective ₹/kWh</td>{calc.map((c) => <td key={c.s.id}>₹{c.e.effectivePerKwh.toFixed(2)}</td>)}</tr>
                    <tr><td>CO₂</td>{calc.map((c) => <td key={c.s.id}>{c.e.co2kg.toFixed(1)} kg</td>)}</tr>
                  </tbody></table></div>
                )}
                <button type="button" className="chip" onClick={() => setCmp([])}>Clear comparison</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
