'use client';
import { useEffect, useRef, useState } from 'react';
import type { AgentRun, Slots, StationRow, HistoryMsg } from '../../../lib/agent';
import { getNode, getVehicle } from '../../../lib/data';
import { MODE_SHORT, inr, fmtMin } from '../../../lib/format';
import { postJSON } from '../../../lib/client';
import { bumpStat, useBlocked } from '../../../lib/storage';
import RouteMap, { MapLegend } from '../../../components/RouteMap';
import { CompareTable } from '../../../components/ModeCards';
import { BotIcon, SendIcon } from '../../../components/Icons';
import { ErrorBox, SampleBadge } from '../../../components/ui';

interface Msg { role: 'user' | 'bot'; text: string; run?: AgentRun }

const EXAMPLES = [
  'Find the cheapest route from Bengaluru to Mysuru',
  'I have 30% battery. Can I reach my destination?',
  'Find charging stations along my journey',
  'Compare the cheapest and fastest routes',
  'Which charging station is more economical?',
  'Explain why this route is recommended',
];
const STARTERS = ['Cheapest route from Bengaluru to Mysuru with a Nexon at 40%', 'Can a Tiago at 30% reach Hassan from Bengaluru?', 'Stations near Madikeri', 'What EVs do you know?'];

function Stations({ rows }: { rows: StationRow[] }) {
  return (
    <div className="tablewrap" style={{ marginTop: 10 }}>
      <table className="t"><thead><tr><th>Station</th><th>Place</th><th>₹/kWh</th><th>kW</th><th>Fee</th>{rows.some((r) => r.totalCost !== undefined) && <th>Cost</th>}<th>Status</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td><b>{r.usedInPlan ? '★ ' : ''}{r.name}</b></td><td>{r.place}</td><td>{r.pricePerKwh}</td><td>{r.kw}</td><td>{r.sessionFee ? `₹${r.sessionFee}` : '–'}</td>
            {rows.some((x) => x.totalCost !== undefined) && <td>{r.totalCost !== undefined ? inr(r.totalCost) : ''}</td>}
            <td><span className={`pill ${r.status === 'available' ? 'green' : 'red'}`}>{r.status}</span></td></tr>))}
        </tbody></table>
    </div>
  );
}

function RunView({ run, onReply }: { run: AgentRun; onReply: (t: string) => void }) {
  const plan = run.plan;
  return (
    <>
      <div className="answer">{run.answer}</div>
      {run.note && <div className="hint" style={{ marginTop: 8 }}>{run.note}</div>}
      {plan?.ok && (
        <div style={{ marginTop: 12 }}>
          <RouteMap path={plan.path} legs={plan.legs} stops={plan.stops.map((s) => ({ node: s.node }))} from={plan.from} to={plan.to} showStations compact />
          <MapLegend />
          <div className="kv" style={{ marginTop: 10 }}>
            <div><span>Distance</span><b>{plan.totals.distanceKm} km</b></div><div><span>Time</span><b style={{ fontSize: 15 }}>{fmtMin(plan.totals.totalMin)}</b></div>
            <div><span>Charging cost</span><b>{inr(plan.totals.chargingCost)}</b></div><div><span>Stops · arrive</span><b>{plan.stops.length} · {plan.totals.arrivalSocPct.toFixed(0)}%</b></div>
          </div>
        </div>
      )}
      {run.alternatives && <div style={{ marginTop: 12 }}><CompareTable plans={run.alternatives} /></div>}
      {run.stations && run.stations.length > 0 && <><Stations rows={run.stations} /><div style={{ marginTop: 6 }}><SampleBadge /></div></>}
      {run.explanation && <ul className="expl">{run.explanation.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
      {run.steps.length > 0 && (
        <details>
          <summary>How I worked this out ({run.steps.length} steps · {run.engine})</summary>
          <div className="tl" style={{ marginTop: 10 }}>
            {run.steps.map((s, i) => (
              <div className="s" key={i}>
                <span className="dot" style={{ background: s.kind === 'tool' ? '#1f63e6' : s.kind === 'observe' ? '#16a34a' : s.kind === 'answer' ? '#7c3aed' : '#94a3b8' }}>{i + 1}</span>
                <div className="body"><b>{s.title}</b>{s.detail && <div className="hint">{s.detail}</div>}
                  {s.tool && <div className="mono">{s.tool}({JSON.stringify(s.input)})</div>}</div>
              </div>))}
          </div>
        </details>
      )}
      {run.quickReplies && run.quickReplies.length > 0 && <div className="chips">{run.quickReplies.map((q) => <button key={q} type="button" className="chip" onClick={() => onReply(q)}>{q}</button>)}</div>}
    </>
  );
}

export default function AgentPage() {
  const blocked = useBlocked();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [slots, setSlots] = useState<Slots>({});
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [engine, setEngine] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [msgs, loading]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    setInput(''); setError('');
    const history: HistoryMsg[] = msgs.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: q }]); setLoading(true);
    const r = await postJSON<AgentRun>('/api/agent', { query: q, slots, history, blockedStations: blocked });
    setLoading(false);
    if (!r.ok) { setError(r.error); return; }
    bumpStat('agentQueries');
    setSlots({ ...r.data.slots }); setEngine(r.data.engine);
    setMsgs((m) => [...m, { role: 'bot', text: r.data.answer, run: r.data }]);
  };
  const reset = () => { setMsgs([]); setSlots({}); setError(''); setEngine(''); };

  return (
    <>
      <h1 className="page-title">AI Travel Assistant</h1>
      <p className="page-sub">Ask in plain English. The agent extracts your trip, asks for anything missing, then calls the real planner, station finder and explainer.</p>
      <div className="chatwrap">
        <div className="card">
          <div className="chat" role="log" aria-live="polite">
            {msgs.length === 0 && (
              <div className="msg bot"><span className="av"><BotIcon /></span><div className="bubble">
                Hi! Tell me where you are going. For example:
                <div className="chips">{STARTERS.map((s) => <button key={s} type="button" className="chip" onClick={() => send(s)}>{s}</button>)}</div>
              </div></div>
            )}
            {msgs.map((m, i) => m.role === 'user'
              ? <div className="msg user" key={i}><div className="bubble">{m.text}</div></div>
              : <div className="msg bot" key={i}><span className="av"><BotIcon /></span><div className="bubble"><RunView run={m.run!} onReply={send} /></div></div>)}
            {loading && <div className="msg bot"><span className="av"><BotIcon /></span><div className="bubble"><span className="typing"><i /><i /><i /></span></div></div>}
            <div ref={end} />
          </div>
          {error && <div style={{ marginTop: 10 }}><ErrorBox>{error}</ErrorBox></div>}
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. Cheapest route from Mysuru to Hassan, Nexon, 35% battery" aria-label="Message the assistant" maxLength={500} />
            <button className="btn" type="submit" disabled={loading || !input.trim()}>Send <SendIcon /></button>
          </form>
        </div>

        <div className="stack">
          <div className="card">
            <div className="head"><h3>What I understood</h3><button type="button" className="chip" onClick={reset}>New chat</button></div>
            {[['From', slots.from ? getNode(slots.from)?.name : undefined], ['To', slots.to ? getNode(slots.to)?.name : undefined], ['EV', slots.vehicleId ? getVehicle(slots.vehicleId)?.name : undefined],
              ['Battery', slots.socPct !== undefined ? `${slots.socPct}%` : undefined], ['Reserve', slots.reservePct !== undefined ? `${slots.reservePct}%` : undefined], ['Journey type', slots.mode ? MODE_SHORT[slots.mode] : undefined]].map(([k, v]) => (
              <div className="slotrow" key={k as string}><span>{k}</span><b>{v ?? <span style={{ color: '#b0b9cf', fontWeight: 400 }}>not set</span>}</b></div>))}
            {engine && <p className="hint" style={{ marginTop: 10 }}>Engine: <span className="pill purple">{engine}</span></p>}
          </div>
          <div className="card">
            <div className="head"><h3>Try asking</h3></div>
            <div className="chips" style={{ marginTop: 0 }}>{EXAMPLES.map((e) => <button key={e} type="button" className="chip" onClick={() => send(e)}>{e}</button>)}</div>
            <p className="hint" style={{ marginTop: 12 }}>Without a Gemini or Claude API key the assistant runs in rule-based mode. It still calls the same planner functions.</p>
          </div>
        </div>
      </div>
    </>
  );
}
