import Link from 'next/link';
import { BoltIcon } from '../../components/Icons';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="authpage">
      <div className="authcard glass-auth">
        <Link href="/welcome" className="authlogo"><span className="logo-tile"><BoltIcon /></span><span>EV Charge <em>Planner</em></span></Link>
        {children}
      </div>
      <p className="authfoot">Cheapest-path EV charging planner · Uniform Cost Search · Assessment Group 12</p>
    </div>
  );
}
