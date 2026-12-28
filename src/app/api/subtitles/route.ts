import { NextRequest, NextResponse } from 'next/server';
import { getAdapter } from '@/lib/sources/registry';
import type { StreamSub } from '@/lib/sources/types';

export const runtime = 'nodejs';

/**
 * GET /api/subtitles?id=tt1375666|Title+Name
 * imdb ids use the OpenSubtitles API when a key is configured, otherwise
 * Subscene scraping. Plain text queries search Subscene by title.
 */
export async function GET(req: NextRequest) {
  const id = (req.nextUrl.searchParams.get('id') ?? '').trim();
  if (!id) return NextResponse.json({ subtitles: [] });

  const adapter = getAdapter('opensubtitles');
  if (!adapter?.getSubtitles) return NextResponse.json({ subtitles: [] });

  try {
    const subtitles = await adapter.getSubtitles(id);
    return NextResponse.json({ subtitles });
  } catch {
    return NextResponse.json({ subtitles: [] as StreamSub[] });
  }
}