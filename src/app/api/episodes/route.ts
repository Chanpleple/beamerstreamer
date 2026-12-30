import { NextRequest, NextResponse } from 'next/server';
import { getAdapter, enabledAdapters } from '@/lib/sources/registry';
import type { SourceAdapter } from '@/lib/sources/types';

export const runtime = 'nodejs';

/**
 * GET /api/episodes?id=tv-1399-s1 | ak.c997
 * Returns EpisodeRef[] for a season id or anime series id.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!/^[\w.-]{1,64}$/.test(id)) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  }

  const candidates: (SourceAdapter | undefined)[] = [
    getAdapter('tvmaze'),
    getAdapter('tmdb'),
    ...enabledAdapters('anime').map((e) => e.adapter),
  ];

  for (const a of candidates) {
    if (!a?.getEpisodes) continue;
    try {
      const episodes = await a.getEpisodes(id);
      if (episodes.length) return NextResponse.json({ episodes });
    } catch {
      /* try next source */
    }
  }
  return NextResponse.json({ episodes: [] });
}