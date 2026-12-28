import type { SourceAdapter, SearchHit, TitleDetails, ResolvedStream, EpisodeRef, StreamOpts } from '../types';
import { sfText } from '../http';

/**
 * AnimeKai — JS-heavy site; we parse __NEXT_DATA__ JSON when present and fall
 * back to regex extraction. Episode pages expose an HLS source we can pull
 * directly from the server-rendered props.
 */
const BASE = () => process.env.ANIMEKAI_BASE ?? 'https://animekai.to';

function parseNextData(html: string): Record<string, unknown> | null {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

interface KaSearchResult {
  id?: number | string;
  slug?: string;
  title?: { romaji?: string; english?: string };
  episodes?: { count?: number };
  cover?: { image?: { large?: string; medium?: string; extraLarge?: string } };
  malId?: number;
}

export const animekaiAdapter: SourceAdapter = {
  name: 'animekai',
  tags: ['anime', 'series'],
  languages: ['ja'],
  reliability: 0.65,

  async search(query: string): Promise<SearchHit[]> {
    const url = `${BASE()}/browse?keyword=${encodeURIComponent(query)}`;
    const html = await sfText(url);
    const next = parseNextData(html);
    const results =
      ((next?.props as Record<string, unknown> | undefined)?.pageProps as { animeList?: { data?: KaSearchResult[] } } | undefined)?.animeList?.data ??
      ((next?.props as Record<string, unknown> | undefined)?.pageProps as { searchResult?: { edges?: { node?: KaSearchResult }[] } } | undefined)?.searchResult?.edges?.map((e) => e.node).filter((n): n is KaSearchResult => !!n) ??
      [];
    if (results.length) {
      return results.slice(0, 10).map((r) => ({
        id: String(r.slug ?? r.id),
        title: r.title?.english || r.title?.romaji || 'Unknown',
        mediaType: 'anime' as const,
        poster: r.cover?.image?.extraLarge ?? r.cover?.image?.large,
        anilistId: typeof r.id === 'number' ? r.id : undefined,
        imdbId: r.malId ? `tt-mal-${r.malId}` : undefined,
        source: 'animekai',
      }));
    }
    // Regex fallback: /watch/<slug> links with titles.
    const out: SearchHit[] = [];
    const re = /href="\/watch\/([^"]+)"[^>]*>([^<]{2,80})</g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 10) {
      out.push({ id: m[1], title: m[2].trim(), mediaType: 'anime', source: 'animekai' });
    }
    return out;
  },

  async getDetails(id: string): Promise<TitleDetails | null> {
    const html = await sfText(`${BASE()}/watch/${id}`);
    const next = parseNextData(html);
    const props = (next?.props as Record<string, unknown> | undefined)?.pageProps as Record<string, unknown> | undefined;
    const anime = (props?.anime ?? props?.animeInfo ?? props?.video ?? null) as Record<string, unknown> | null;
    const episodes = (anime?.episodes as { count?: number } | undefined)?.count
      ?? (props?.episodes as number[] | undefined)?.length;
    return {
      title: String(anime?.name ?? anime?.title ?? id),
      synopsis: String(anime?.description ?? anime?.overview ?? '').replace(/<[^>]+>/g, ' ') || undefined,
      poster: (anime?.cover as Record<string, unknown> | undefined)?.image
        ? String((anime?.cover as { image?: { extraLarge?: string } } | undefined)?.image?.extraLarge ?? '')
        : undefined,
      mediaType: 'anime',
      anilistId: typeof anime?.id === 'number' ? anime.id : undefined,
      seasons: episodes
        ? [{ season: 1, episodes: Array.from({ length: Number(episodes) }, (_, i) => ({ id: `${id}-e${i + 1}`, season: 1, episode: i + 1 })) }]
        : undefined,
    };
  },

  async getEpisodes(id: string): Promise<EpisodeRef[]> {
    const html = await sfText(`${BASE()}/watch/${id}`);
    const eps: EpisodeRef[] = [];
    const re = /"episode":(\d+)|href="\/watch\/[^"]*episode-(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      const n = Number(m[1] ?? m[2]);
      if (n && !eps.some((e) => e.episode === n)) eps.push({ id: `${id}-e${n}`, season: 1, episode: n });
    }
    return eps.sort((a, b) => a.episode - b.episode);
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const ep = opts.episode ?? 1;
    const html = await sfText(`${BASE()}/watch/${mediaId}-episode-${ep}`);
    const next = parseNextData(html);
    const props = (next?.props as Record<string, unknown> | undefined)?.pageProps as Record<string, unknown> | undefined;
    const sources = (props?.sources ?? (props?.video as Record<string, unknown> | undefined)?.sources ?? []) as { url?: string; label?: string; quality?: string }[];
    return sources
      .filter((s) => s.url && /\.(m3u8|mp4)([^a-z]|$)/i.test(s.url))
      .map((s, i) => ({
        id: `animekai:${mediaId}:${ep}:${i}`,
        source: 'animekai',
        kind: s.url!.includes('.mp4') ? 'mp4' : 'hls',
        url: s.url!,
        quality: (/2160|4k/i.test(s.label ?? s.quality ?? '') ? '2160p' : /1080/i.test(s.label ?? s.quality ?? '') ? '1080p' : /720/i.test(s.label ?? s.quality ?? '') ? '720p' : 'unknown') as ResolvedStream['quality'],
        reliability: 0.7,
      }));
  },
};