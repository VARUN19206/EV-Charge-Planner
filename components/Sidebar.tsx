'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HomeIcon, PinIcon, UsersIcon, PlugIcon, BotIcon, LeafIcon, Logo } from './Icons';

const ITEMS = [
  { href: '/dashboard', label: 'Dashboard', Icon: HomeIcon },
  { href: '/planner', label: 'Planner', Icon: PinIcon },
  { href: '/agent', label: 'AI Agent', Icon: BotIcon },
  { href: '/group', label: 'Groups', Icon: UsersIcon },
  { href: '/stations', label: 'Charging Stations', Icon: PlugIcon },
];

export default function Sidebar() {
  const path = usePathname();
  return (
    <aside className="side">
      <Link href="/" className="logo"><Logo size={36} /><span>EV Charge<br />Planner</span></Link>
      <nav>
        {ITEMS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={path === href ? 'active' : ''}><Icon />{label}</Link>
        ))}
      </nav>
      <div className="tag"><LeafIcon />Drive Green<br />Save Earth</div>
    </aside>
  );
}
