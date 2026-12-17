import type { ReactElement } from 'react';

type P = { className?: string; style?: React.CSSProperties };
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const mk = (d: ReactElement) => function Icon(p: P) { return <svg {...base} {...p}>{d}</svg>; };

export const HomeIcon = mk(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>);
export const PinIcon = mk(<><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>);
export const UsersIcon = mk(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .6 3.2 2.4 3.5 5.2" /></>);
export const PlugIcon = mk(<><path d="M9 2v5M15 2v5" /><path d="M6 7h12v4a6 6 0 01-12 0V7z" /><path d="M12 17v5" /></>);
export const BotIcon = mk(<><rect x="4" y="8" width="16" height="12" rx="3" /><path d="M12 8V4M9 13v2M15 13v2" /><circle cx="12" cy="3" r="1" /></>);
export const BellIcon = mk(<><path d="M6 17V11a6 6 0 1112 0v6l1.5 2h-15L6 17z" /><path d="M10 21h4" /></>);
export const SearchIcon = mk(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>);
export const ClockIcon = mk(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const CoinIcon = mk(<><ellipse cx="12" cy="7" rx="7" ry="3" /><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7" /><path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /></>);
export const LeafIcon = mk(<><path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15" /><path d="M5 19c3-5 6-8 10-10" /></>);
export const CarIcon = mk(<><path d="M5 16V11l2-5h10l2 5v5" /><path d="M3 16h18v3H3z" /><circle cx="7.5" cy="16" r="1" /><circle cx="16.5" cy="16" r="1" /></>);
export const RouteIcon = mk(<><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M6 17c0-6 12-4 12-10" /></>);
export const BoltIcon = mk(<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />);
export const FuelIcon = mk(<><path d="M5 21V5a2 2 0 012-2h6a2 2 0 012 2v16" /><path d="M3 21h14M15 9h2a2 2 0 012 2v5a1.5 1.5 0 003 0V9l-3-3" /><path d="M8 8h4" /></>);
export const SendIcon = mk(<><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4 20-7z" /></>);
export const ArrowIcon = mk(<path d="M5 12h14M13 6l6 6-6 6" />);

export function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22c55e" /><stop offset="1" stopColor="#1f63e6" /></linearGradient></defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#lg)" />
      <path d="M26 9L14 27h9l-2 12 13-19h-9l1-11z" fill="#fff" />
    </svg>
  );
}
