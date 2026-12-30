import type { SourceAdapter, SearchHit, TitleDetails, EpisodeRef } from '../types';
import { sfJson } from '../http';

const ENDPOINT = 'https://graphql.anilist.co';

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T | null> {
  return sfJson<{ data?: T; errors?: unknown[] }>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    timeoutMs: 10_000,
  }).then((res) => (res && !Array.isArray(res.errors) ? (res.data ?? null) : null));
}

/** Shared card fields for trending/search/detail queries. */
const CARD = `
  id
  title { romaji english native }
  coverImage { extraLarge large medium }
  bannerImage
  seasonYear
  episodes
  averageScore
  genres
  description(asHtml: false)
  externalLinks { url site }
`;

interface AniMedia {
  id: number;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  averageScore?: number | null;
  genres?: string[] | null;
  description?: string | null;
  externalLinks?: { url: string; site: string }[] | null;
}

function tmdbIdOf(media: AniMedia): number | undefined {
  const hit = media.externalLinks?.find((l) => /themoviedb\.org/i.test(l.url ?? ''));
  const m = hit?.url.match(/(?:tv|movie)\/(\d+)/);
  return m ? Number(m[1]) : undefined;
}

function imdbIdOf(media: AniMedia): string | undefined {
  const hit = media.externalLinks?.find((l) => /imdb\.com/i.test(l.url ?? ''));
  const m = hit?.url.match(/(tt\d+)/);
  return m ? m[1] : undefined;
}

function titleOf(media: AniMedia): string {
  return media.title?.english || media.title?.romaji || media.title?.native || `AniList ${media.id}`;
}

function hitOf(media: AniMedia): SearchHit {
  return {
    id: `anilist-${media.id}`,
    title: titleOf(media),
    year: media.seasonYear ?? undefined,
    mediaType: 'anime',
    poster: media.coverImage?.large ?? media.coverImage?.extraLarge ?? media.coverImage?.medium ?? undefined,
    genres: media.genres?.length ? media.genres : undefined,
    anilistId: media.id,
    tmdbId: tmdbIdOf(media),
    imdbId: imdbIdOf(media),
    source: 'anilist',
  };
}

function detailsOf(media: AniMedia): TitleDetails {
  return {
    anilistId: media.id,
    tmdbId: tmdbIdOf(media),
    imdbId: imdbIdOf(media),
    title: titleOf(media),
    year: media.seasonYear ?? undefined,
    synopsis: media.description?.trim() || undefined,
    poster: media.coverImage?.extraLarge ?? media.coverImage?.large ?? media.coverImage?.medium ?? undefined,
    backdrop: media.bannerImage ?? undefined,
    rating: typeof media.averageScore === 'number' ? Math.round(media.averageScore) / 10 : undefined,
    mediaType: 'anime',
  };
}

interface AniEpisode {
  id: number;
  number?: number | null;
  season?: number | null;
  airDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
  title?: { romaji?: string | null; english?: string | null } | null;
}

/** AniList — keyless GraphQL catalog + metadata for anime. No stream URLs; playback comes from embeds/torrents. */
export const anilistAdapter: SourceAdapter = {
  name: 'anilist',
  tags: ['anime', 'metadata'],
  languages: ['ja', 'en'],
  reliability: 0.9,

  async search(query, opts) {
    if (opts?.type === 'movie' || opts?.type === 'series') return [];
    const data = await gql<{ Page?: { media?: AniMedia[] } }>(
      `query Search($q: String) { Page(page: 1, perPage: 20) { media(type: ANIME, search: $q, sort: SEARCH_MATCH, isAdult: false) { ${CARD} } } }`,
      { q: query },
    );
    const media = data?.Page?.media;
    return Array.isArray(media) ? media.map(hitOf) : [];
  },

  async getDetails(id) {
    const m = id.match(/^anilist-(\d+)$/);
    if (!m) return null;
    const data = await gql<{ Media?: AniMedia | null }>(
      `query Detail($id: Int) { Media(id: $id, type: ANIME) { ${CARD} } }`,
      { id: Number(m[1]) },
    );
    const media = data?.Media;
    if (!media || typeof media.id !== 'number') return null;
    return detailsOf(media);
  },

  async getEpisodes(id) {
    const m = id.match(/^anilist-(\d+)$/);
    if (!m) return [];
    const mediaId = Number(m[1]);
    const out: EpisodeRef[] = [];
    // perPage caps at 500; loop up to 3 pages (1500 eps) for very long shows.
    for (let page = 1; page <= 3; page++) {
      const data = await gql<{ Page?: { episodes?: AniEpisode[] | null } }>(
        `query Eps($id: Int, $page: Int) { Page(page: $page, perPage: 500) { episodes(mediaId: $id, sort: NUMBER) { id number season airDate { year month day } title { romaji english } } } }`,
        { id: mediaId, page },
      );
      const eps = data?.Page?.episodes;
      if (!Array.isArray(eps) || eps.length === 0) break;
      for (const e of eps) {
        if (typeof e.number !== 'number') continue;
        const d = e.airDate;
        const aired =
          d && d.year ? `${String(d.year).padStart(4, '0')}-${String(d.month ?? 1).padStart(2, '0')}-${String(d.day ?? 1).padStart(2, '0')}` : undefined;
        out.push({
          id: `anilist-${mediaId}-e${e.number}`,
          season: e.season ?? 1,
          episode: e.number,
          title: e.title?.english || e.title?.romaji || undefined,
          aired,
        });
      }
      if (eps.length < 500) break;
    }
    return out;
  },
};