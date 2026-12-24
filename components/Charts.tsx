'use client';
import { useId, useState } from 'react';
import { niceMax, smoothPath } from '../lib/charts';

/** Glowing sparkline with soft area fill. `values` may be all zero (draws a flat dashed baseline). */
export function Spark({ values, color }: { values: number[]; color: string }) {
  const id = useId().replace(/:/g, '');
  const W = 300, H = 62, pad = 8;
  const max = Math.max(...values, 0), min = Math.min(...values, 0);
  const flat = max === min;
  const pts = values.map((v, i) => ({ x: (i / Math.max(1, values.length - 1)) * W, y: flat ? H - 14 : H - pad - ((v - min) / (max - min)) * (H - pad * 2 - 6) }));
  const d = smoothPath(pts);
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={`sg${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {pts.length > 1 && <path d={`${d} L${W} ${H} L0 ${H}Z`} fill={`url(#sg${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeDasharray={flat ? '4 6' : undefined} style={{ filter: `drop-shadow(0 0 5px ${color})` }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Area line chart with grid, axis labels, glowing points and hover tooltip. */
export function LineChart({ labels, values, color = '#22d3ee', format = (n: number) => String(n), unit = '' }: { labels: string[]; values: number[]; color?: string; format?: (n: number) => string; unit?: string }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 270, L = 44, R = 22, T = 18, B = 38;
  const { max, step } = niceMax(Math.max(...values, 0));
  const x = (i: number) => L + (i / Math.max(1, values.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const pts = values.map((v, i) => ({ x: x(i), y: y(v) }));
  const d = smoothPath(pts);
  const ticks: number[] = []; for (let v = 0; v <= max + 1e-9; v += step) ticks.push(v);
  return (
    <svg className="linechart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trip statistics chart">
      <defs>
        <linearGradient id={`la${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".38" /><stop offset="1" stopColor={color} stopOpacity=".02" /></linearGradient>
        <style>{`.lc-draw{stroke-dasharray:1200;stroke-dashoffset:1200;animation:lcdraw 1.3s .1s ease-out forwards}@keyframes lcdraw{to{stroke-dashoffset:0}}@media (prefers-reduced-motion:reduce){.lc-draw{animation:none;stroke-dashoffset:0}}`}</style>
      </defs>
      {ticks.map((t) => (
        <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.1)" /><text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize="13" fill="#9db0de">{t % 1 ? t.toFixed(1) : t}</text></g>
      ))}
      {labels.map((l, i) => <text key={l + i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="13" fill="#9db0de">{l}</text>)}
      <path d={`${d} L${x(values.length - 1)} ${y(0)} L${x(0)} ${y(0)}Z`} fill={`url(#la${id})`} />
      <path className="lc-draw" d={d} fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 7px ${color})` }} />
      {values.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r={hover === i ? 8 : 5.5} fill="#0e1b4d" stroke="#fff" strokeWidth="2.4" style={{ transition: 'r .15s', filter: `drop-shadow(0 0 6px ${color})` }} />
          <rect x={x(i) - (W - L - R) / Math.max(1, values.length - 1) / 2} y={T} width={(W - L - R) / Math.max(1, values.length - 1)} height={H - T - B} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
        </g>
      ))}
      {hover !== null && (() => {
        const tx = Math.min(Math.max(x(hover), L + 52), W - R - 52), ty = Math.max(y(values[hover]) - 54, 4);
        return <g pointerEvents="none"><rect x={tx - 52} y={ty} width="104" height="40" rx="10" fill="rgba(8,14,46,.95)" stroke="rgba(255,255,255,.25)" /><text x={tx} y={ty + 17} textAnchor="middle" fontSize="12" fill="#9db0de">{labels[hover]}</text><text x={tx} y={ty + 33} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">{format(values[hover])}{unit}</text></g>;
      })()}
    </svg>
  );
}
