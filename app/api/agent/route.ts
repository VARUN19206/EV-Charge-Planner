import { NextResponse } from 'next/server';
import { runAgent } from '../../../lib/agent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { query } = await req.json();
    if (typeof query !== 'string' || !query.trim()) return NextResponse.json({ error: 'query is required' }, { status: 400 });
    return NextResponse.json(await runAgent(query.slice(0, 1000)));
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}
