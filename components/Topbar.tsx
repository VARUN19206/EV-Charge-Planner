'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnline } from '../lib/storage';
import { logout, useSession } from '../lib/auth';

export default function Topbar() {
  const online = useOnline(), s = useSession(), router = useRouter(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, []);
  const name = s?.name ?? '';
  return (
    <div className="topbar-r" ref={ref}>
      <span className={`online ${online ? '' : 'off'}`} role="status"><i />{online ? 'Online' : 'Offline'}</span>
      <button type="button" className="avatarbtn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`}><span className="avatar">{name[0]?.toUpperCase()}</span></button>
      {open && (
        <div className="usermenu" role="menu">
          <div className="um-head"><b>{name}</b><span>{s?.email}</span></div>
          <button type="button" role="menuitem" onClick={() => { logout(); router.replace('/login'); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}
