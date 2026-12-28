import type { SourceAdapter, SearchHit, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfText } from '../http';

/**
 * Newznab — Usenet bridge (NZBGet/SABnzbd/DogNZB/Sick-Beard compatible API).
 * Configure NEWZNAB_URL + NEWZNAB_APIKEY; without them the adapter is inert.
 * Returns `nzb:` URLs; the app shell proxies them through a Usenet downloader
 * or external handler when configured.
 */
function config(): { url: string; key: string } | null {
  const url = process.env.NEWZNAB_URL;
  const key = process.env.NEWZNAB_APIKEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

function tag(xml: string, name: string): string | undefined {
  return xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1]?.trim();
}

function qualityOf(text: string): Quality {
  if (/2160|4k|uhd/i.test(text)) return '2160p';
  if (/1080/.test(text)) return '1080p';
  if (/720/.test(text)) return '720p';
  if (/480/.test(text)) return '480p';
  return 'unknown';
}

function yearOf(text: string): number | undefined {
  const m = text.match(/(?:^|\s|\(|\[)(19\d{2}|20\d{2})/);
  return m ? Number(m[1]) : undefined;
}

export const newznabAdapter: SourceAdapter = {
  name: 'newznab',
  tags: ['movie', 'series', 'usenet'],
  languages: ['en'],
  reliability: 0.65,

  async search(query: string): Promise<SearchHit[]> {
    const cfg = config();
    if (!cfg) return [];
    const xml = await sfText(`${cfg.url}/api?t=search&q=${encodeURIComponent(query)}&apikey=${cfg.key}&limit=25`, { timeoutMs: 15_000 });
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    const out: SearchHit[] = [];
    for (const item of items.slice(0, 15)) {
      const title = tag(item, 'title') ?? '';
      out.push({
        id: tag(item, 'guid') ?? title,
        title: title.replace(/<[^>]+>/g, ''),
        year: yearOf(title),
        mediaType: /s\d{2}e\d{2}/i.test(title) ? 'series' : 'movie',
        source: 'newznab',
      });
    }
    return out;
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const cfg = config();
    if (!cfg) return [];
    const query = (opts.imdbId ?? opts.title ?? mediaId).trim();
    const xml = await sfText(`${cfg.url}/api?t=search&q=${encodeURIComponent(query)}&apikey=${cfg.key}&limit=25`, { timeoutMs: 15_000 });
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    const wanted = opts.quality;
    return items
      .map((item) => {
        const title = tag(item, 'title') ?? '';
        const enclosure = item.match(/<enclosure[^>]*url="([^"]+)"[^>]*size="(\d+)"/);
        const guid = tag(item, 'guid') ?? '';
        return { title, url: enclosure?.[1] ?? guid, size: Number(enclosure?.[2] ?? 0) };
      })
      .filter((it) => it.url)
      .filter((it) => (wanted ? qualityOf(it.title) === wanted : true))
      .slice(0, 8)
      .map((it, i) => ({
        id: `newznab:${i}:${it.url}`,
        source: 'newznab',
        kind: 'mp4' as const, // NZB payloads are proxied/extracted server-side
        url: it.url,
        quality: qualityOf(it.title),
        sizeBytes: it.size || undefined,
        reliability: 0.6,
        meta: { provider: 'newznab', nzb: true, title: it.title },
      }));
  },
};