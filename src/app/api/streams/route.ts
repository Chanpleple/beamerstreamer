import { NextRequest, NextResponse } from 'next/server';
import { resolveStreams } from '@/lib/sources/resolver';
import type { Quality } from '@/lib/sources/types';
import type { ResolveRequest } from '@/lib/sources/resolver';

export const runtime = 'nodejs';
export const maxDuration = 60;

function pick<T>(body: Record<string, unknown>, sp: URLSearchParams, name: string, cast?: (v: string) => T): T | undefined {
  const fromBody = body?.[name];
  if (fromBody !== undefined && fromBody !== null) return fromBody as T;
  const raw = sp.get(name);
  if (raw === null || raw === '') return undefined;
  return cast ? cast(raw) : (raw as unknown as T);
}

/**
 * GET|POST /api/streams — resolver pipeline entry point.
 * POST body (preferred): { tmdbId?, mediaId?, mediaType?, episodeId?, quality?, season?, episode?, title?, year?, imdbId? }
 */
async function handle(req: NextRequest) {
  let body: Record<string, unknown> = {};
  if (req.method === 'POST') {
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }
  const sp = req.nextUrl.searchParams;

  const request: ResolveRequest = {
    tmdbId: pick<number>(body, sp, 'tmdbId', Number),
    mediaId: pick<string>(body, sp, 'mediaId'),
    mediaType: pick<ResolveRequest['mediaType']>(body, sp, 'mediaType'),
    episodeId: pick<string>(body, sp, 'episodeId'),
    quality: pick<Quality>(body, sp, 'quality'),
    season: pick<number>(body, sp, 'season', Number),
    episode: pick<number>(body, sp, 'episode', Number),
    title: pick<string>(body, sp, 'title'),
    year: pick<number>(body, sp, 'year', Number),
    imdbId: pick<string>(body, sp, 'imdbId'),
    anilistId: pick<number>(body, sp, 'anilistId', Number),
    tvdbId: pick<number>(body, sp, 'tvdbId', Number),
  };

  try {
    const result = await resolveStreams(request);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { streams: [], sourceStats: [], probeSkipped: false, error: (e as Error).message },
      { status: 502 },
    );
  }
}

export const GET = handle;
export const POST = handle;