import type { SourceAdapter, SearchHit, TitleDetails, ResolvedStream, EpisodeRef, StreamOpts } from '../types';
import { sfText } from '../http';

/**
 * Gogoanime — classic scraper. Search via /search.html, episode ids look like
 * "one-piece-episode-1000". Sources come from the page's embedded server list
 * or iframe fallbacks (megacloud / gogocdn / vidcloud).
 */
const BASE = () => process.env.GOGO_BASE ?? 'https://gogoanime.wiki';

export const gogoAdapter: SourceAdapter = {
  name: 'gogo',
  tags: ['anime', 'series'],
  languages: ['ja'],
  reliability: 0.6,

  async search(query: string): Promise<SearchHit[]> {
    const html = await sfText(`${BASE()}/search.html?keyword=${encodeURIComponent(query)}`);
    const out: SearchHit[] = [];
    const re = /href="(\/category\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 10) {
      const title = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const poster = m[2].match(/(?:data-src|src)="([^"]+)"/)?.[1];
      if (!title || title.length < 2) continue;
      out.push({
        id: m[1].replace('/category/', ''),
        title,
        mediaType: 'anime',
        poster: poster?.startsWith('//') ? `https:${poster}` : poster,
        source: 'gogo',
      });
    }
    return out;
  },

  async getDetails(id: string): Promise<TitleDetails | null> {
    const html = await sfText(`${BASE()}/category/${id}`);
    const title = html.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1]?.trim();
    const synopsis = html.match(/<div class="anime_description[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/<[^>]+>/g, ' ').trim();
    const poster = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    const epCount = (html.match(/id="episode_page"[\s\S]*?<\/ul>/)?.[0].match(/episode-(\d+)/g) ?? []).length;
    return {
      title: title ?? id,
      synopsis: synopsis || undefined,
      poster,
      mediaType: 'anime',
      seasons: epCount ? [{ season: 1, episodes: Array.from({ length: epCount }, (_, i) => ({ id: `${id}-episode-${i + 1}`, season: 1, episode: i + 1 })) }] : undefined,
    };
  },

  async getEpisodes(id: string): Promise<EpisodeRef[]> {
    const html = await sfText(`${BASE()}/category/${id}`);
    const block = html.match(/id="episode_page"[\s\S]*?<\/ul>/)?.[0] ?? html;
    const eps: EpisodeRef[] = [];
    const re = /href="\/category\/[^"]*?episode-(\d+)[^"]*"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(block))) {
      const n = Number(m[1]);
      if (n && !eps.some((e) => e.episode === n)) eps.push({ id: `${id}-episode-${n}`, season: 1, episode: n });
    }
    return eps.sort((a, b) => a.episode - b.episode);
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const ep = opts.episode ?? Number(mediaId.match(/episode-(\d+)$/)?.[1] ?? 1);
    const slug = mediaId.replace(/-episode-\d+$/, '');
    const html = await sfText(`${BASE()}/${slug}-episode-${ep}`);
    const streams: ResolvedStream[] = [];
    // Direct sources embedded in the player script (gogocdn etc.)
    const srcRe = /file:\s*"(https?:[^"]+\.(?:m3u8|mp4)[^"]*)"[^}]*?(?:label|quality):\s*"([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = srcRe.exec(html))) {
      streams.push({
        id: `gogo:${mediaId}:${streams.length}`,
        source: 'gogo',
        kind: m[1].includes('.mp4') ? 'mp4' : 'hls',
        url: m[1],
        quality: (/2160|4k/i.test(m[2]) ? '2160p' : /1080/.test(m[2]) ? '1080p' : /720/.test(m[2]) ? '720p' : 'unknown') as ResolvedStream['quality'],
        reliability: 0.65,
      });
    }
    // Iframe servers as fallback (megacloud / vidcloud / rapidcloud)
    const ifr = html.match(/data-video="([^"]+)"|<iframe[^>]+src="(https?:\/\/[^"]+)"/g) ?? [];
    for (const tag of ifr.slice(0, 5)) {
      const url = tag.match(/data-video="([^"]+)"(?!.*src=)/)?.[1] ?? tag.match(/src="([^"]+)"/)?.[1];
      if (!url) continue;
      streams.push({
        id: `gogo:${mediaId}:${streams.length}`,
        source: 'gogo',
        kind: 'embed',
        url: url.startsWith('//') ? `https:${url}` : url,
        quality: 'unknown',
        reliability: 0.5,
      });
    }
    return streams;
  },
};