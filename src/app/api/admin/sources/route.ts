import { NextRequest, NextResponse } from 'next/server';
import { listAdapters } from '@/lib/sources/registry';
import { allHealth, setEnabled, setPriority, getHealth } from '@/lib/sources/health';

export const runtime = 'nodejs';

/** GET /api/admin/sources — adapter list + live health dashboard data. */
export async function GET() {
  const health = new Map(allHealth().map((h) => [h.name, h]));
  const adapters = listAdapters().map((a) => ({ ...a, health: health.get(a.name) ?? null }));
  return NextResponse.json({ adapters });
}

/** POST /api/admin/sources — body: { name, enabled?, priority? } */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name : '';
  if (!name || !getHealth(name)) {
    return NextResponse.json({ error: 'unknown source' }, { status: 400 });
  }
  if (typeof body.enabled === 'boolean') setEnabled(name, body.enabled);
  if (Number.isFinite(Number(body?.priority))) {
    setPriority(name, Math.max(0, Math.min(100, Math.round(Number(body.priority)))));
  }
  return NextResponse.json({ ok: true, health: getHealth(name) });
}