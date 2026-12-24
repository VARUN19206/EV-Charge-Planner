import { NextResponse } from 'next/server';
import { runAgent, type HistoryMsg, type Slots } from '../../../lib/agent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  let b: { query?: unknown; slots?: Slots; history?: HistoryMsg[]; blockedStations?: string[] };
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  if (typeof b.query !== 'string' || !b.query.trim()) return NextResponse.json({ error: 'Please type a question or request.' }, { status: 400 });
  const history = Array.isArray(b.history) ? b.history.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string').slice(-10).map((m) => ({ ...m, text: m.text.slice(0, 1500) })) : [];
  const blocked = Array.isArray(b.blockedStations) ? b.blockedStations.filter((x) => typeof x === 'string').slice(0, 200) : [];
  try {
    return NextResponse.json(await runAgent(b.query.slice(0, 1000), { slots: b.slots && typeof b.slots === 'object' ? b.slots : {}, history, blocked }));
  } catch (e) {
    return NextResponse.json({ error: `The assistant hit an error: ${String(e).slice(0, 140)}` }, { status: 500 });
  }
}
