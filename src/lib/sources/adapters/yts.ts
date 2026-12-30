import type { SourceAdapter, SearchHit, TitleDetails, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfJson } from '../http';

/**
 * YTS — public REST API (mirrors configurable). Returns torrents with
 * hash + quality + seeders. YTS is movies-only and 1080p-max.
 * NOTE: the old yts.mx domain stopped resolving; the API moved to
 * movies-api.accel.li (old domains still listed as fallbacks).
 */
const BASES = () => (process.env.YTS_BASE ?? 'https://movies-api.accel.li,https://yts.mx,https://yts.rs').split(',').map((s) => s.trim());

interface YtsTorrent {
  url: string;
  hash: string;
  quality: string;
  type: string;
  seeds: string;
  peers: string;
  size: string;
}
interface YtsMovie {
  id: number;
  imdb_code: string;
  title: string;
  title_english: string | null;
  year: number;
  large_cover_image: string;
  medium_cover_image: string;
  synopsis: string | null;
  rating: number;
  torrents: YtsTorrent[];
}

function parseSize(size: string): number | undefined {
  const m = size.match(/([\d.]+)\s*(MiB|GiB|MB|GB)/i);
  if (!m) return undefined;
  const mult = /giB/i.test(m[2]) ? 1024 ** 3 : /gib|gb/i.test(m[2]) ? 1e9 : /mib/i.test(m[2]) ? 1024 ** 2 : 1e6;
  return Math.round(Number(m[1]) * mult);
}

export const ytsAdapter: SourceAdapter = {
  name: 'yts',
  tags: ['movie', 'torrent'],
  languages: ['en'],
  reliability: 0.6,

  async search(query: string): Promise<SearchHit[]> {
    for (const base of BASES()) {
      try {
        const data = await sfJson<{ data?: { movies?: YtsMovie[] } }>(`${base}/api/v2/list_movies.json?query_term=${encodeURIComponent(query)}&limit=10`, { timeoutMs: 10_000 });
        const movies: YtsMovie[] = data?.data?.movies ?? [];
        return movies.map((mv) => ({
          tmdbId: undefined,
          id: String(mv.id),
          imdbId: mv.imdb_code,
          title: mv.title_english ?? mv.title,
          year: mv.year,
          mediaType: 'movie' as const,
          poster: mv.large_cover_image ?? mv.medium_cover_image,
          source: 'yts',
        }));
      } catch {
        /* try next mirror */
      }
    }
    return [];
  },

  async getDetails(id: string): Promise<TitleDetails | null> {
    for (const base of BASES()) {
      try {
        const data = await sfJson<{ data?: { movie?: YtsMovie } }>(`${base}/api/v2/movie_details.json?movie_id=${id}`, { timeoutMs: 10_000 });
        const mv: YtsMovie | undefined = data?.data?.movie;
        if (!mv) continue;
        return {
          tmdbId: undefined,
          title: mv.title_english ?? mv.title,
          year: mv.year,
          synopsis: mv.synopsis ?? undefined,
          poster: mv.large_cover_image,
          rating: mv.rating ? mv.rating * 10 : undefined,
          mediaType: 'movie',
        };
      } catch {
        /* try next mirror */
      }
    }
    return null;
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    // YTS movie ids need a lookup by imdb id (our canonical key).
    const imdb = opts.imdbId ?? (mediaId.startsWith('tt') ? mediaId : null);
    for (const base of BASES()) {
      try {
        const url = imdb
          ? `${base}/api/v2/list_movies.json?query_term=${imdb}&limit=5`
          : `${base}/api/v2/movie_details.json?movie_id=${mediaId}`;
        const data = await sfJson<{ data?: { movies?: YtsMovie[]; movie?: YtsMovie } }>(url, { timeoutMs: 12_000 });
        const movies: YtsMovie[] = data?.data?.movies ?? [];
        const mv = movies.find((m) => !imdb || m.imdb_code === imdb) ?? movies[0]
          ?? (data?.data?.movie as YtsMovie | undefined);
        if (!mv) continue;
        const wanted = opts.quality;
        return mv.torrents
          .filter((t) => t.type === 'bluray' || t.type === 'web')
          .filter((t) => (wanted ? qualityOf(t.quality) === wanted : true))
          .map((t, i) => ({
            id: `yts:${mv.imdb_code}:${i}`,
            source: 'yts',
            kind: 'torrent' as const,
            url: t.url,
            quality: qualityOf(t.quality),
            sizeBytes: parseSize(t.size),
            seeders: Number(t.seeds) + Number(t.peers),
            reliability: 0.7,
            meta: { infoHash: t.hash, fileIdx: 0, provider: 'yts', imdbCode: mv.imdb_code },
          }));
      } catch {
        /* try next mirror */
      }
    }
    return [];
  },
};

function qualityOf(q: string): Quality {
  if (/2160|4k/i.test(q)) return '2160p';
  if (/1080/i.test(q)) return '1080p';
  if (/720/i.test(q)) return '720p';
  return 'unknown';
}