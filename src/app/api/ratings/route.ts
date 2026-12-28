import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/identity';
import { getRatings, setRating } from '@/lib/userstore';

export const runtime = 'nodejs';

/** GET /api/ratings */
export async function GET() {
  const userId = await getUserId();
  return NextResponse.json({ items: await getRatings(userId) });
}

/** POST /api/ratings  body: { tmdbId, rating } (0-10, 0 clears) */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const tmdbId = Number(body?.tmdbId);
  const rating = Number(body?.rating);
  if (!Number.isFinite(tmdbId) || !Number.isFinite(rating) || rating < 0 || rating > 10) {
    return NextResponse.json({ error: 'tmdbId + rating (0-10) required' }, { status: 400 });
  }
  const userId = await getUserId();
  await setRating(userId, tmdbId, rating);
  return NextResponse.json({ ok: true });
}