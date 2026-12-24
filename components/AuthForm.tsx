'use client';
import { useId, useState } from 'react';
export function PasswordField({ label, value, onChange, autoComplete, strength }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; strength?: boolean }) {
  const id = useId(), [show, setShow] = useState(false);
  const st = strength ? ((): number => { let s = 0; if (value.length >= 8) s++; if (/[A-Z]/.test(value) && /[a-z]/.test(value)) s++; if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) s++; return s; })() : 0;
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <div className="pwrap"><input id={id} className="input" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required />
        <button type="button" className="pshow" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button></div>
      {strength && value && <div className="meter" aria-label="Password strength"><i className={`s${st}`} /><span>{['Weak', 'Okay', 'Good', 'Strong'][st]}</span></div>}
    </div>
  );
}
