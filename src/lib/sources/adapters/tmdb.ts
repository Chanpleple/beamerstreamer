/**
 * TMDB metadata adapter — the primary metadata source.
 * Provides search, title details, seasons/episodes. TMDB does not host
 * playable streams, so getStreams is intentionally omitted; stream adapters
 * (embed/torrent/usenet) supply playback.
 *
 * Without TMDB_API_KEY this adapter serves the bundled demo catalog so the
 * app is fully functional out of the box (flagged with a DEMO badge in UI).
 *
 * Env: TMDB_API_KEY (v3 key or v4 Bearer token), TMDB_BASE (optional proxy).
 */
import type { SourceAdapter, SearchHit, TitleDetails, EpisodeRef } from '../types';
import { sfJson } from '../http';
import { demoSearch, demoDetails } from '../demo-catalog';

const BASE = () => process.env.TMDB_BASE ?? 'https://api.themoviedb.org/3';
const IMG = (p?: string | null, size = 'w500') =>
  p ? `https://image.tmdb.org/t/p/${size}${p}` : undefined;

function creds(): { headers: Record<string, string>; qs: string } | null {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  if (key.startsWith('ey')) return { headers: { Authorization: `Bearer ${key}` }, qs: '' };
  return { headers: {}, qs: `api_key=${encodeURIComponent(key)}` };
}

interface TmdbResult {
  id: number;
  title?: string;
  name?: string;
  media_type?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string;
}

function toHit(r: TmdbResult): SearchHit | null {
  const type = r.media_type === 'movie' ? 'movie' : r.media_type === 'tv' ? 'series' : null;
  if (!type || !r.id) return null;
  const title = r.title ?? r.name ?? '';
  if (!title) return null;
  const date = r.release_date ?? r.first_air_date ?? '';
  return {
    tmdbId: r.id,
    id: `${type === 'movie' ? 'movie' : 'tv'}-${r.id}`,
    title,
    year: date ? Number(date.slice(0, 4)) : undefined,
    mediaType: type,
    poster: IMG(r.poster_path),
    source: 'tmdb',
  };
}

export const tmdbAdapter: SourceAdapter = {
  name: 'tmdb',
  tags: ['metadata', 'movie', 'series'],
  languages: ['en', 'multi'],
  reliability: 0.95,

  async search(query: string, opts?: { type?: 'movie' | 'series' | 'anime' }): Promise<SearchHit[]> {
    const c = creds();
    if (!c) return demoSearch(query, opts?.type) as SearchHit[];

    const q = new URLSearchParams({ query, include_adult: 'false' });
    if (c.qs) q.set('api_key', c.qs.replace('api_key=', ''));
    const data = await sfJson<{ results?: TmdbResult[] }>(`${BASE()}/search/multi?${q}`, {
      headers: c.headers,
      timeoutMs: 8_000,
    });
    if (!data?.results) return [];
    let hits = data.results.map(toHit).filter((h): h is SearchHit => !!h);
    if (opts?.type && opts.type !== 'anime') hits = hits.filter((h) => h.mediaType === opts.type);
    return hits.slice(0, 20);
  },

  async getDetails(id: string): Promise<TitleDetails | null> {
    const m = id.match(/^(movie|tv)-(\d+)$/);
    if (!m) return null;
    const kind = m[1] === 'movie' ? 'movie' : 'tv';
    const numId = m[2];

    const c = creds();
    if (!c) {
      const d = demoDetails(id);
      return d ? { ...d } : null;
    }

    const qs = c.qs ? `&${c.qs}` : '';
    const data = await sfJson<{
      id: number;
      title?: string;
      name?: string;
      overview?: string;
      poster_path?: string;
      backdrop_path?: string;
      vote_average?: number;
      imdb_id?: string;
      release_date?: string;
      first_air_date?: string;
      seasons?: { season_number: number; name?: string; episode_count?: number }[];
    }>(`${BASE()}/${kind}/${numId}${qs}`, { headers: c.headers, timeoutMs: 8_000 });
    if (!data) return null;

    const date = data.release_date ?? data.first_air_date ?? '';
    const out: TitleDetails = {
      tmdbId: data.id,
      imdbId: data.imdb_id,
      title: data.title ?? data.name ?? '',
      year: date ? Number(date.slice(0, 4)) : undefined,
      synopsis: data.overview || undefined,
      poster: IMG(data.poster_path, 'w500'),
      backdrop: IMG(data.backdrop_path, 'w1280'),
      rating: data.vote_average ? Math.round(data.vote_average * 10) / 10 : undefined,
      mediaType: kind === 'movie' ? 'movie' : 'series',
    };

    if (kind === 'tv' && Array.isArray(data.seasons)) {
      out.seasons = [];
      for (const s of data.seasons) {
        if (!s.season_number || s.season_number === 0) continue;
        const eps = await this.getEpisodes?.(`tv-${numId}-s${s.season_number}`);
        out.seasons.push({ season: s.season_number, episodes: eps ?? [] });
      }
    }
    return out;
  },

  async getEpisodes(id: string): Promise<EpisodeRef[]> {
    const m = id.match(/^tv-(\d+)-s(\d+)$/);
    if (!m) return [];
    const c = creds();
    if (!c) {
      // Demo mode: synthesize a season from the catalog entry's title.
      const tvId = m[1];
      const d = demoDetails(`tv-${tvId}`);
      if (!d) return [];
      return Array.from({ length: 8 }, (_, i) => ({
        id: `tv-${tvId}-s${m[2]}-e${i + 1}`,
        season: Number(m[2]),
        episode: i + 1,
        title: `${d.title} — Episode ${i + 1} (demo)`,
      }));
    }
    const qs = c.qs ? `?${c.qs}` : '?';
    const data = await sfJson<{
      episodes?: {
        episode_number: number;
        name?: string;
        air_date?: string;
        still_path?: string;
      }[];
    }>(`${BASE()}/tv/${m[1]}/season/${m[2]}${qs}`, { headers: c.headers, timeoutMs: 8_000 });
    if (!data?.episodes) return [];
    return data.episodes.map((e) => ({
      id: `tv-${m[1]}-s${m[2]}-e${e.episode_number}`,
      season: Number(m[2]),
      episode: e.episode_number,
      title: e.name,
      thumb: IMG(e.still_path, 'w300'),
      aired: e.air_date,
    }));
  },
};