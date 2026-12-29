import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/identity';
import { getAllProgress, saveProgress } from '@/lib/userstore';

export const runtime = 'nodejs';

/** GET /api/progress — all continue-watching entries. */
export async function GET() {
  const userId = await getUserId();
  return NextResponse.json({ items: await getAllProgress(userId) });
}

/** POST /api/progress  body: ProgressItem */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const tmdbId = Number(body?.tmdbId);
  const positionSec = Number(body?.positionSec);
  const durationSec = Number(body?.durationSec);
  if (!Number.isFinite(tmdbId) || !Number.isFinite(positionSec) || !Number.isFinite(durationSec)) {
    return NextResponse.json({ error: 'tmdbId, positionSec, durationSec required' }, { status: 400 });
  }
  const rawUpdatedAt = Number(body?.clientUpdatedAt);
  const clientUpdatedAt =
    body?.clientUpdatedAt != null && Number.isFinite(rawUpdatedAt) ? rawUpdatedAt : undefined;
  const userId = await getUserId();
  await saveProgress(userId, {
    tmdbId,
    mediaType: ['movie', 'series', 'anime'].includes(body?.mediaType) ? body.mediaType : 'movie',
    episodeId: typeof body?.episodeId === 'string' ? body.episodeId : null,
    season: Number.isFinite(Number(body?.season)) ? Number(body.season) : null,
    episode: Number.isFinite(Number(body?.episode)) ? Number(body.episode) : null,
    positionSec: Math.max(0, positionSec),
    durationSec: Math.max(1, durationSec),
  }, clientUpdatedAt);
  return NextResponse.json({ ok: true });
}