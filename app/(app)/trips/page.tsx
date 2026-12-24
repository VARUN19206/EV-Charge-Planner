'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getNode, getVehicle } from '../../../lib/data';
import { MODE_LABEL, MODE_SHORT, fmtMin, inr } from '../../../lib/format';
import { clearTrips, deleteTrip, useTrips, type SavedTrip } from '../../../lib/storage';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import PlanView from '../../../components/PlanView';
import { EmptyState } from '../../../components/ui';
import { HistoryIcon, TrashIcon } from '../../../components/Icons';

const rowDefs: { label: string; get: (t: SavedTrip) => number; fmt: (n: number) => string }[] = [
  { label: 'Charging cost', get: (t) => t.plan.totals.chargingCost, fmt: inr },
  { label: 'Total time', get: (t) => t.plan.totals.totalMin, fmt: fmtMin },
  { label: 'Distance', get: (t) => t.plan.totals.distanceKm, fmt: (n) => `${n} km` },
  { label: 'Cost per km', get: (t) => t.plan.totals.costPerKm, fmt: (n) => `₹${n.toFixed(2)}` },
  { label: 'Charging stops', get: (t) => t.plan.stops.length, fmt: String },
  { label: 'CO₂', get: (t) => t.plan.totals.co2kg, fmt: (n) => `${n.toFixed(1)} kg` },
];

function Trips() {
  const trips = useTrips(), qp = useSearchParams();
  const [open, setOpen] = useState<string | null>(qp.get('open'));
  const [sel, setSel] = useState<string[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => { const o = qp.get('open'); if (o) setOpen(o); }, [qp]);

  const opened = trips.find((t) => t.id === open) ?? null;
  const chosen = trips.filter((t) => sel.includes(t.id));
  const total = trips.reduce((a, t) => a + t.plan.totals.chargingCost, 0);
  const toggle = (id: string) => setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-4));
  const remove = (id: string) => { deleteTrip(id); setSel((s) => s.filter((x) => x !== id)); if (open === id) setOpen(null); };

  return (
    <>
      <h1 className="page-title">Saved Trips</h1>
      <p className="page-sub">Your saved journeys, stored in this browser. Open one for details, tick two or more to compare, or delete them.</p>
      {trips.length === 0 ? (
        <div className="card"><EmptyState icon={<HistoryIcon />} title="No saved trips yet" action={<Link href="/planner" className="btn small">Plan a trip</Link>}>Plan a journey and press <b>Save trip</b>. It will appear here with all its costs and stops.</EmptyState></div>
      ) : (
        <>
          <div className="grid4" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat blue"><span className="lbl">Saved trips</span><span className="val">{trips.length}</span></div>
            <div className="stat green"><span className="lbl">Total charging expenses</span><span className="val">{inr(total)}</span></div>
            <div className="stat purple"><span className="lbl">Total distance</span><span className="val">{Math.round(trips.reduce((a, t) => a + t.plan.totals.distanceKm, 0))} km</span></div>
          </div>
          <div className="card mt">
            <div className="head"><h3>All journeys</h3><button type="button" className="btn small danger" onClick={() => { if (confirm('Delete all saved trips?')) { clearTrips(); setSel([]); setOpen(null); } }}><TrashIcon /> Delete all</button></div>
            <div className="tablewrap"><table className="t"><thead><tr><th>Compare</th><th>Journey</th><th>Type</th><th>Cost</th><th>Time</th><th>Stops</th><th>Saved</th><th /></tr></thead><tbody>
              {trips.map((t) => (
                <tr key={t.id} style={open === t.id ? { background: 'rgba(255,255,255,.07)' } : undefined}>
                  <td><input type="checkbox" aria-label={`Compare ${t.name}`} checked={sel.includes(t.id)} onChange={() => toggle(t.id)} /></td>
                  <td><b>{getNode(t.from)?.name} → {getNode(t.to)?.name}</b><div className="hint">{getVehicle(t.vehicleId)?.name} · start {t.startSocPct}%</div></td>
                  <td><span className="pill blue">{MODE_SHORT[t.mode]}</span></td><td>{inr(t.plan.totals.chargingCost)}</td><td>{fmtMin(t.plan.totals.totalMin)}</td><td>{t.plan.stops.length}</td>
                  <td className="hint">{new Date(t.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn small ghost" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? 'Close' : 'Details'}</button>{' '}
                    <button type="button" className="btn small danger" aria-label={`Delete ${t.name}`} onClick={() => remove(t.id)}><TrashIcon /></button>
                  </td>
                </tr>))}
            </tbody></table></div>
          </div>

          {chosen.length >= 2 && (
            <div className="card mt">
              <div className="head"><h3>Trip comparison</h3></div>
              <div className="tablewrap"><table className="t cmp"><thead><tr><th />{chosen.map((t) => <th key={t.id}>{getNode(t.from)?.name} → {getNode(t.to)?.name}<div className="hint" style={{ textTransform: 'none' }}>{MODE_SHORT[t.mode]} · {getVehicle(t.vehicleId)?.name}</div></th>)}</tr></thead><tbody>
                {rowDefs.map((r) => { const vals = chosen.map(r.get), best = Math.min(...vals); return <tr key={r.label}><td>{r.label}</td>{chosen.map((t, i) => <td key={t.id} className={vals.some((v) => v !== vals[0]) && vals[i] === best ? 'win' : ''}>{r.fmt(vals[i])}</td>)}</tr>; })}
              </tbody></table></div>
              <p className="hint" style={{ marginTop: 8 }}>Green marks the lowest value in each row. Trips with different distances are best compared by cost per km.</p>
            </div>
          )}
          {chosen.length === 1 && <p className="hint" style={{ marginTop: 12 }}>Tick one more trip to compare.</p>}

          {opened && (
            <div className="grid2 mt">
              <div className="card">
                <div className="head"><h3>{opened.name}</h3><Link className="btn small" href={`/planner?from=${opened.from}&to=${opened.to}&vehicle=${opened.vehicleId}&soc=${opened.startSocPct}&reserve=${opened.reserveSocPct}&mode=${opened.mode}`}>Re-plan with current data</Link></div>
                <p className="hint" style={{ marginBottom: 12 }}>{MODE_LABEL[opened.mode]} · {getVehicle(opened.vehicleId)?.name} · reserve {opened.reserveSocPct}%. Figures are as saved on {new Date(opened.createdAt).toLocaleDateString('en-IN')}.</p>
                <PlanView plan={opened.plan} onFocus={setFocus} />
              </div>
              <div className="card">
                <div className="head"><h3>Route</h3></div>
                <RouteMap path={opened.plan.path} legs={opened.plan.legs} stops={opened.plan.stops.map((s) => ({ node: s.node }))} from={opened.from} to={opened.to} focusNode={focus} showStations height={420} />
                <MapLegend />
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
export default function TripsPage() { return <Suspense fallback={null}><Trips /></Suspense>; }
