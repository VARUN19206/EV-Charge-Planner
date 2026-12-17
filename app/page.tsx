import Link from 'next/link';
import { Logo, PinIcon, RouteIcon, CoinIcon, LeafIcon, ArrowIcon } from '../components/Icons';

const FEATURES = [
  { Icon: PinIcon, color: '#16a34a', t: 'Find Stations', d: 'Discover charging stations along the corridor' },
  { Icon: RouteIcon, color: '#7c3aed', t: 'Plan Routes', d: 'Uniform Cost Search picks the cheapest stops' },
  { Icon: CoinIcon, color: '#f59e0b', t: 'Compare Costs', d: 'Cheapest vs fastest vs eco, side by side' },
  { Icon: LeafIcon, color: '#16a34a', t: 'Go Green', d: 'See CO₂ per plan and prefer renewable chargers' },
];

function Hero() {
  return (
    <svg viewBox="0 0 560 430" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bcd7ff" /><stop offset="1" stopColor="#eaf3ff" /></linearGradient>
      </defs>
      <rect width="560" height="430" fill="url(#sky)" opacity=".0" />
      <g opacity=".95"><ellipse cx="170" cy="86" rx="46" ry="16" fill="#fff" /><ellipse cx="205" cy="76" rx="34" ry="14" fill="#fff" /></g>
      {/* buildings */}
      <rect x="150" y="150" width="62" height="190" rx="4" fill="#3b82f6" opacity=".55" />
      <rect x="226" y="190" width="54" height="150" rx="4" fill="#60a5fa" opacity=".6" />
      <rect x="100" y="220" width="46" height="120" rx="4" fill="#93c5fd" opacity=".7" />
      {/* trees */}
      <circle cx="60" cy="290" r="46" fill="#4ade80" /><circle cx="95" cy="305" r="36" fill="#22c55e" /><rect x="70" y="320" width="9" height="30" fill="#8a5a3b" />
      <circle cx="505" cy="250" r="40" fill="#4ade80" /><circle cx="470" cy="268" r="30" fill="#22c55e" />
      {/* road */}
      <path d="M-20 392 L580 330 L580 430 L-20 430 Z" fill="#44506b" />
      <path d="M-20 392 L580 330" stroke="#8fa0c4" strokeWidth="3" />
      <path d="M20 412 L560 360" stroke="#fff" strokeWidth="3" strokeDasharray="22 18" opacity=".7" />
      {/* charger */}
      <g transform="translate(420 150)">
        <rect x="0" y="0" width="64" height="170" rx="14" fill="#f4f7ff" stroke="#c9d6f2" strokeWidth="2" />
        <rect x="10" y="12" width="44" height="70" rx="9" fill="#1e3a8a" />
        <path d="M34 22 l-12 26 h10 l-4 24 18-32 h-11 z" fill="#38bdf8" />
        <rect x="-6" y="168" width="76" height="12" rx="4" fill="#c9d6f2" />
        <path d="M64 70 q40 10 20 70" fill="none" stroke="#2b3550" strokeWidth="5" strokeLinecap="round" />
      </g>
      {/* car */}
      <g transform="translate(120 255)">
        <ellipse cx="150" cy="118" rx="160" ry="12" fill="#000" opacity=".15" />
        <path d="M10 100 C10 78 22 70 44 66 L86 30 C94 22 104 18 118 18 L196 18 C214 18 226 26 238 44 L262 68 C284 72 296 80 296 100 L296 108 L10 108 Z" fill="#f8fbff" stroke="#c4d2ee" strokeWidth="2" />
        <path d="M92 40 L124 26 L176 26 L176 64 L72 64 Z" fill="#9cc2f5" opacity=".85" />
        <path d="M188 26 L218 26 C226 30 232 40 240 56 L240 64 L188 64 Z" fill="#9cc2f5" opacity=".85" />
        <rect x="262" y="82" width="26" height="9" rx="4" fill="#facc15" />
        <circle cx="76" cy="108" r="26" fill="#1b2438" /><circle cx="76" cy="108" r="12" fill="#cbd5e8" />
        <circle cx="228" cy="108" r="26" fill="#1b2438" /><circle cx="228" cy="108" r="12" fill="#cbd5e8" />
        <path d="M128 92 h44" stroke="#c4d2ee" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="land">
      <header className="topnav">
        <Link href="/" className="logo"><Logo /> EV Charge Planner</Link>
        <nav className="links">
          <Link href="/" className="active">Home</Link><Link href="/planner">Planner</Link><Link href="/dashboard">Dashboard</Link><Link href="/group">About</Link>
        </nav>
        <span className="sp" />
        <Link href="/dashboard" className="btn outline small">Login</Link>
        <Link href="/dashboard" className="btn small">Register</Link>
      </header>

      <section className="hero">
        <div className="badge-float"><i><LeafIcon style={{ width: 20, height: 20, color: '#16a34a' }} /></i><span>Go Green<br />Go Electric</span></div>
        <div className="copy">
          <h1>Plan Your EV Charging Journey <em>Smarter</em> &amp; Greener</h1>
          <p className="lead">An agentic AI planner that finds the cheapest charging stops for your trip using Uniform Cost Search — then explains its decision.</p>
          <div className="cta">
            <Link href="/planner" className="btn">Get Started <ArrowIcon style={{ width: 16, height: 16 }} /></Link>
            <Link href="/agent" className="btn outline">Ask the AI Agent</Link>
          </div>
        </div>
        <div className="art"><Hero /></div>
      </section>

      <section className="feat">
        {FEATURES.map(({ Icon, color, t, d }) => (
          <div className="f" key={t}><div className="ic"><Icon style={{ width: 30, height: 30, color }} /></div><b>{t}</b><span>{d}</span></div>
        ))}
      </section>

      <section className="about">
        <div className="card"><h3>1 · Perceive</h3><p>The agent reads your request (“cheapest trip from Bengaluru to Mysuru, Nexon EV, 40% battery”) and extracts places, vehicle, battery and priority.</p></div>
        <div className="card"><h3>2 · Plan with UCS</h3><p>Tools run Uniform Cost Search over (place, battery level) states, choosing roads and charging stops with the lowest total charging cost.</p></div>
        <div className="card"><h3>3 · Reflect &amp; explain</h3><p>It compares cheapest, fastest and eco plans, reports the trade-off, and shows exactly how many states UCS expanded.</p></div>
      </section>
      <p className="foot">Assessment · Group 12 · Cheapest-path planner for EV charging stops with charging cost using UCS</p>
    </div>
  );
}
