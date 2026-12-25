'use client';
import Link from 'next/link';
import { useSession } from '../lib/auth';

/** Buttons that adapt to whether someone is signed in. `variant="nav"` is the compact header version. */
export default function AuthCTA({ variant = 'hero' }: { variant?: 'nav' | 'hero' | 'bottom' }) {
  const s = useSession();
  if (s === undefined) return variant === 'nav' ? <span className="btn small" style={{ visibility: 'hidden' }}>Sign in</span> : <div style={{ minHeight: 48 }} />;
  if (s) return variant === 'nav'
    ? <Link href="/dashboard" className="btn small">Open dashboard</Link>
    : <div className="cta"><Link href="/dashboard" className="btn">Open dashboard →</Link><Link href="/planner" className="btn outline">Plan a trip</Link></div>;
  return variant === 'nav'
    ? <><Link href="/login" className="btn small outline">Sign in</Link><Link href="/register" className="btn small">Create account</Link></>
    : <div className="cta"><Link href="/register" className="btn">Create free account →</Link><Link href="/login" className="btn outline">Sign in</Link></div>;
}
