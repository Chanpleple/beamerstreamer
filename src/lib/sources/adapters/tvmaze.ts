import type { SourceAdapter, SearchHit, TitleDetails, EpisodeRef } from '../types';
import { sfJson } from '../http';

const BASE = 'https://api.tvmaze.com';

interface TvMazeShow {
  id: number;
  name?: string | null;
  premiered?: string | null;
  genres?: string[] | null;
  summary?: string | null;
  image?: { medium?: string | null; original?: string | null } | null;
  rating?: { average?: number | null } | null;
  externals?: { tmdb?: number | null; imdb?: string | null; tvrage?: number | null } | null;
  status?: string | null;
  language?: string | null;
}

interface TvMazeEpisode {
  id: number;
  season?: number | null;
  number?: number | null;
  name?: string | null;
  airdate?: string | null;
  airdateISO?: string | null;
  image?: { medium?: string | null; original?: string | null } | null;
}

function stripHtml(s?: string | null): string | undefined {
  if (!s) return undefined;
  const t = s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return t || undefined;
}

function yearOf(s?: string | null): number | undefined {
  const y = s?.slice(0, 4);
  return y && /^\d{4}$/.test(y) ? Number(y) : undefined;
}

function hitFromShow(show: TvMazeShow): SearchHit {
  return {
    id: `tvmaze-${show.id}`,
    title: show.name ?? `TVmaze ${show.id}`,
    year: yearOf(show.premiered),
    mediaType: 'series',
    poster: show.image?.original ?? show.image?.medium ?? undefined,
    genres: show.genres?.length ? show.genres : undefined,
    tmdbId: show.externals?.tmdb ?? undefined,
    imdbId: show.externals?.imdb ?? undefined,
    source: 'tvmaze',
  };
}

/** TVmaze — keyless open catalog + metadata for series. No stream URLs; playback comes from embeds/torrents. */
export const tvmazeAdapter: SourceAdapter = {
  name: 'tvmaze',
  tags: ['series', 'metadata'],
  languages: ['en'],
  reliability: 0.9,

  async search(query, opts) {
    if (opts?.type === 'movie' || opts?.type === 'anime') return [];
    const data = await sfJson<{ score?: number; show: TvMazeShow }[]>(
      `${BASE}/search/shows?q=${encodeURIComponent(query)}`,
    );
    if (!Array.isArray(data)) return [];
    return data.slice(0, 20).map((r) => hitFromShow(r.show));
  },

  async getDetails(id) {
    const m = id.match(/^tvmaze-(\d+)$/);
    if (!m) return null;
    const show = await sfJson<TvMazeShow>(`${BASE}/shows/${m[1]}`);
    if (!show || typeof show.id !== 'number') return null;
    const episodes = (await getEpisodesForShow(Number(m[1]))) ?? [];
    return {
      tmdbId: show.externals?.tmdb ?? undefined,
      imdbId: show.externals?.imdb ?? undefined,
      title: show.name ?? `TVmaze ${m[1]}`,
      year: yearOf(show.premiered),
      synopsis: stripHtml(show.summary),
      poster: show.image?.original ?? show.image?.medium ?? undefined,
      backdrop: show.image?.original ?? undefined,
      rating: typeof show.rating?.average === 'number' ? Math.round(show.rating.average * 10) / 10 : undefined,
      mediaType: 'series',
      seasons: groupSeasons(episodes),
    } satisfies TitleDetails;
  },

  async getEpisodes(id) {
    // Native id form: tvmaze-{id} (all seasons) or tvmaze-{id}-s{n} (one season)
    let m = id.match(/^tvmaze-(\d+)(?:-s(\d+))?$/);
    if (m) {
      const all = (await getEpisodesForShow(Number(m[1]))) ?? [];
      if (!m[2]) return all;
      const season = Number(m[2]);
      return all.filter((e) => e.season === season);
    }
    // Bridged form used by the app: tv-{tmdbId}-s{season}
    m = id.match(/^tv-(\d+)-s(\d+)$/);
    if (m) {
      const show = await sfJson<TvMazeShow>(`${BASE}/lookup/shows?tmdb=${m[1]}`);
      if (!show || typeof show.id !== 'number') return [];
      const season = Number(m[2]);
      const all = (await getEpisodesForShow(show.id)) ?? [];
      return all
        .filter((e) => e.season === season)
        .map((e) => ({
          id: `tv-${m?.[1]}-s${season}-e${e.episode}`,
          season,
          episode: e.episode,
          title: e.title,
          thumb: e.thumb,
          aired: e.aired,
        }));
    }
    return [];
  },
};

async function getEpisodesForShow(showId: number): Promise<EpisodeRef[] | null> {
  const data = await sfJson<TvMazeEpisode[]>(`${BASE}/shows/${showId}/episodes`);
  if (!Array.isArray(data)) return null;
  return data
    .filter((e) => typeof e.season === 'number' && typeof e.number === 'number')
    .map((e) => ({
      id: `tvmaze-${showId}-s${e.season}-e${e.number}`,
      season: Number(e.season),
      episode: Number(e.number),
      title: e.name ?? undefined,
      thumb: e.image?.medium ?? undefined,
      aired: e.airdateISO ?? e.airdate ?? undefined,
    }));
}

function groupSeasons(eps: EpisodeRef[]): TitleDetails['seasons'] {
  const bySeason = new Map<number, EpisodeRef[]>();
  for (const e of eps) {
    const list = bySeason.get(e.season) ?? [];
    list.push(e);
    bySeason.set(e.season, list);
  }
  return [...bySeason.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([season, episodes]) => ({ season, episodes }));
}