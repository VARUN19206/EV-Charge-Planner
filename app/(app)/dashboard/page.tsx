'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { STATIONS, getNode, getVehicle } from '../../../lib/data';
import { planRoute, type Mode } from '../../../lib/ucs';
import { fmtMin, inr } from '../../../lib/format';
import { clearDemoTrips, seedDemoTripsOnce, useProfileName, useTrips, useBlocked, type SavedTrip } from '../../../lib/storage';
import { LineChart, Spark } from '../../../components/Charts';
import Hero3D from '../../../components/Hero3D';
import { BoltIcon, ChartIcon, ChevronIcon, FlagIcon, HistoryIcon, LeafIcon, PinIcon, PlugIcon, RoadIcon, RupeeIcon, ScaleIcon, BotIcon, TimerIcon } from '../../../components/Icons';
import { EmptyState } from '../../../components/ui';

const PETROL_KG_PER_KM = 0.12; // typical petrol hatchback tailpipe CO2, used for the "CO2 saved" estimate
const MONTHS = 5;
const PIN_COLORS = ['#4ade80', '#4f8cff', '#a78bfa'];
const PRICE_GRAD = ['linear-gradient(90deg,#16a34a,#4ade80)', 'linear-gradient(90deg,#2563eb,#38bdf8)', 'linear-gradient(90deg,#6d28d9,#a78bfa)'];
type Metric = 'trips' | 'cost' | 'km';

function monthBuckets(trips: SavedTrip[]) {
  const now = new Date();
  const keys = Array.from({ length: MONTHS }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1); return { y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleString('en-US', { month: 'short' }) }; });
  const b = keys.map(() => ({ trips: 0, cost: 0, km: 0, co2: 0, saved: 0 }));
  for (const t of trips) {
    if (!t.plan.ok) continue;
    const d = new Date(t.createdAt), i = keys.findIndex((k) => k.y === d.getFullYear() && k.m === d.getMonth());
    if (i < 0) continue;
    b[i].trips++; b[i].cost += t.plan.totals.chargingCost; b[i].km += t.plan.totals.distanceKm; b[i].co2 += t.plan.totals.co2kg;
    b[i].saved += Math.max(0, t.plan.totals.distanceKm * PETROL_KG_PER_KM - t.plan.totals.co2kg);
  }
  return { labels: keys.map((k) => k.label), b };
}
const pctChange = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
function Delta({ cur, prev }: { cur: number; prev: number }) {
  const p = pctChange(cur, prev);
  if (p === null) return <span className="delta flat">this month: {cur ? 'new' : '–'}</span>;
  return <span className={`delta ${p > 0 ? 'up' : p < 0 ? 'down' : 'flat'}`}>{p > 0 ? '↑ +' : p < 0 ? '↓ ' : ''}{p}%</span>;
}

export default function Dashboard() {
  const router = useRouter(), name = useProfileName(), trips = useTrips(), blocked = useBlocked();
  const [metric, setMetric] = useState<Metric>('trips');
  useEffect(() => { seedDemoTripsOnce(); }, []);

  const { labels, b } = useMemo(() => monthBuckets(trips), [trips]);
  const cur = b[MONTHS - 1], prev = b[MONTHS - 2];
  const totalCost = trips.reduce((a, t) => a + (t.plan.ok ? t.plan.totals.chargingCost : 0), 0);
  const totalSaved = trips.reduce((a, t) => a + (t.plan.ok ? Math.max(0, t.plan.totals.distanceKm * PETROL_KG_PER_KM - t.plan.totals.co2kg) : 0), 0);
  const avail = STATIONS.filter((s) => s.status === 'available' && !blocked.includes(s.id)).length;
  const prices = useMemo(() => { const bins = Array(10).fill(0); STATIONS.forEach((s) => { bins[Math.min(9, Math.max(0, Math.floor(s.pricePerKwh) - 13))]++; }); return bins; }, []);
  const demoCount = trips.filter((t) => t.demo).length;

  // cheapest route card: live UCS run for the route of your latest trip (default Bengaluru -> Mysuru)
  const ref = trips[0], rf = ref?.from ?? 'bengaluru', rt = ref?.to ?? 'mysuru', rv = ref?.vehicleId ?? 'nexon', rs = ref?.startSocPct ?? 60;
  const best = useMemo(() => planRoute({ from: rf, to: rt, vehicleId: rv, startSocPct: rs, reserveSocPct: 10, mode: 'cheapest' }), [rf, rt, rv, rs]);

  const series: Record<Metric, { values: number[]; fmt: (n: number) => string; unit: string; label: string; color: string }> = {
    trips: { values: b.map((x) => x.trips), fmt: (n) => String(n), unit: ' trips', label: 'Trips per month', color: '#22d3ee' },
    cost: { values: b.map((x) => Math.round(x.cost)), fmt: (n) => `₹${n.toLocaleString('en-IN')}`, unit: '', label: 'Charging cost per month', color: '#a78bfa' },
    km: { values: b.map((x) => Math.round(x.km)), fmt: (n) => `${n}`, unit: ' km', label: 'Distance per month', color: '#4ade80' },
  };
  const S = series[metric];
  const recent = trips.slice(0, 3);

  return (
    <>
      <div className="welcome">
        <h1>Welcome back, {name}!</h1><span className="wave" aria-hidden>👋</span>
        <p>Plan smarter. Drive greener.</p>
        {demoCount > 0 && <div className="demo-chip">Showing {demoCount} demo trips (planned by the app&apos;s UCS engine, back-dated) <button type="button" onClick={clearDemoTrips}>Clear demo data</button></div>}
      </div>

      <div className="dstats">
        <div className="card dstat">
          <div className="top"><span className="tile" style={{ background: 'linear-gradient(135deg,#2b7bff,#1d4ed8)' }}><PinIcon /></span><div><div className="lbl">Total Trips</div><div className="num"><span className="val">{trips.length}</span><Delta cur={cur.trips} prev={prev.trips} /></div></div></div>
          <Spark values={b.map((x) => x.trips)} color="#22d3ee" />
        </div>
        <div className="card dstat">
          <div className="top"><span className="tile" style={{ background: 'linear-gradient(135deg,#22c55e,#15803d)' }}><PlugIcon /></span><div><div className="lbl">Charging Stations</div><div className="num"><span className="val">{STATIONS.length}</span><span className="delta up" title="Currently marked available (sample data)">{avail} available</span></div></div></div>
          <Spark values={prices} color="#4ade80" />
        </div>
        <div className="card dstat">
          <div className="top"><span className="tile" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}><RupeeIcon /></span><div><div className="lbl">Estimated Costs</div><div className="num"><span className="val">{inr(totalCost)}</span><Delta cur={cur.cost} prev={prev.cost} /></div></div></div>
          <Spark values={b.map((x) => x.cost)} color="#c084fc" />
        </div>
        <div className="card dstat">
          <div className="top"><span className="tile" style={{ background: 'linear-gradient(135deg,#d9c24a,#a3a312)' }}><LeafIcon /></span><div><div className="lbl" title={`Estimate: distance × ${PETROL_KG_PER_KM} kg/km (petrol car) minus the CO₂ of the electricity bought`}>CO₂ Saved</div><div className="num"><span className="val">{Math.round(totalSaved)} kg</span><Delta cur={cur.saved} prev={prev.saved} /></div></div></div>
          <Spark values={b.map((x) => x.saved)} color="#facc15" />
        </div>
      </div>

      <section className="card route-card" aria-label="Cheapest route available">
        <div className="rc-left">
          <h2><BoltIcon />Cheapest Route Available</h2>
          {best.ok ? (
            <>
              <div className="rc-route"><span className="pin"><PinIcon />{getNode(rf)?.name}</span><span className="dash" /><span className="pin"><FlagIcon />{getNode(rt)?.name}</span></div>
              <div className="rc-metrics">
                <div><b className="green"><RupeeIcon style={{ color: '#4ade80' }} />{Math.round(best.totals.chargingCost).toLocaleString('en-IN')}</b><span>Charging Cost</span></div>
                <div><b><TimerIcon />{fmtMin(best.totals.totalMin)}</b><span>Travel Time</span></div>
                <div><b><RoadIcon />{best.totals.distanceKm} km</b><span>Distance</span></div>
              </div>
              <div className="rc-note">{getVehicle(rv)?.name} · {rs}% battery · {best.stops.length} charging stop{best.stops.length === 1 ? '' : 's'} · computed live by UCS</div>
            </>
          ) : <p className="hint">{best.reason}</p>}
          <Link className="btn" href={`/planner?from=${rf}&to=${rt}&vehicle=${rv}&soc=${rs}`}>Plan New Trip <ChevronIcon style={{ width: 18, height: 18 }} /></Link>
        </div>
        <div className="rc-scene" aria-hidden><Hero3D variant="card" /></div>
      </section>

      <div className="dgrid3">
        <section className="card">
          <div className="head"><h3><ChartIcon />Trip Statistics</h3>
            <select className="metric-sel" value={metric} onChange={(e) => setMetric(e.target.value as Metric)} aria-label="Chart metric"><option value="trips">Trips</option><option value="cost">Cost</option><option value="km">Distance</option></select></div>
          {trips.length === 0 ? <EmptyState icon={<ChartIcon />} title="No statistics yet">Save trips from the planner to see monthly statistics.</EmptyState> : <LineChart labels={labels} values={S.values} color={S.color} format={S.fmt} unit={S.unit} />}
          <p className="hint" style={{ textAlign: 'center' }}>{S.label} · last {MONTHS} months</p>
        </section>

        <section className="card">
          <div className="head"><h3><HistoryIcon />Recent Trips</h3><Link href="/trips">View All →</Link></div>
          {recent.length === 0 ? <EmptyState icon={<PinIcon />} title="No trips yet" action={<Link className="btn small" href="/planner">Plan a trip</Link>}>Your saved journeys appear here.</EmptyState> : recent.map((t, i) => (
            <div key={t.id} className="rtrip" role="link" tabIndex={0} onClick={() => router.push(`/trips?open=${t.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') router.push(`/trips?open=${t.id}`); }}>
              <span className="pins"><PinIcon style={{ color: PIN_COLORS[i % 3] }} /></span>
              <div className="who"><b>{getNode(t.from)?.name} → {getNode(t.to)?.name}</b><span>{new Date(t.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })} · {getVehicle(t.vehicleId)?.name}</span></div>
              <span className="price" style={{ background: PRICE_GRAD[i % 3] }}>{inr(t.plan.totals.chargingCost)}</span><ChevronIcon style={{ width: 18, height: 18, color: '#9db0de' }} />
            </div>))}
        </section>

        <section className="card">
          <div className="head"><h3><BoltIcon />Quick Actions</h3></div>
          <div className="qa">
            <Link href="/planner"><PinIcon />Plan Trip</Link><Link href="/stations"><PlugIcon />Find Stations</Link>
            <Link href="/compare"><ScaleIcon />Compare Routes</Link><Link href="/agent"><BotIcon />Ask AI</Link>
          </div>
        </section>
      </div>
    </>
  );
}
