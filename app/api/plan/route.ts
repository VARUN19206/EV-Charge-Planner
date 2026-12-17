import { NextResponse } from 'next/server';
import { compareModes } from '../../../lib/ucs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const b = await req.json();
    if (!b?.from || !b?.to || !b?.vehicleId) return NextResponse.json({ error: 'from, to and vehicleId are required' }, { status: 400 });
    const plans = compareModes({
      from: String(b.from), to: String(b.to), vehicleId: String(b.vehicleId),
      startSocPct: Number(b.startSocPct ?? 50), reserveSocPct: Number(b.reserveSocPct ?? 10),
    });
    return NextResponse.json({ plans });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}
