import { NextResponse } from 'next/server';
import { DEMO_TITLES, demoPoster } from '@/lib/sources/demo-catalog';
import { cacheGet, cacheSet } from '@/lib/db/cache';
import type { SearchHit } from '@/lib/sources/types';

export const runtime = 'nodejs';

interface TmdbTrending {
  results?: {
    id: number;
    media_type?: string;
    title?: string;
    name?: string;
    release_date?: string;
    first_air_date?: string;
    poster_path?: string | null;
  }[];
}

/** GET /api/trending — TMDB trending when a key exists, demo catalog otherwise. */
export async function GET() {
  const cached = await cacheGet<SearchHit[]>('trending-v2');
  if (cached) return NextResponse.json({ hits: cached });

  let hits: SearchHit[] = [];
  const key = process.env.TMDB_API_KEY;
  if (key) {
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/trending/all/week?api_key=${key}`,
        { signal: AbortSignal.timeout(8_000), cache: 'no-store' },
      );
      const data = (await res.json()) as TmdbTrending;
      hits = (data.results ?? [])
        .filter((r) => r.media_type !== 'person')
        .slice(0, 20)
        .map((r) => {
          const date = r.release_date ?? r.first_air_date ?? '';
          return {
            tmdbId: r.id,
            id: `${r.media_type === 'movie' ? 'movie' : 'tv'}-${r.id}`,
            title: r.title ?? r.name ?? '',
            year: date ? Number(date.slice(0, 4)) : undefined,
            mediaType: r.media_type === 'movie' ? 'movie' : 'series',
            poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
            source: 'tmdb',
          } satisfies SearchHit;
        })
        .filter((h) => h.title);
    } catch {
      /* fall through to demo catalog */
    }
  }

  if (!hits.length) {
    hits = DEMO_TITLES.slice(0, 20).map((t) => ({
      tmdbId: t.tmdbId,
      id: `${t.mediaType === 'movie' ? 'movie' : 'tv'}-${t.tmdbId}`,
      title: t.title,
      year: t.year,
      mediaType: t.mediaType,
      poster: demoPoster(t.tmdbId),
      genres: t.genres,
      source: 'tmdb-demo',
    })) as SearchHit[];
  }

  await cacheSet('trending-v2', hits, 30 * 60);
  return NextResponse.json({ hits });
}