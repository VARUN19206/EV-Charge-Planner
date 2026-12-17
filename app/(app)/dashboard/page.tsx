'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../../components/RouteMap';
import { CarIcon, CoinIcon, LeafIcon, RouteIcon } from '../../../components/Icons';
import { getNode } from '../../../lib/data';
import { clearTrips, loadTrips, type SavedTrip } from '../../../lib/trips';
import { inr } from '../../../lib/format';

// Demo history shown until the user saves their own trips.
const SEED = { trips: 12, cost: 845, co2: 24, km: 586 };
const SEED_WEEKS = [520, 640, 780, 760, 830, 960, 1010, 1080];
const SEED_TRIP: SavedTrip = { id: 'seed', from: 'bengaluru', to: 'mysuru', date: '2026-12-14T09:00:00Z', km: 147, cost: 120, co2: 3.1, mode: 'cheapest', path: ['bengaluru', 'ramanagara', 'channapatna', 'maddur', 'mandya', 'srirangapatna', 'mysuru'] };

function Chart({ data }: { data: number[] }) {
  const W = 520, H = 190, P = 28, max = Math.max(1500, ...data);
  const pts = data.map((v, i) => [P + (i / (data.length - 1)) * (W - 2 * P), H - P - (v / max) * (H - 2 * P)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0]} ${H - P} L${pts[0][0]} ${H - P} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Charging cost trend">
      <defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f63e6" stopOpacity=".25" /><stop offset="1" stopColor="#1f63e6" stopOpacity="0" /></linearGradient></defs>
      {[0, 500, 1000, 1500].map((g) => { const y = H - P - (g / max) * (H - 2 * P); return <g key={g}><line x1={P} x2={W - P} y1={y} y2={y} stroke="#e3e9f6" /><text x={P - 6} y={y + 4} fontSize="10" textAnchor="end" fill="#5b6785">{g}</text></g>; })}
      <path d={area} fill="url(#ar)" /><path d={line} fill="none" stroke="#1f63e6" strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill="#1f63e6" stroke="#fff" strokeWidth="1.5" />)}
      {pts.map(([x], i) => <text key={i} x={x} y={H - 8} fontSize="10" textAnchor="middle" fill="#5b6785">W{i + 1}</text>)}
    </svg>
  );
}

export default function Dashboard() {
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  useEffect(() => { setTrips(loadTrips()); }, []);

  const totals = trips.reduce((a, t) => ({ trips: a.trips + 1, cost: a.cost + t.cost, co2: a.co2 + t.co2, km: a.km + t.km }), { ...SEED });
  const recent = trips[0] ?? SEED_TRIP;
  const series = [...SEED_WEEKS, ...trips.slice().reverse().map((t, i) => SEED_WEEKS[SEED_WEEKS.length - 1] + (i + 1) * 40 + t.cost)].slice(-8);
  const stats = [
    { cls: 'blue', Icon: CarIcon, c: '#1f63e6', l: 'Total Trips', v: String(totals.trips) },
    { cls: 'green', Icon: CoinIcon, c: '#16a34a', l: 'Charging Cost', v: inr(totals.cost) },
    { cls: 'purple', Icon: LeafIcon, c: '#7c3aed', l: 'CO₂ Saved', v: `${Math.round(totals.co2)} kg` },
    { cls: 'amber', Icon: RouteIcon, c: '#d97706', l: 'Total Distance', v: `${Math.round(totals.km)} km` },
  ];

  return (
    <>
      <h1 className="page-title">Dashboard</h1>
      <p className="page-sub">Welcome back, Varun!</p>
      <div className="grid4">
        {stats.map(({ cls, Icon, c, l, v }) => (
          <div key={l} className={`stat ${cls}`}><span className="ico"><Icon style={{ width: 20, height: 20, color: c }} /></span><span className="lbl">{l}</span><span className="val">{v}</span></div>
        ))}
      </div>
      <div className="grid2 mt">
        <div className="card">
          <div className="head"><h3>Your Recent Trip</h3><Link href="/planner">Plan new →</Link></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 16, alignItems: 'center' }}>
            <RouteMap path={recent.path} from={recent.from} to={recent.to} labels="none" />
            <div>
              <b style={{ fontSize: 17 }}>{getNode(recent.from)?.name} → {getNode(recent.to)?.name}</b>
              <p className="hint" style={{ marginTop: 8 }}>📅 {new Date(recent.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              <p className="hint">🛣️ {recent.km} km</p>
              <p className="hint">💰 {inr(recent.cost)}</p>
              <span className="pill green" style={{ marginTop: 10 }}>{recent.mode === 'cheapest' ? 'Optimized' : recent.mode}</span>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="head"><h3>Charging Cost Trend</h3><span className="pill blue">Recent weeks</span></div>
          <Chart data={series} />
        </div>
      </div>
      <div className="card mt">
        <div className="head"><h3>Saved trips</h3>{trips.length > 0 && <button className="btn small ghost" onClick={() => { clearTrips(); setTrips([]); }}>Clear</button>}</div>
        {trips.length ? (
          <div className="tablewrap"><table className="t"><thead><tr><th>Trip</th><th>Mode</th><th>Distance</th><th>Cost</th><th>CO₂</th></tr></thead>
            <tbody>{trips.map((t) => <tr key={t.id}><td><b>{getNode(t.from)?.name} → {getNode(t.to)?.name}</b></td><td>{t.mode}</td><td>{t.km} km</td><td>{inr(t.cost)}</td><td>{t.co2.toFixed(1)} kg</td></tr>)}</tbody></table></div>
        ) : <p className="hint">Nothing saved yet. Plan a route and press “Save trip” — it will appear here and update the totals above. (Starting numbers are demo history.)</p>}
      </div>
    </>
  );
}
