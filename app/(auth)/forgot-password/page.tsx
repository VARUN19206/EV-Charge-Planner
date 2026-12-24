'use client';
import { useState } from 'react';
import Link from 'next/link';
import { questionFor, resetPassword, validEmail } from '../../../lib/auth';
import { PasswordField } from '../../../components/AuthForm';
import { ErrorBox, Notice, Spinner } from '../../../components/ui';

export default function Forgot() {
  const [step, setStep] = useState<1 | 2 | 3>(1), [email, setEmail] = useState(''), [q, setQ] = useState(''), [a, setA] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const next = (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!validEmail(email)) { setErr('Enter a valid email address.'); return; }
    const found = questionFor(email);
    if (!found) { setErr('No account with this email was found in this browser. Accounts are stored per browser — use the browser where you registered, or create a new account.'); return; }
    setQ(found); setStep(2);
  };
  const reset = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (pw !== pw2) { setErr('The two passwords do not match.'); return; }
    setBusy(true); const r = await resetPassword(email, a, pw); setBusy(false);
    if (!r.ok) setErr(r.error); else setStep(3);
  };
  if (step === 3) return <div className="stack"><h1>Password updated</h1><Notice>Your password was changed. You can sign in with the new one now.</Notice><Link className="btn block" href="/login">Back to sign in</Link></div>;
  return (
    <form onSubmit={step === 1 ? next : reset} className="stack" noValidate>
      <h1>Reset your password</h1>
      <p className="sub">{step === 1 ? 'Enter your account email. We will ask your security question (no email is sent, since this app has no mail server).' : 'Answer your security question and choose a new password.'}</p>
      {err && <ErrorBox>{err}</ErrorBox>}
      {step === 1 ? (
        <><div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></div>
          <button className="btn block" type="submit">Continue</button></>
      ) : (
        <><div className="field"><label htmlFor="sa">{q}</label><input id="sa" className="input" value={a} onChange={(e) => setA(e.target.value)} autoComplete="off" required /></div>
          <PasswordField label="New password" value={pw} onChange={setPw} autoComplete="new-password" strength />
          <PasswordField label="Confirm new password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          <button className="btn block" type="submit" disabled={busy}>{busy ? <><Spinner /> Saving…</> : 'Reset password'}</button></>
      )}
      <p className="authswitch"><Link href="/login">← Back to sign in</Link></p>
    </form>
  );
}
