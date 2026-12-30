import { NextResponse } from 'next/server';
import { DEMO_TITLES, demoPoster } from '@/lib/sources/demo-catalog';
import { cacheGet, cacheSet } from '@/lib/db/cache';
import { sfJson } from '@/lib/sources/http';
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

interface YtsList {
  data?: {
    movies?: {
      id: number;
      imdb_code?: string;
      title?: string;
      title_long?: string;
      year?: number;
      large_cover_image?: string;
      medium_cover_image?: string;
    }[];
  };
}

interface TvmazeShow {
  id: number;
  name?: string;
  image?: { medium?: string; original?: string } | null;
  premiered?: string;
}

interface AniListResp {
  data?: {
    Page?: {
      media?: {
        id: number;
        title?: { romaji?: string; english?: string };
        coverImage?: { large?: string };
        season?: string;
        startDate?: { year?: number };
      }[];
    };
  };
}

const ANILIST_TRENDING = `query { Page(page: 1, perPage: 12) { media(type: ANIME, sort: TRENDING_DESC) { id title { romaji english } coverImage { large } season startDate { year } } } }`;

/** GET /api/trending — TMDB trending when a key exists, demo catalog otherwise. */
export async function GET() {
  const cached = await cacheGet<SearchHit[]>('trending-v7');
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
    // Keyless fallback: merge YTS (movies) + TVmaze (series) + AniList (anime).
    const [yts, tvmaze, anilist] = await Promise.all([
      sfJson<YtsList>('https://movies-api.accel.li/api/v2/list_movies.json?sort_by=seeds&limit=20', {
        timeoutMs: 8_000,
      }),
      sfJson<TvmazeShow[]>('https://api.tvmaze.com/shows?page=1', { timeoutMs: 8_000 }),
      sfJson<AniListResp>('https://graphql.anilist.co', {
        method: 'POST',
        timeoutMs: 8_000,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: ANILIST_TRENDING }),
      }),
    ]);

    const merged: SearchHit[] = [];
    for (const mv of yts?.data?.movies ?? []) {
      const title = mv.title_long || mv.title;
      if (!title) continue;
      merged.push({
        id: String(mv.id),
        imdbId: mv.imdb_code,
        title,
        year: mv.year,
        mediaType: 'movie',
        poster: mv.large_cover_image ?? mv.medium_cover_image,
        source: 'yts',
      });
    }
    for (const show of Array.isArray(tvmaze) ? tvmaze : []) {
      if (!show.name) continue;
      merged.push({
        id: `tvmaze-${show.id}`,
        title: show.name,
        year: show.premiered ? Number(show.premiered.slice(0, 4)) : undefined,
        mediaType: 'series',
        poster: show.image?.medium ?? show.image?.original ?? undefined,
        source: 'tvmaze',
      });
    }
    for (const md of anilist?.data?.Page?.media ?? []) {
      const title = md.title?.romaji || md.title?.english;
      if (!title) continue;
      merged.push({
        id: `anilist-${md.id}`,
        anilistId: md.id,
        title,
        year: md.startDate?.year ?? undefined,
        mediaType: 'anime',
        poster: md.coverImage?.large,
        source: 'anilist',
      });
    }
    if (merged.length) hits = merged;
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

  await cacheSet('trending-v7', hits, 30 * 60);
  return NextResponse.json({ hits });
}