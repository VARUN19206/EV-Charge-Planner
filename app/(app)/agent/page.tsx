'use client';
import { useState } from 'react';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { SendIcon } from '../../../components/Icons';
import type { AgentRun, AgentStep } from '../../../lib/agent';
import { getNode } from '../../../lib/data';
import { MODE_LABEL, fmtMin, inr } from '../../../lib/format';
import type { Mode } from '../../../lib/ucs';

const EXAMPLES = [
  'Plan the cheapest trip from Bengaluru to Mysuru in a Nexon EV with 40% battery',
  'Fastest way from Bangalore to Hassan, XUV400, 60% charge',
  'I have a Tiago EV at 30%. Eco-friendly route Mysore to Tumakuru?',
  'Go from Kanakapura to Chamarajanagar with 50% battery',
];
const KIND = {
  perceive: ['Perceive', '#1f63e6'], think: ['Think', '#7c3aed'], tool: ['Act', '#d97706'], observe: ['Observe', '#0e9f6e'], answer: ['Answer', '#16a34a'],
} as const;

const j = (x: unknown) => JSON.stringify(x, null, 1);

export default function AgentPage() {
  const [q, setQ] = useState(EXAMPLES[0]);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ask = async (text = q) => {
    if (!text.trim()) return;
    setLoading(true); setError(''); setRun(null);
    try {
      const r = await fetch('/api/agent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: text }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Request failed');
      setRun(d);
    } catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    setLoading(false);
  };

  const plan = run?.plan;
  return (
    <>
      <h1 className="page-title">AI Trip Agent</h1>
      <p className="page-sub">Describe your trip in plain English. The agent calls the UCS planner as a tool, compares options and explains its choice.</p>

      <div className="card">
        <textarea className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Cheapest trip from Bengaluru to Mysuru in a Nexon EV with 40% battery"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(); }} />
        <div className="row" style={{ marginTop: 12, justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="chips" style={{ margin: 0, flex: 1 }}>{EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => { setQ(e); ask(e); }}>{e.length > 46 ? e.slice(0, 44) + '…' : e}</button>)}</div>
          <button className="btn" onClick={() => ask()} disabled={loading}>{loading ? <span className="spinner" /> : <SendIcon style={{ width: 16, height: 16 }} />}Ask agent</button>
        </div>
      </div>

      {error && <div className="err mt">{error}</div>}

      {run && (
        <div className="grid2 mt" style={{ gridTemplateColumns: 'minmax(300px, 1fr) minmax(320px, 1.1fr)', alignItems: 'start' }}>
          <div className="card">
            <div className="head"><h3>Agent reasoning</h3><span className={`pill ${run.engine === 'rule-based' ? 'blue' : 'purple'}`}>{run.engine === 'gemini' ? 'Gemini function-calling' : run.engine === 'claude' ? 'Claude tool-use' : 'Rule-based engine'}</span></div>
            {run.note && <div className="err" style={{ marginBottom: 12 }}>{run.note}</div>}
            <div className="tl">
              {run.steps.map((s: AgentStep, i) => {
                const [label, color] = KIND[s.kind];
                return (
                  <div className="s" key={i}>
                    <span className="dot" style={{ background: color }}>{i + 1}</span>
                    <div className="body"><b>{label}: {s.title}</b>
                      {s.tool && <div className="hint mono">{s.tool}({JSON.stringify(s.input)})</div>}
                      {s.detail && s.kind !== 'answer' && <pre>{s.detail}</pre>}
                      {s.output !== undefined && <pre>{j(s.output)}</pre>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card"><div className="head"><h3>Recommendation</h3></div><div className="answer">{run.answer}</div></div>
            {plan?.ok && (
              <div className="card">
                <div className="head"><h3>{getNode(plan.from!)?.name} → {getNode(plan.to!)?.name}</h3><span className="pill green">{MODE_LABEL[plan.mode]}</span></div>
                <RouteMap path={plan.path} stopNodes={plan.stops.map((s) => s.node)} from={plan.from} to={plan.to} />
                <MapLegend />
                {run.alternatives && (
                  <div className="tablewrap" style={{ marginTop: 12 }}>
                    <table className="t"><thead><tr><th>Mode</th><th>Cost</th><th>Time</th><th>Stops</th><th>UCS states</th></tr></thead>
                      <tbody>{(['cheapest', 'fastest', 'eco'] as Mode[]).map((m) => { const a = run.alternatives![m]; return a.ok ? (
                        <tr key={m}><td><b>{MODE_LABEL[m]}</b></td><td>{inr(a.totals.chargingCost)}</td><td>{fmtMin(a.totals.totalMin)}</td><td>{a.stops.length}</td><td className="mono">{a.stats.expanded}</td></tr>) : <tr key={m}><td>{MODE_LABEL[m]}</td><td colSpan={4}>infeasible</td></tr>; })}</tbody></table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {!run && !loading && <p className="hint mt">Tip: without an API key the agent uses a built-in rule-based brain. Set <span className="mono">GEMINI_API_KEY</span> in Vercel to let a Gemini model drive the same tools.</p>}
    </>
  );
}
