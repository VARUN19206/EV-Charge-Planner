import Link from 'next/link';
import { Logo, PinIcon, RouteIcon, CoinIcon, LeafIcon, ArrowIcon } from '../../components/Icons';
import HeroArt from '../../components/HeroArt';
import { EDGES, KARNATAKA_DISTRICTS, NODES, STATIONS, VEHICLES } from '../../lib/data';

const FEATURES = [
  { Icon: PinIcon, color: '#16a34a', t: 'Find Stations', d: 'Search chargers by place, price, power and connector' },
  { Icon: RouteIcon, color: '#7c3aed', t: 'Plan Routes', d: 'Uniform Cost Search picks the cheapest stops' },
  { Icon: CoinIcon, color: '#f59e0b', t: 'Compare Costs', d: 'Cheapest vs fastest vs eco, side by side' },
  { Icon: LeafIcon, color: '#16a34a', t: 'Go Green', d: 'See CO₂ per plan and prefer renewable chargers' },
];

export default function Landing() {
  return (
    <div className="land">
      <header className="topnav">
        <Link href="/welcome" className="logo"><Logo /> EV Charge Planner</Link>
        <nav className="links">
          <Link href="/welcome" className="active">Home</Link><Link href="/planner">Planner</Link><Link href="/dashboard">Dashboard</Link><Link href="/about">About</Link>
        </nav>
        <span className="sp" />
        <Link href="/login" className="btn small">Sign in</Link>
      </header>

      <section className="hero v2">
        <div className="badge-float"><i><LeafIcon style={{ width: 20, height: 20, color: '#16a34a' }} /></i><span>Go Green<br />Go Electric</span></div>
        <div className="copy">
          <h1>Plan Your EV Charging Journey <em>Smarter</em> &amp; Greener</h1>
          <p className="lead">An agentic AI planner that finds the cheapest charging stops for your trip using Uniform Cost Search, then explains its decision. Covers all {KARNATAKA_DISTRICTS.length} Karnataka districts and key routes across South &amp; West India.</p>
          <div className="cta">
            <Link href="/planner" className="btn">Get Started <ArrowIcon style={{ width: 16, height: 16 }} /></Link>
            <Link href="/agent" className="btn outline">Ask the AI Assistant</Link>
          </div>
        </div>
        <div className="art"><HeroArt /></div>
      </section>

      <section className="feat">
        {FEATURES.map(({ Icon, color, t, d }) => (
          <div className="f" key={t}><div className="ic"><Icon style={{ width: 30, height: 30, color }} /></div><b>{t}</b><span>{d}</span></div>
        ))}
      </section>

      <section className="stats-strip">
        <div><b>{NODES.length}</b><span>places incl. {KARNATAKA_DISTRICTS.length} Karnataka districts</span></div>
        <div><b>{EDGES.length}</b><span>road links</span></div>
        <div><b>{STATIONS.length}</b><span>charging stations (sample data)</span></div>
        <div><b>{VEHICLES.length}</b><span>EV models</span></div>
      </section>

      <section className="about">
        <div className="card"><h3>1 · Perceive</h3><p>The assistant reads your request (“cheapest trip from Bengaluru to Mysuru, Nexon EV, 40% battery”), extracts places, vehicle and battery, and asks for anything missing.</p></div>
        <div className="card"><h3>2 · Plan with UCS</h3><p>Tools run Uniform Cost Search over (place, battery level) states, choosing roads and charging stops with the lowest total cost for the journey type you pick.</p></div>
        <div className="card"><h3>3 · Compare &amp; explain</h3><p>It compares cheapest, fastest and eco plans, reports the trade-off and shows how many states UCS expanded.</p></div>
      </section>
      <p className="foot">3D car: “Car Concept” by Eric Chadwick / Khronos Group, licensed CC BY 4.0 · Assessment · Group 12 · Cheapest-path planner for EV charging stops with charging cost using UCS · Station data is sample data</p>
    </div>
  );
}
