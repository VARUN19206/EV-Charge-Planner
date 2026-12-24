'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '../lib/auth';
import { Spinner } from './ui';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const s = useSession(), router = useRouter();
  useEffect(() => { if (s === null) router.replace('/login'); }, [s, router]);
  if (!s) return <div className="authwait"><Spinner dark /><p>Checking your session…</p></div>;
  return <>{children}</>;
}
