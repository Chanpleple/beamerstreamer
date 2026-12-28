import type { SourceAdapter, SearchHit, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfText } from '../http';

/**
 * EZTV — TV-only. The old eztvapi.re API is flaky; we scrape the search page
 * and fetch magnet + seeders from each torrent detail page.
 */
const BASE = () => process.env.EZTV_BASE ?? 'https://eztv.re';

interface Found {
  id: string;
  title: string;
  seeders: number;
  size: string;
}

function qualityOf(text: string): Quality {
  if (/2160|4k/i.test(text)) return '2160p';
  if (/1080/.test(text)) return '1080p';
  if (/720/.test(text)) return '720p';
  return 'unknown';
}

function sizeToBytes(size: string): number | undefined {
  const m = size.match(/([\d.]+)\s*(KiB|MiB|GiB)/i);
  if (!m) return undefined;
  const mult = /gib/i.test(m[2]) ? 1024 ** 3 : /mib/i.test(m[2]) ? 1024 ** 2 : 1e6;
  return Math.round(Number(m[1]) * mult);
}

export const eztvAdapter: SourceAdapter = {
  name: 'eztv',
  tags: ['series', 'torrent'],
  languages: ['en'],
  reliability: 0.45,

  async search(query: string): Promise<SearchHit[]> {
    const html = await sfText(`${BASE()}/search/${encodeURIComponent(query)}/`);
    const out: SearchHit[] = [];
    const re = /<a href="(\/ep\/\d+\/[^"]+)"[^>]*class="[^"]*episodes[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 12) {
      out.push({
        id: m[1].split('/')[2],
        title: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        mediaType: 'series',
        source: 'eztv',
      });
    }
    return out;
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const query = opts.imdbId
      ? opts.title ?? mediaId
      : `${opts.title ?? mediaId}${opts.season ? ` S${String(opts.season).padStart(2, '0')}` : ''}${opts.episode ? `E${String(opts.episode).padStart(2, '0')}` : ''}`;
    const html = await sfText(`${BASE()}/search/${encodeURIComponent(query.trim())}/`);
    const found: Found[] = [];
    const rowRe = /<a href="(\/ep\/(\d+)\/[^"]+)"[\s\S]*?<\/a>[\s\S]*?class="forum_data"[^>]*>[\s\S]*?<\/tr>/g;
    const seedRe = /title="Seeders[^>]*>([\d,]+)/;
    let m: RegExpExecArray | null;
    while ((m = rowRe.exec(html)) && found.length < 10) {
      const seeders = Number(m[0].match(seedRe)?.[1]?.replace(/,/g, '') ?? 0);
      const size = m[0].match(/([\d.]+\s*(?:KiB|MiB|GiB))/i)?.[1] ?? '';
      found.push({
        id: m[2],
        title: m[1].split('/').slice(3).join('/'),
        seeders,
        size,
      });
    }
    const streams: ResolvedStream[] = [];
    for (const f of found.slice(0, 5)) {
      try {
        const detail = await sfText(`${BASE()}/ep/${f.id}/`);
        const magnet = detail.match(/href="(magnet:\?[^"]+)"/)?.[1];
        if (!magnet) continue;
        streams.push({
          id: `eztv:${f.id}`,
          source: 'eztv',
          kind: 'torrent',
          url: magnet.replace(/&amp;/g, '&'),
          quality: qualityOf(f.title),
          sizeBytes: sizeToBytes(f.size),
          seeders: f.seeders,
          reliability: 0.5,
          meta: { provider: 'eztv' },
        });
      } catch {
        /* skip */
      }
    }
    return streams;
  },
};