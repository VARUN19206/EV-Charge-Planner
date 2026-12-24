'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QUESTIONS, register, useSession } from '../../../lib/auth';
import { PasswordField } from '../../../components/AuthForm';
import { ErrorBox, Spinner } from '../../../components/ui';

export default function Register() {
  const router = useRouter(), s = useSession();
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [q, setQ] = useState(QUESTIONS[0]), [a, setA] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (s) router.replace('/dashboard'); }, [s, router]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (pw !== pw2) { setErr('The two passwords do not match.'); return; }
    setBusy(true); const r = await register(name, email, pw, q, a); setBusy(false);
    if (!r.ok) setErr(r.error); else router.replace('/dashboard');
  };
  return (
    <form onSubmit={submit} className="stack" noValidate>
      <h1>Create your account</h1><p className="sub">Save trips and get your own dashboard.</p>
      {err && <ErrorBox>{err}</ErrorBox>}
      <div className="field"><label htmlFor="nm">Full name</label><input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={24} required /></div>
      <div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></div>
      <PasswordField label="Password (8+ chars, letters and numbers)" value={pw} onChange={setPw} autoComplete="new-password" strength />
      <PasswordField label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
      <div className="field"><label htmlFor="sq">Security question (for password reset)</label><select id="sq" className="select" value={q} onChange={(e) => setQ(e.target.value)}>{QUESTIONS.map((x) => <option key={x}>{x}</option>)}</select></div>
      <div className="field"><label htmlFor="sa">Your answer</label><input id="sa" className="input" value={a} onChange={(e) => setA(e.target.value)} autoComplete="off" required /></div>
      <button className="btn block" type="submit" disabled={busy}>{busy ? <><Spinner /> Creating…</> : 'Create account'}</button>
      <p className="authswitch">Already registered? <Link href="/login">Sign in</Link></p>
    </form>
  );
}
