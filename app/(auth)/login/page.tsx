'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { login, useSession } from '../../../lib/auth';
import { PasswordField } from '../../../components/AuthForm';
import { ErrorBox, Spinner } from '../../../components/ui';

export default function Login() {
  const router = useRouter(), s = useSession();
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (s) router.replace('/dashboard'); }, [s, router]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const r = await login(email, pw); setBusy(false);
    if (!r.ok) setErr(r.error); else router.replace('/dashboard');
  };
  return (
    <form onSubmit={submit} className="stack" noValidate>
      <h1>Welcome back</h1><p className="sub">Sign in to plan smarter and drive greener.</p>
      {err && <ErrorBox>{err}</ErrorBox>}
      <div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required /></div>
      <PasswordField label="Password" value={pw} onChange={setPw} autoComplete="current-password" />
      <div className="authrow"><Link href="/forgot-password">Forgot password?</Link></div>
      <button className="btn block" type="submit" disabled={busy}>{busy ? <><Spinner /> Signing in…</> : 'Sign in'}</button>
      <p className="authswitch">New here? <Link href="/register">Create an account</Link></p>
      <p className="authnote">Accounts are stored only in this browser (no server). Passwords are hashed, never saved as text.</p>
    </form>
  );
}
