import type { SourceAdapter, SearchHit, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfJson } from '../http';

/**
 * Jackett — bridge to 500+ torrent indexers (Prowlarr-compatible API).
 * Configure JACKETT_URL + JACKETT_APIKEY; without them the adapter is inert.
 */
function config(): { url: string; key: string } | null {
  const url = process.env.JACKETT_URL;
  const key = process.env.JACKETT_APIKEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

interface JackettResult {
  Title: string;
  Guid?: string;
  MagnetUrl?: string;
  Details?: string;
  Link?: string;
  Size?: number;
  Seeders?: number;
  Peers?: number;
}

function qualityOf(text: string): Quality {
  if (/2160|4k|uhd/i.test(text)) return '2160p';
  if (/1080/.test(text)) return '1080p';
  if (/720/.test(text)) return '720p';
  if (/480/.test(text)) return '480p';
  return 'unknown';
}

function yearOf(text: string): number | undefined {
  const m = text.match(/(?:^|\s|\[|\()(19\d{2}|20\d{2})(?:\s|\]|\)|$|[^\d])/);
  return m ? Number(m[1]) : undefined;
}

export const jackettAdapter: SourceAdapter = {
  name: 'jackett',
  tags: ['movie', 'series', 'anime', 'torrent'],
  languages: ['en'],
  reliability: 0.7,

  async search(query: string): Promise<SearchHit[]> {
    const cfg = config();
    if (!cfg) return [];
    const data = await sfJson<{ Results?: JackettResult[] }>(
      `${cfg.url}/api/v2.0/indexers/all/results?tatrix=jackett&apikey=${cfg.key}&Query=${encodeURIComponent(query)}`,
      { timeoutMs: 15_000 },
    );
    const results: JackettResult[] = data?.Results ?? [];
    const byTitle = new Map<string, SearchHit>();
    for (const r of results.slice(0, 40)) {
      const year = yearOf(r.Title);
      const title = r.Title.replace(/\s*[\[(].*?\]?\)?\s*(19\d{2}|20\d{2})\s*$/, '').trim();
      if (!byTitle.has(title)) {
        byTitle.set(title, {
          id: r.Guid ?? r.Details ?? r.Title,
          title,
          year,
          mediaType: /s\d{2}e\d{2}|season/i.test(r.Title) ? 'series' : 'movie',
          source: 'jackett',
        });
      }
    }
    return [...byTitle.values()].slice(0, 12);
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const cfg = config();
    if (!cfg) return [];
    const query = (opts.imdbId ?? opts.title ?? mediaId).trim();
    const data = await sfJson<{ Results?: JackettResult[] }>(
      `${cfg.url}/api/v2.0/indexers/all/results?tatrix=jackett&apikey=${cfg.key}&Query=${encodeURIComponent(query)}`,
      { timeoutMs: 15_000 },
    );
    const results: JackettResult[] = data?.Results ?? [];
    const wanted = opts.quality;
    return results
      .filter((r) => r.MagnetUrl)
      .filter((r) => (wanted ? qualityOf(r.Title) === wanted : true))
      .sort((a, b) => (b.Seeders ?? 0) - (a.Seeders ?? 0))
      .slice(0, 8)
      .map((r, i) => ({
        id: `jackett:${r.Guid ?? i}:${i}`,
        source: 'jackett',
        kind: 'torrent' as const,
        url: r.MagnetUrl!,
        quality: qualityOf(r.Title),
        sizeBytes: r.Size,
        seeders: r.Seeders,
        reliability: 0.7,
        meta: { provider: 'jackett', title: r.Title },
      }));
  },
};