import { NextRequest, NextResponse } from 'next/server';
import { fanoutSearch } from '@/lib/sources/resolver';
import { demoSearch } from '@/lib/sources/demo-catalog';
import type { SearchHit } from '@/lib/sources/types';

export const runtime = 'nodejs';

/**
 * GET /api/search?q=...&type=movie|series|anime
 * Fans out to every source that implements search(), dedupes by TMDB id,
 * and falls back to the bundled demo catalog when nothing answers.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  const raw = req.nextUrl.searchParams.get('type');
  const type = raw === 'movie' || raw === 'series' || raw === 'anime' ? raw : undefined;

  const demo = demoSearch(q, type) as SearchHit[];
  if (!q) return NextResponse.json({ hits: demo });

  try {
    const hits = await fanoutSearch(q, type);
    return NextResponse.json({ hits: hits.length ? hits : demo });
  } catch {
    return NextResponse.json({ hits: demo });
  }
}