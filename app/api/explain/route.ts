import { NextResponse } from 'next/server';
import { explainPlan } from '../../../lib/explain';
import { MODES, type Mode } from '../../../lib/ucs';
import { checkTripBody } from '../../../lib/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: { mode?: string } | null = null;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  const c = checkTripBody(body);
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  const mode = (MODES as string[]).includes(String(body?.mode)) ? (body!.mode as Mode) : 'cheapest';
  try {
    return NextResponse.json({ explanation: explainPlan({ ...c.base, mode }) });
  } catch (e) {
    return NextResponse.json({ error: `Explanation failed: ${String(e).slice(0, 120)}` }, { status: 500 });
  }
}
