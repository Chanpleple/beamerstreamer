import type { SourceAdapter, SearchHit, TitleDetails, ResolvedStream, EpisodeRef, StreamOpts } from '../types';
import { sfText } from '../http';

/**
 * AniWatch / HiAnime — scrape the search page for ids and pull HLS sources
 * from the episode page's server-rendered players. Base URL is env-tunable
 * (the site has bounced between aniwatchtv.to / aniwatch.to / hianime.to).
 */
const BASE = () => process.env.ANIWATCH_BASE ?? 'https://aniwatchtv.to';

export const aniwatchAdapter: SourceAdapter = {
  name: 'aniwatch',
  tags: ['anime', 'series'],
  languages: ['ja'],
  reliability: 0.55,

  async search(query: string): Promise<SearchHit[]> {
    const html = await sfText(`${BASE()}/filter?keyword=${encodeURIComponent(query)}`);
    const out: SearchHit[] = [];
    const seen = new Set<string>();
    // <a href="/<slug>" ... class="film-name ...">Title</a> pattern (hianime markup)
    const re = /href="(\/(?:watch|anime)?\/?[^"]+?)"[^>]*class="[^"]*(?:film-name|name)[^"]*"[^>]*>([^<]{2,90})</g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 10) {
      const href = m[1];
      if (seen.has(href)) continue;
      seen.add(href);
      out.push({
        id: href.replace(/^\//, ''),
        title: m[2].trim(),
        mediaType: 'anime',
        poster: undefined,
        source: 'aniwatch',
      });
    }
    return out;
  },

  async getDetails(id: string): Promise<TitleDetails | null> {
    const html = await sfText(`${BASE()}/${id}`);
    const title = html.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1]?.trim();
    const synopsis = html.match(/<div class="description[^"]*"[^>]*>\s*([\s\S]*?)<\/div>/)?.[1]?.replace(/<[^>]+>/g, ' ').trim();
    const poster = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    return {
      title: title ?? id,
      synopsis: synopsis || undefined,
      poster,
      mediaType: 'anime',
    };
  },

  async getEpisodes(id: string): Promise<EpisodeRef[]> {
    const html = await sfText(`${BASE()}/${id}`);
    const eps: EpisodeRef[] = [];
    const re = /href="\/[^"]*?-episode-(\d+)[^"]*"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      const n = Number(m[1]);
      if (n && !eps.some((e) => e.episode === n)) eps.push({ id: `${id}-ep-${n}`, season: 1, episode: n });
    }
    return eps.sort((a, b) => a.episode - b.episode);
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    // mediaId is "<slug>-ep-<n>" from search; resolve against episode page.
    const n = opts.episode ?? Number(mediaId.match(/-ep-(\d+)$/)?.[1] ?? 1);
    const slug = mediaId.replace(/-ep-\d+$/, '').replace(/^\/|\/$/g, '');
    const html = await sfText(`${BASE()}/${slug}/episode-${n}`);
    const sources: { url: string; type: string; quality: string }[] = [];
    const re = /src="(https?:[^"]+\.(?:m3u8|mp4)[^"]*)"[^>]*data-quality="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      sources.push({ url: m[1], type: m[1].includes('.mp4') ? 'mp4' : 'hls', quality: m[2] });
    }
    // Fallback: iframe embeds (rapidcloud etc.)
    if (!sources.length) {
      const ifr = html.match(/<iframe[^>]+src="(https?:\/\/[^"]+)"/g) ?? [];
      return ifr.slice(0, 5).map((tag, i) => ({
        id: `aniwatch:${mediaId}:${i}`,
        source: 'aniwatch',
        kind: 'embed' as const,
        url: tag.match(/src="([^"]+)"/)![1],
        quality: 'unknown' as const,
        reliability: 0.5,
      }));
    }
    return sources.map((s, i) => ({
      id: `aniwatch:${mediaId}:${i}`,
      source: 'aniwatch',
      kind: s.type as 'hls' | 'mp4',
      url: s.url,
      quality: (/2160|4k/i.test(s.quality) ? '2160p' : /1080/.test(s.quality) ? '1080p' : /720/.test(s.quality) ? '720p' : 'unknown') as ResolvedStream['quality'],
      reliability: 0.6,
    }));
  },
};