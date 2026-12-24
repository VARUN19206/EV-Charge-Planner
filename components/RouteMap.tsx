'use client';
// Interactive SVG map: drag to pan, Ctrl+scroll / buttons / double-click to zoom, hover for details, click to select.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EDGES, NODES, STATIONS, getNode, placeLabel } from '../lib/data';
import type { Leg } from '../lib/ucs';
import { FitIcon, MinusIcon, PlusIcon } from './Icons';

const S = 90, PAD = 30, ASPECT = 7 / 6;
const lats = NODES.map((n) => n.lat), lons = NODES.map((n) => n.lon);
const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
const cosLat = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
const POS = new Map(NODES.map((n) => [n.id, { x: PAD + (n.lon - minLon) * cosLat * S, y: PAD + (maxLat - n.lat) * S }]));
const WORLD_W = PAD * 2 + (maxLon - minLon) * cosLat * S, WORLD_H = PAD * 2 + (maxLat - minLat) * S;
const STATION_COUNT = new Map<string, { avail: number; total: number }>();
for (const s of STATIONS) {
  const c = STATION_COUNT.get(s.node) ?? { avail: 0, total: 0 };
  c.total++; if (s.status === 'available') c.avail++;
  STATION_COUNT.set(s.node, c);
}
const COLORS = ['#4ade80', '#5aa2ff', '#c084fc', '#fbbf24', '#fb7185', '#22d3ee'];

export interface MapPath { path: string[]; color?: string; label?: string; dashed?: boolean }
export interface MapStop { node: string; label?: string; title?: string }
interface Props {
  paths?: MapPath[]; path?: string[]; legs?: Leg[]; stops?: MapStop[]; from?: string; to?: string;
  showStations?: boolean; selectedNode?: string | null; focusNode?: string | null; onSelectNode?: (id: string) => void;
  nodeNote?: (id: string) => string | undefined; labels?: 'auto' | 'all' | 'none'; height?: number; fitNodes?: string[]; compact?: boolean;
}
interface View { cx: number; cy: number; w: number }

function fitView(ids: string[]): View {
  const pts = ids.map((i) => POS.get(i)).filter(Boolean) as { x: number; y: number }[];
  if (!pts.length) return { cx: WORLD_W / 2, cy: WORLD_H / 2, w: Math.max(WORLD_W, WORLD_H * ASPECT) * 1.02 };
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  return { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, w: Math.max(bw * 1.3, bh * 1.3 * ASPECT, 190) };
}

export default function RouteMap({ paths, path, legs, stops = [], from, to, showStations = false, selectedNode = null, focusNode = null, onSelectNode, nodeNote, labels = 'auto', height = 460, fitNodes, compact = false }: Props) {
  const all: MapPath[] = useMemo(() => paths ?? (path && path.length ? [{ path }] : []), [paths, path]);
  const primary = all[0]?.path ?? [];
  const fitIds = fitNodes ?? all.flatMap((p) => p.path);
  const fitKey = fitIds.join(',') || 'world';
  const [view, setView] = useState<View>(() => fitView(fitIds));
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [px, setPx] = useState(560);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);

  useEffect(() => { setView(fitView(fitIds)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [fitKey]);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setPx(el.clientWidth || 560)); ro.observe(el); setPx(el.clientWidth || 560);
    return () => ro.disconnect();
  }, []);

  const h = view.w / ASPECT;
  const pxPerUnit = px / view.w;
  const u = (n: number) => n / pxPerUnit; // screen px -> map units

  const zoomAt = useCallback((factor: number, fx = 0.5, fy = 0.5) => {
    setView((v) => {
      const w = Math.min(Math.max(v.w * factor, 110), Math.max(WORLD_W, WORLD_H * ASPECT) * 1.1);
      const vh = v.w / ASPECT, nh = w / ASPECT;
      const wx = v.cx - v.w / 2 + fx * v.w, wy = v.cy - vh / 2 + fy * vh;
      return { w, cx: wx - fx * w + w / 2, cy: wy - fy * nh + nh / 2 };
    });
  }, []);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return; // let the page scroll normally
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY > 0 ? 1.2 : 1 / 1.2, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.moved) setView({ w: view.w, cx: d.cx - dx / pxPerUnit, cy: d.cy - dy / pxPerUnit });
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };

  const pathEdgeSet = useMemo(() => { const s = new Set<string>(); for (const p of all) for (let i = 1; i < p.path.length; i++) s.add([p.path[i - 1], p.path[i]].sort().join('|')); return s; }, [all]);
  const onPath = useMemo(() => new Set(all.flatMap((p) => p.path)), [all]);
  const stopIdx = new Map(stops.map((s, i) => [s.node, i + 1]));
  const hoverId = hover?.id;

  const d = (ids: string[]) => ids.map((id, i) => { const p = POS.get(id)!; return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(' ');
  const showLabel = (id: string, kind: string) => {
    if (labels === 'none') return id === hoverId || id === selectedNode;
    if (labels === 'all') return true;
    if (onPath.has(id) || id === from || id === to || id === selectedNode || id === focusNode || id === hoverId) return true;
    if (pxPerUnit > 4.2) return true;
    if (pxPerUnit > 2.1) return kind !== 'hub' && kind !== 'town';
    if (pxPerUnit > 1.25) return kind === 'district' || kind === 'city';
    return false;
  };
  const vb = `${view.cx - view.w / 2} ${view.cy - h / 2} ${view.w} ${h}`;
  const legOf = (a: string, b: string) => legs?.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));

  return (
    <div className="mapbox" ref={wrap} style={{ position: 'relative', height: compact ? 260 : height }}>
      <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Interactive route map"
        style={{ width: '100%', height: '100%', cursor: drag.current?.moved ? 'grabbing' : 'grab', touchAction: 'none', display: 'block' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onDoubleClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); zoomAt(0.6, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }}>
        <defs>
          <linearGradient id="landg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#101a46" /><stop offset="1" stopColor="#162258" /></linearGradient>
        </defs>
        <rect x={-2000} y={-2000} width={6000} height={6000} fill="url(#landg)" />
        {/* all roads */}
        {EDGES.map((e) => {
          const a = POS.get(e.a)!, b = POS.get(e.b)!;
          if (pathEdgeSet.has([e.a, e.b].sort().join('|'))) return null;
          return <line key={e.a + e.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.road === 'Expressway' ? '#4a5da0' : '#33427f'} strokeWidth={u(e.road === 'Expressway' ? 2.4 : 1.6)} />;
        })}
        {/* journey paths (alternatives first, primary on top) */}
        {[...all].reverse().map((p, ri) => {
          const idx = all.length - 1 - ri, color = p.color ?? COLORS[idx % COLORS.length];
          return p.path.length > 1 ? (
            <g key={idx}>
              <path d={d(p.path)} fill="none" stroke="#0b1330" strokeWidth={u(idx === 0 ? 8 : 6)} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
              <path d={d(p.path)} fill="none" stroke={color} strokeWidth={u(idx === 0 ? 4.5 : 3.2)} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={p.dashed ? `${u(8)} ${u(6)}` : undefined} />
            </g>
          ) : null;
        })}
        {/* hover/tooltips for primary legs */}
        {primary.slice(1).map((id, i) => {
          const a = POS.get(primary[i])!, b = POS.get(id)!, lg = legOf(primary[i], id);
          return <line key={'h' + i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={u(14)}>
            {lg && <title>{`${getNode(lg.from)?.name} → ${getNode(lg.to)?.name}: ${lg.km} km · ${Math.round(lg.minutes)} min · ${lg.road} · battery ${Math.round(lg.socBeforePct)}% → ${Math.round(lg.socAfterPct)}%`}</title>}
          </line>;
        })}
        {/* nodes */}
        {NODES.map((n) => {
          const p = POS.get(n.id)!;
          const isStop = stopIdx.has(n.id), isFrom = n.id === from, isTo = n.id === to, sel = n.id === selectedNode || n.id === focusNode;
          const cnt = STATION_COUNT.get(n.id);
          const inPath = onPath.has(n.id);
          const lbl = showLabel(n.id, n.kind);
          const baseR = n.kind === 'district' || n.kind === 'city' ? 4.4 : n.kind === 'town' ? 3.4 : 2.8;
          return (
            <g key={n.id} style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSelectNode?.(n.id)}
              onPointerEnter={(e) => { const r = wrap.current!.getBoundingClientRect(); setHover({ id: n.id, x: e.clientX - r.left, y: e.clientY - r.top }); }}
              onPointerMove={(e) => { const r = wrap.current!.getBoundingClientRect(); setHover({ id: n.id, x: e.clientX - r.left, y: e.clientY - r.top }); }}
              onPointerLeave={() => setHover(null)}>
              <circle cx={p.x} cy={p.y} r={u(16)} fill="transparent" />
              {showStations && cnt && !isStop && (
                <g>
                  <circle cx={p.x} cy={p.y} r={u(sel ? 11 : 8.5)} fill={sel ? '#1f63e6' : cnt.avail ? '#16a34a' : '#94a3b8'} stroke="#fff" strokeWidth={u(2)} />
                  <path d={`M${p.x + u(0.8)} ${p.y - u(4.5)} l${-u(3.2)} ${u(5.4)} h${u(2.6)} l${-u(0.8)} ${u(4)} ${u(3.4)} ${-u(5.6)} h${-u(2.6)} z`} fill="#fff" />
                </g>
              )}
              {isStop ? (
                <g>
                  <circle cx={p.x} cy={p.y} r={u(11)} fill="#16a34a" stroke="#0b1330" strokeWidth={u(2.6)} />
                  <text x={p.x} y={p.y + u(4)} textAnchor="middle" fontSize={u(12)} fontWeight={800} fill="#fff">{stopIdx.get(n.id)}</text>
                </g>
              ) : isFrom ? (
                <circle cx={p.x} cy={p.y} r={u(8.5)} fill="#4f8cff" stroke="#0b1330" strokeWidth={u(3)} />
              ) : isTo ? (
                <g><circle cx={p.x} cy={p.y} r={u(9.5)} fill="#e5484d" stroke="#fff" strokeWidth={u(3)} /><circle cx={p.x} cy={p.y} r={u(3)} fill="#fff" /></g>
              ) : !showStations || !cnt ? (
                <circle cx={p.x} cy={p.y} r={u(inPath ? baseR + 1.2 : baseR)} fill={inPath ? '#5aa2ff' : sel ? '#22d3ee' : '#6f85c4'} stroke="#0b1330" strokeWidth={u(1.6)} />
              ) : null}
              {sel && <circle cx={p.x} cy={p.y} r={u(15)} fill="none" stroke="#1f63e6" strokeWidth={u(2)} strokeDasharray={`${u(4)} ${u(3)}`} />}
              {lbl && (
                <text x={p.x} y={p.y - u(isStop ? 16 : 11)} textAnchor="middle" fontSize={u(11.5)} fontWeight={700} fill="#e8eeff" stroke="#0b1330" strokeWidth={u(3.4)} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{n.name}</text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="mapctl">
        <button type="button" onClick={() => zoomAt(1 / 1.35)} aria-label="Zoom in"><PlusIcon /></button>
        <button type="button" onClick={() => zoomAt(1.35)} aria-label="Zoom out"><MinusIcon /></button>
        <button type="button" onClick={() => setView(fitView(fitIds))} aria-label="Fit to route"><FitIcon /></button>
      </div>
      {!compact && <div className="maphint">Drag to pan · double-click or +/− to zoom · Ctrl+scroll</div>}

      {hover && (() => {
        const n = getNode(hover.id)!, cnt = STATION_COUNT.get(hover.id), note = nodeNote?.(hover.id);
        return (
          <div className="maptip" style={{ left: Math.min(hover.x + 14, px - 210), top: Math.max(hover.y - 12, 4) }}>
            <b>{placeLabel(n)}</b>
            <span>{n.state}{n.kind === 'hub' ? ' · highway stop' : ''}</span>
            <span>{cnt ? `${cnt.avail}/${cnt.total} chargers available` : 'No chargers'}</span>
            {note && <span style={{ color: '#1f63e6', fontWeight: 600 }}>{note}</span>}
          </div>
        );
      })()}
    </div>
  );
}

export function MapLegend({ items }: { items?: { color: string; label: string }[] }) {
  const list = items ?? [{ color: '#1f63e6', label: 'Start / route' }, { color: '#16a34a', label: 'Charging stop (numbered)' }, { color: '#e5484d', label: 'Destination' }];
  return <div className="legend">{list.map((i) => <span key={i.label}><i style={{ background: i.color }} />{i.label}</span>)}</div>;
}
export const PATH_COLORS = COLORS;
