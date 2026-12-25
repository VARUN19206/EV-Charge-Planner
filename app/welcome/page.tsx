import Link from 'next/link';
import { Logo, PinIcon, RouteIcon, CoinIcon, LeafIcon, ArrowIcon } from '../../components/Icons';
import HeroArt from '../../components/HeroArt';
import AuthCTA from '../../components/AuthCTA';
import { EDGES, KARNATAKA_DISTRICTS, NODES, STATIONS, VEHICLES } from '../../lib/data';

const FEATURES = [
  { Icon: PinIcon, color: '#16a34a', t: 'Find Stations', d: 'Search chargers by place, price, power and connector' },
  { Icon: RouteIcon, color: '#7c3aed', t: 'Plan Routes', d: 'Uniform Cost Search picks the cheapest stops' },
  { Icon: CoinIcon, color: '#f59e0b', t: 'Compare Costs', d: 'Cheapest vs fastest vs eco, side by side' },
  { Icon: LeafIcon, color: '#16a34a', t: 'Go Green', d: 'See CO₂ per plan and prefer renewable chargers' },
];

export default function Landing() {
  return (
    <div className="land" id="top">
      <header className="topnav">
        <Link href="/welcome" className="logo"><Logo /> EV Charge Planner</Link>
        <nav className="links">
          <a href="#top" className="active">Home</a><a href="#features">Features</a><a href="#how-to-use">How to use</a>
        </nav>
        <span className="sp" />
        <div className="navcta"><AuthCTA variant="nav" /></div>
      </header>

      <section className="hero v2">
        <div className="badge-float"><i><LeafIcon style={{ width: 20, height: 20, color: '#16a34a' }} /></i><span>Go Green<br />Go Electric</span></div>
        <div className="copy">
          <h1>Plan Your EV Charging Journey <em>Smarter</em> &amp; Greener</h1>
          <p className="lead">An agentic AI planner that finds the cheapest charging stops for your trip using Uniform Cost Search, then explains its decision. Covers all {KARNATAKA_DISTRICTS.length} Karnataka districts and key routes across South &amp; West India.</p>
          <AuthCTA />
        </div>
        <div className="art"><HeroArt /></div>
      </section>

      <section className="feat" id="features">
        {FEATURES.map(({ Icon, color, t, d }) => (
          <div className="f" key={t}><div className="ic"><Icon style={{ width: 30, height: 30, color }} /></div><b>{t}</b><span>{d}</span></div>
        ))}
      </section>

      <section className="howto" id="how-to-use">
        <h2>How to use EV Charge Planner</h2>
        <p className="lead2">Five quick steps from sign-up to your cheapest charging plan.</p>
        <div className="steps">
          <div className="card st"><b>Create an account</b><p>Register with your email and a password, then sign in. Your trips are saved in your browser.</p></div>
          <div className="card st"><b>Choose your trip</b><p>Open <b style={{ display: 'inline' }}>Trip Planner</b>. Type a start and destination (try “s” to see places starting with S), pick your EV and current battery.</p></div>
          <div className="card st"><b>Pick a journey type</b><p>Cheapest, Fastest or Eco-friendly. The planner searches every road and charging-stop combination for the best fit.</p></div>
          <div className="card st"><b>Read the plan</b><p>See charging stops on the map, the cost, time, CO₂ and a plain-language reason for the recommendation. Save it to Trip History.</p></div>
          <div className="card st"><b>Ask the AI Assistant</b><p>Type a question like “Can I reach Mysuru with 30% battery?” or use Route Comparison and Charging Stations to explore more.</p></div>
        </div>
      </section>

      <section className="card joincta">
        <h3>Ready to plan your first trip?</h3>
        <p>Free to use. Sign in to open your dashboard, or create an account in under a minute.</p>
        <AuthCTA variant="bottom" />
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
