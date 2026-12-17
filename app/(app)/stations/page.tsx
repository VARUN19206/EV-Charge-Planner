'use client';
import { useMemo, useState } from 'react';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { BoltIcon, SearchIcon } from '../../../components/Icons';
import { NODES, STATIONS, getNode, haversineKm } from '../../../lib/data';

export default function Stations() {
  const [ref, setRef] = useState('bengaluru');
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState<string | null>(null);

  const list = useMemo(() => {
    const r = getNode(ref)!;
    return STATIONS.map((s) => { const n = getNode(s.node)!; return { s, n, d: haversineKm(r.lat, r.lon, n.lat, n.lon) }; })
      .filter(({ s, n }) => (s.name + n.name + s.operator).toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => a.d - b.d);
  }, [ref, query]);
  const selected = list.find((x) => x.s.id === sel);

  return (
    <>
      <h1 className="page-title">Charging Stations</h1>
      <p className="page-sub">Stations in the network used by the planner (sample data — prices are illustrative)</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="field" style={{ maxWidth: 260 }}><label>Distance from</label>
          <select className="select" value={ref} onChange={(e) => setRef(e.target.value)}>{NODES.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></div>
        <div className="field" style={{ maxWidth: 360, position: 'relative' }}><label>Search</label>
          <SearchIcon style={{ position: 'absolute', left: 12, bottom: 12, width: 17, height: 17, color: '#5b6785' }} />
          <input className="input" style={{ paddingLeft: 38 }} placeholder="Search stations…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'minmax(300px, 1fr) minmax(320px, 1.2fr)', alignItems: 'start' }}>
        <div className="card">
          <div className="stlist">
            {list.map(({ s, n, d }) => (
              <div key={s.id} className={`st ${sel === s.id ? 'sel' : ''}`} onClick={() => setSel(s.id)}>
                <div className="thumb"><BoltIcon style={{ width: 28, height: 28, color: '#16a34a' }} /></div>
                <div className="info"><b>{s.name}</b>
                  <span>★ {s.rating.toFixed(1)} ({s.reviews} reviews) · {n.name}</span><br />
                  <span>📍 {Math.round(d)} km · ₹{s.pricePerKwh}/kWh · {s.kw} kW · {s.renewablePct}% renewable</span></div>
                <span className="pill blue">View</span>
              </div>
            ))}
            {!list.length && <p className="hint">No stations match “{query}”.</p>}
          </div>
        </div>
        <div className="card">
          <RouteMap showStations selectedNode={selected?.n.id ?? null} labels="none" onPick={(id) => { const s = STATIONS.find((x) => x.node === id); if (s) setSel(s.id); }} />
          <MapLegend stations />
          {selected && (
            <div className="kv" style={{ marginTop: 12 }}>
              <div><span>Station</span><b style={{ fontSize: 14 }}>{selected.s.name}</b></div>
              <div><span>Price</span><b>₹{selected.s.pricePerKwh}/kWh</b></div>
              <div><span>Power · session fee</span><b>{selected.s.kw} kW · ₹{selected.s.sessionFee}</b></div>
              <div><span>Connectors</span><b style={{ fontSize: 14 }}>{selected.s.connectors.join(', ')}</b></div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
