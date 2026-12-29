import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/identity';
import { getSettings, setSettings } from '@/lib/userstore';

export const runtime = 'nodejs';

/** GET /api/settings — user preferences (cloud-synced for signed-in users). */
export async function GET() {
  const userId = await getUserId();
  return NextResponse.json({ settings: await getSettings(userId) });
}

/** PUT /api/settings — partial update of preferences. */
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const userId = await getUserId();
  const patch: Record<string, unknown> = {};
  if (typeof body.language === 'string') patch.language = body.language.slice(0, 10);
  if (typeof body.theme === 'string' && ['dark', 'light', 'system'].includes(body.theme)) {
    patch.theme = body.theme;
  }
  if (typeof body.autoplay === 'boolean') patch.autoplay = body.autoplay;
  if (typeof body.autoplayNext === 'boolean') patch.autoplayNext = body.autoplayNext;
  const settings = await setSettings(userId, patch);
  return NextResponse.json({ settings });
}