'use client';
import { NODES, STATE_ORDER, placeLabel } from '../lib/data';

const groups = (() => {
  const g: { label: string; items: typeof NODES }[] = [
    { label: 'Karnataka – 31 districts', items: NODES.filter((n) => n.kind === 'district').sort((a, b) => a.name.localeCompare(b.name)) },
    { label: 'Karnataka – towns & highway stops', items: NODES.filter((n) => n.state === 'Karnataka' && n.kind !== 'district').sort((a, b) => a.name.localeCompare(b.name)) },
  ];
  for (const st of STATE_ORDER.filter((s) => s !== 'Karnataka')) g.push({ label: st, items: NODES.filter((n) => n.state === st).sort((a, b) => a.name.localeCompare(b.name)) });
  return g;
})();

export default function PlaceSelect({ value, onChange, id, label, exclude }: { value: string; onChange: (v: string) => void; id: string; label: string; exclude?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((n) => <option key={n.id} value={n.id} disabled={n.id === exclude}>{placeLabel(n)}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
