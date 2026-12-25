'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { NODES, PLACE_ALIASES, STATE_ORDER, getNode, placeLabel, type PlaceNode } from '../lib/data';

const low = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const ALIASES = new Map<string, string[]>();
for (const [alias, id] of Object.entries(PLACE_ALIASES)) ALIASES.set(id, [...(ALIASES.get(id) ?? []), low(alias)]);
const ORDER = (() => {
  const rank = (n: PlaceNode) => (n.kind === 'district' ? 0 : n.state === 'Karnataka' ? 1 : 2 + Math.max(0, STATE_ORDER.indexOf(n.state)));
  return [...NODES].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
})();

/** 3 = name starts with query, 2 = a word in the name starts with it, 1 = alias/district starts with it, 0 = contains it */
function score(n: PlaceNode, q: string): number {
  const name = low(n.name);
  if (name.startsWith(q)) return 3;
  if (name.split(' ').some((w) => w.startsWith(q))) return 2;
  if ((ALIASES.get(n.id) ?? []).some((a) => a.startsWith(q)) || low(n.district ?? '').startsWith(q)) return 1;
  if (name.includes(q)) return 0;
  return -1;
}

export default function PlaceSelect({ value, onChange, id, label, exclude }: { value: string; onChange: (v: string) => void; id: string; label: string; exclude?: string }) {
  const node = getNode(value), uid = useId(), listId = `${uid}-list`;
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [hi, setHi] = useState(0), [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null);

  const items = useMemo(() => {
    const query = low(typing ? q : '');
    if (!query) return ORDER;
    return ORDER.map((n) => ({ n, s: score(n, query) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s || a.n.name.localeCompare(b.n.name)).map((x) => x.n);
  }, [q, typing]);

  useEffect(() => { setHi(0); }, [q, open]);
  useEffect(() => { list.current?.querySelector('[data-hi="1"]')?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) { setOpen(false); setTyping(false); } };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);

  const pick = (n: PlaceNode) => { if (n.id === exclude) return; onChange(n.id); setOpen(false); setTyping(false); setQ(''); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (items[hi]) pick(items[hi]); }
    else if (e.key === 'Escape') { setOpen(false); setTyping(false); setQ(''); }
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="combo" ref={box}>
        <input id={id} className="input" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off" placeholder="Type to search, e.g. “s”…"
          value={typing ? q : node ? placeLabel(node) : ''}
          onFocus={(e) => { setOpen(true); e.currentTarget.select(); }}
          onChange={(e) => { setTyping(true); setQ(e.target.value); setOpen(true); }} onKeyDown={key} />
        <button type="button" className="combo-btn" tabIndex={-1} aria-label={`Show all places for ${label}`} onClick={() => { setOpen((o) => !o); setTyping(false); setQ(''); }}>▾</button>
        {open && (
          <ul className="combo-list" id={listId} role="listbox" ref={list}>
            {items.length === 0 && <li className="combo-empty">No place matches “{q}”. Try another spelling.</li>}
            {items.map((n, i) => (
              <li key={n.id} role="option" aria-selected={n.id === value} aria-disabled={n.id === exclude} data-hi={i === hi ? 1 : 0}
                className={`${i === hi ? 'hi' : ''} ${n.id === value ? 'sel' : ''} ${n.id === exclude ? 'dis' : ''}`}
                onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(n); }}>
                <span>{placeLabel(n)}</span><em>{n.kind === 'district' ? 'District' : n.state}</em>
              </li>))}
          </ul>
        )}
      </div>
    </div>
  );
}
