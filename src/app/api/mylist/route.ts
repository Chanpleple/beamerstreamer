import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/identity';
import { getWatchlist, addToWatchlist, removeFromWatchlist } from '@/lib/userstore';

export const runtime = 'nodejs';

/** GET /api/mylist */
export async function GET() {
  const userId = await getUserId();
  return NextResponse.json({ items: await getWatchlist(userId) });
}

/** POST /api/mylist  body: { tmdbId, mediaType, title?, poster? } */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const tmdbId = Number(body?.tmdbId);
  const mediaType = body?.mediaType;
  if (!Number.isFinite(tmdbId) || !['movie', 'series', 'anime'].includes(mediaType)) {
    return NextResponse.json({ error: 'tmdbId + mediaType required' }, { status: 400 });
  }
  const userId = await getUserId();
  await addToWatchlist(userId, {
    tmdbId,
    mediaType,
    title: typeof body.title === 'string' ? body.title : null,
    poster: typeof body.poster === 'string' ? body.poster : null,
  });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/mylist?tmdbId=... */
export async function DELETE(req: NextRequest) {
  const tmdbId = Number(req.nextUrl.searchParams.get('tmdbId'));
  if (!Number.isFinite(tmdbId)) {
    return NextResponse.json({ error: 'tmdbId required' }, { status: 400 });
  }
  const userId = await getUserId();
  await removeFromWatchlist(userId, tmdbId);
  return NextResponse.json({ ok: true });
}