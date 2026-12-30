import { NextRequest, NextResponse } from 'next/server';
import { getAdapter, enabledAdapters } from '@/lib/sources/registry';
import type { SourceAdapter } from '@/lib/sources/types';

export const runtime = 'nodejs';

/**
 * GET /api/title/{id}
 * id is a source-native media id (e.g. "movie-27205", "tv-1399",
 * "ak.c997" for anime). Tries the metadata adapter first, then anime CDNs.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w.-]{1,64}$/.test(id)) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  }

  const candidates: (SourceAdapter | undefined)[] = [
    getAdapter('tvmaze'),
    getAdapter('tmdb'),
    getAdapter('yts'),
    ...enabledAdapters('anime').map((e) => e.adapter),
  ];

  for (const a of candidates) {
    if (!a?.getDetails) continue;
    try {
      const details = await a.getDetails(id);
      if (details) return NextResponse.json({ details });
    } catch {
      /* try next source */
    }
  }
  return NextResponse.json({ details: null }, { status: 404 });
}