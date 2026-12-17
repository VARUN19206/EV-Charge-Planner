import { NODES, EDGES, STATIONS, getNode } from '../lib/data';

const W = 640, H = 440, PAD = 40;
const lats = NODES.map((n) => n.lat), lons = NODES.map((n) => n.lon);
const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
const pos = (id: string) => {
  const n = getNode(id)!;
  return { x: PAD + ((n.lon - minLon) / (maxLon - minLon)) * (W - 2 * PAD), y: PAD + ((maxLat - n.lat) / (maxLat - minLat)) * (H - 2 * PAD) };
};

interface Props {
  path?: string[]; stopNodes?: string[]; showStations?: boolean; selectedNode?: string | null;
  from?: string; to?: string; onPick?: (nodeId: string) => void; labels?: 'all' | 'route' | 'none';
}

export default function RouteMap({ path = [], stopNodes = [], showStations = false, selectedNode = null, from, to, onPick, labels = 'route' }: Props) {
  const onPath = new Set(path);
  const pathEdges = new Set<string>();
  for (let i = 1; i < path.length; i++) pathEdges.add([path[i - 1], path[i]].sort().join('|'));
  const stationNodes = new Set(STATIONS.map((s) => s.node));
  const routeD = path.map((id, i) => { const p = pos(id); return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(' ');

  return (
    <div className="mapbox">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Route map">
        <defs>
          <linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef3e4" /><stop offset="1" stopColor="#e3ecd8" /></linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#land)" />
        {/* decorative terrain blobs */}
        <ellipse cx="120" cy="360" rx="130" ry="60" fill="#dfeacf" opacity=".7" />
        <ellipse cx="520" cy="90" rx="140" ry="55" fill="#d9e8ee" opacity=".7" />
        {EDGES.map((e) => {
          const a = pos(e.a), b = pos(e.b);
          const hit = pathEdges.has([e.a, e.b].sort().join('|'));
          return <line key={e.a + e.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hit ? 'none' : '#c4cfe4'} strokeWidth={2} strokeDasharray={hit ? undefined : '1 0'} />;
        })}
        {path.length > 1 && <>
          <path d={routeD} fill="none" stroke="#fff" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
          <path d={routeD} fill="none" stroke="#1f63e6" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        </>}
        {NODES.map((n) => {
          const p = pos(n.id);
          const isStop = stopNodes.includes(n.id), isFrom = n.id === from, isTo = n.id === to;
          const sel = selectedNode === n.id;
          const showLabel = labels === 'all' || (labels === 'route' && (onPath.has(n.id) || isFrom || isTo)) || sel;
          return (
            <g key={n.id} style={{ cursor: onPick ? 'pointer' : 'default' }} onClick={() => onPick?.(n.id)}>
              {showStations && stationNodes.has(n.id) && (
                <g>
                  <circle cx={p.x} cy={p.y} r={sel ? 15 : 11} fill={sel ? '#1f63e6' : '#16a34a'} stroke="#fff" strokeWidth={2.5} />
                  <path d={`M${p.x + 1} ${p.y - 6} l-4 7 h3 l-1 5 4-7 h-3 z`} fill="#fff" />
                </g>
              )}
              {!showStations && (
                isStop ? (
                  <g>
                    <circle cx={p.x} cy={p.y} r={13} fill="#16a34a" stroke="#fff" strokeWidth={3} />
                    <path d={`M${p.x + 1} ${p.y - 6} l-4 7 h3 l-1 5 4-7 h-3 z`} fill="#fff" />
                  </g>
                ) : isFrom ? (
                  <circle cx={p.x} cy={p.y} r={10} fill="#1f63e6" stroke="#fff" strokeWidth={3.5} />
                ) : isTo ? (
                  <g><circle cx={p.x} cy={p.y} r={11} fill="#e5484d" stroke="#fff" strokeWidth={3.5} /><circle cx={p.x} cy={p.y} r={3.5} fill="#fff" /></g>
                ) : (
                  <circle cx={p.x} cy={p.y} r={onPath.has(n.id) ? 5 : 4} fill={onPath.has(n.id) ? '#1f63e6' : '#8fa0c4'} stroke="#fff" strokeWidth={2} />
                )
              )}
              {showLabel && (
                <text x={p.x} y={p.y - (showStations ? 19 : 17)} textAnchor="middle" fontSize={13} fontWeight={700} fill="#0f1b3d" stroke="#fff" strokeWidth={4} paintOrder="stroke">{n.name}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MapLegend({ stations }: { stations?: boolean }) {
  return (
    <div className="legend">
      {stations ? (
        <><span><i style={{ background: '#16a34a' }} />Charging location</span><span><i style={{ background: '#1f63e6' }} />Selected</span></>
      ) : (
        <><span><i style={{ background: '#1f63e6' }} />Start / route</span><span><i style={{ background: '#16a34a' }} />Charging stop</span><span><i style={{ background: '#e5484d' }} />Destination</span></>
      )}
    </div>
  );
}
