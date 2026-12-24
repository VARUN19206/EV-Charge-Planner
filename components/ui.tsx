import type { ReactNode } from 'react';
import { InfoIcon, WarnIcon } from './Icons';

export function Spinner({ dark = false }: { dark?: boolean }) {
  return <span className="spinner" style={dark ? { borderColor: 'rgba(31,99,230,.25)', borderTopColor: '#1f63e6' } : undefined} aria-label="Loading" />;
}
export function Loading({ text = 'Loading…' }: { text?: string }) {
  return <div className="empty"><Spinner dark /><p>{text}</p></div>;
}
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-ic">{icon}</div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
export function ErrorBox({ children, title }: { children: ReactNode; title?: string }) {
  return <div className="err" role="alert"><WarnIcon style={{ width: 18, height: 18, flex: 'none' }} /><div>{title && <b style={{ display: 'block', marginBottom: 2 }}>{title}</b>}{children}</div></div>;
}
export function Notice({ children, tone = 'amber' }: { children: ReactNode; tone?: 'amber' | 'blue' }) {
  return <div className={`notice ${tone}`}><InfoIcon style={{ width: 18, height: 18, flex: 'none' }} /><div>{children}</div></div>;
}
export const SampleBadge = () => <span className="pill amber" title="Illustrative data - no live charger API is connected">Sample data</span>;
