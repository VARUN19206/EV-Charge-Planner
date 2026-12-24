import { NextResponse } from 'next/server';
import { VEHICLES } from '../../../lib/data';
import { MODES, planRoute, type Mode } from '../../../lib/ucs';
import { checkTripBody } from '../../../lib/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Same trip, several EV models: shows how stops, cost and time change with the vehicle.
export async function POST(req: Request) {
  let body: { mode?: string; vehicleIds?: unknown } | null = null;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  const c = checkTripBody(body, { needVehicle: false });
  if (!c.ok) return NextResponse.json({ error: c.error, suggestions: c.suggestions }, { status: 400 });
  const mode = (MODES as string[]).includes(String(body?.mode)) ? (body!.mode as Mode) : 'cheapest';
  const wanted = Array.isArray(body?.vehicleIds) ? (body!.vehicleIds as string[]) : VEHICLES.map((v) => v.id);
  const ids = VEHICLES.map((v) => v.id).filter((id) => wanted.includes(id));
  if (!ids.length) return NextResponse.json({ error: 'Select at least one EV model.' }, { status: 400 });
  const results = ids.map((vehicleId) => {
    const plan = planRoute({ ...c.base, vehicleId, mode });
    return { vehicleId, plan: { ...plan, trace: [] } };
  });
  return NextResponse.json({ mode, results });
}
