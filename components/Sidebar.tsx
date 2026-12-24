'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HomeIcon, PinIcon, PlugIcon, BotIcon, LeafIcon, HistoryIcon, CarIcon, UsersIcon, ScaleIcon, Logo } from './Icons';

const ITEMS = [
  { href: '/dashboard', label: 'Dashboard', Icon: HomeIcon },
  { href: '/planner', label: 'Trip Planner', Icon: PinIcon },
  { href: '/stations', label: 'Charging Stations', Icon: PlugIcon },
  { href: '/compare', label: 'Route Comparison', Icon: ScaleIcon },
  { href: '/agent', label: 'AI Assistant', Icon: BotIcon },
  { href: '/trips', label: 'Trip History', Icon: HistoryIcon },
  { href: '/vehicles', label: 'EV Information', Icon: CarIcon },
  { href: '/about', label: 'Team', Icon: UsersIcon },
];

export default function Sidebar() {
  const path = usePathname();
  return (
    <aside className="side">
      <Link href="/dashboard" className="logo"><Logo size={54} /><span>EV Charge<b>Planner</b></span></Link>
      <nav aria-label="Main">
        {ITEMS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={path === href ? 'active' : ''} aria-current={path === href ? 'page' : undefined}><Icon />{label}</Link>
        ))}
      </nav>
      <div className="side-card">
        <div className="t"><LeafIcon /><span>Go Green<br />Drive Clean</span></div>
        <svg className="wave" viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden><path d="M0 22 C25 6 45 6 70 20 S120 34 150 16 S190 6 200 12" fill="none" stroke="#4ade80" strokeWidth="2.5" style={{ filter: 'drop-shadow(0 0 5px #4ade80)' }} /></svg>
      </div>
    </aside>
  );
}
