import { NextResponse } from 'next/server';
import { compareModes } from '../../../lib/ucs';
import { checkTripBody } from '../../../lib/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  const c = checkTripBody(body);
  if (!c.ok) return NextResponse.json({ error: c.error, suggestions: c.suggestions }, { status: 400 });
  try {
    return NextResponse.json({ plans: compareModes(c.base) });
  } catch (e) {
    return NextResponse.json({ error: `Planner failed: ${String(e).slice(0, 120)}` }, { status: 500 });
  }
}
