import type { SourceAdapter, SearchHit, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfText } from '../http';

/**
 * 1337x — HTML scraper (Cloudflare-gated on some IPs; breaker auto-skips).
 * Torrent detail pages expose a magnet link + seeders.
 */
const BASE = () => process.env.X1337_BASE ?? 'https://1337x.to';

interface Found {
  id: string;
  title: string;
  seeders: number;
  size: string;
  imdbId?: string;
}

function qualityOf(text: string): Quality {
  if (/2160|4k/i.test(text)) return '2160p';
  if (/1080/.test(text)) return '1080p';
  if (/720/.test(text)) return '720p';
  if (/480/.test(text)) return '480p';
  return 'unknown';
}

async function searchRaw(query: string, type?: 'movie' | 'series'): Promise<Found[]> {
  const cat = type === 'series' ? '1_18_0' : '1_200_0';
  const html = await sfText(`${BASE()}/search/${encodeURIComponent(query)}/1/${cat}/`);
  const out: Found[] = [];
  // rows: <a href="/torrent/12345/title-slug/">Title</a> ... <td class="coll-2 seeds">NNN</td> ... <td class="coll-4">SIZE</td>
  const rowRe = /<a href="\/torrent\/(\d+)\/[^"]*"[^>]*>([\s\S]*?)<\/a>[\s\S]*?coll-2 seeds">([\d,]+)[\s\S]*?coll-4[^>]*>([^<]+)</g;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(html)) && out.length < 15) {
    out.push({
      id: m[1],
      title: m[2].replace(/<[^>]+>/g, '').trim(),
      seeders: Number(m[3].replace(/,/g, '')),
      size: m[4].trim(),
      imdbId: m[2].match(/(tt\d{6,})/)?.[1],
    });
  }
  return out;
}

function sizeToBytes(size: string): number | undefined {
  const m = size.match(/([\d.]+)\s*(KiB|MiB|GiB|GB)/i);
  if (!m) return undefined;
  const mult = /gib/i.test(m[2]) ? 1024 ** 3 : /gb/i.test(m[2]) ? 1e9 : /mib/i.test(m[2]) ? 1024 ** 2 : 1e6;
  return Math.round(Number(m[1]) * mult);
}

export const x1337Adapter: SourceAdapter = {
  name: '1337x',
  tags: ['movie', 'series', 'anime', 'torrent'],
  languages: ['en'],
  reliability: 0.5,

  async search(query: string, opts?: { type?: 'movie' | 'series' }): Promise<SearchHit[]> {
    const rows = await searchRaw(query, opts?.type);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      mediaType: opts?.type === 'series' ? 'series' : 'movie',
      imdbId: r.imdbId,
      source: '1337x',
    }));
  },

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    // mediaId here is a search query built by the resolver (title + year) when
    // no imdb id is known; prefer imdb id if provided.
    const query = opts.imdbId ?? opts.title ?? mediaId;
    const rows = await searchRaw(query, opts.mediaType === 'series' ? 'series' : 'movie');
    const streams: ResolvedStream[] = [];
    for (const r of rows.slice(0, 6)) {
      try {
        const html = await sfText(`${BASE()}/torrent/${r.id}/x/`);
        const magnet = html.match(/href="(magnet:\?[^"]+)"/)?.[1];
        if (!magnet) continue;
        streams.push({
          id: `1337x:${r.id}`,
          source: '1337x',
          kind: 'torrent',
          url: magnet.replace(/&amp;/g, '&'),
          quality: qualityOf(r.title),
          sizeBytes: sizeToBytes(r.size),
          seeders: r.seeders,
          reliability: 0.55,
          meta: { provider: '1337x', title: r.title },
        });
      } catch {
        /* skip broken row */
      }
    }
    return streams;
  },
};