import type { SourceAdapter, ResolvedStream, StreamOpts, Quality } from '../types';
import { sfJson } from '../http';

/**
 * Torrentio — Stremio-compatible addon; returns torrents with infoHash +
 * fileIdx, which our server-side WebTorrent streamer serves progressively.
 * Public instance, no key. Streams include seeders, size and quality tags.
 */
const BASES = () => (process.env.TORRENTIO_BASE ?? 'https://torrentio.strem.fun').split(',').map((s) => s.trim());

interface TorrentioResp {
  streams?: TorrentioStream[];
}

interface TorrentioStream {
  name?: string;
  title?: string;
  infoHash?: string;
  fileIdx?: number;
  url?: string;
  size?: number;
  seeders?: number;
  sources?: string[];
  behaviorHints?: { filename?: string };
}

const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://tracker.torrent.eu.org:451/announce',
];

/**
 * Current Torrentio responses embed seeders/size as emoji text inside the
 * title ("👤 322 💾 8.91 GB ⚙️ 1337x") instead of dedicated fields — parse
 * both shapes so the UI shows accurate numbers.
 */
function parseSeeders(title: string, fallback?: number): number | undefined {
  if (typeof fallback === 'number' && !Number.isNaN(fallback)) return fallback;
  const m = /👤\s*([\d.,]+)\s*(k)?/i.exec(title ?? '');
  if (!m) return undefined;
  const n = parseFloat(m[1].replace(',', ''));
  return m[2] ? Math.round(n * 1000) : Math.round(n);
}

function parseSize(title: string, fallback?: number): number | undefined {
  if (typeof fallback === 'number' && !Number.isNaN(fallback)) return fallback;
  const m = /💾\s*([\d.,]+)\s*(GB|MB|TB)/i.exec(title ?? '');
  if (!m) return undefined;
  const n = parseFloat(m[1].replace(',', ''));
  const unit = m[2].toUpperCase();
  return Math.round(n * 1024 * (unit === 'TB' ? 1024 * 1024 : unit === 'GB' ? 1024 : 1));
}

function buildMagnet(infoHash: string, trackers?: string[]): string {
  const trs = (trackers ?? [])
    .filter((s) => s.startsWith('tracker:') || s.startsWith('dht:'))
    .map((s) => s.slice(s.indexOf(':') + 1))
    .filter((u) => u.startsWith('udp://') || u.startsWith('http://') || u.startsWith('https://') || u.startsWith('wss://'))
    .slice(0, 15);
  const list = trs.length > 0 ? trs : DEFAULT_TRACKERS;
  return `magnet:?xt=urn:btih:${infoHash}&tr=${list.map((u) => encodeURIComponent(u).replace(/%3A/g, ':').replace(/%2F/g, '/')).join('&tr=')}`;
}

function qualityOf(text: string): Quality {
  if (/2160p|4k|uhd/i.test(text)) return '2160p';
  if (/1080p/i.test(text)) return '1080p';
  if (/720p/i.test(text)) return '720p';
  if (/480p/i.test(text)) return '480p';
  return 'unknown';
}

export const torrentioAdapter: SourceAdapter = {
  name: 'torrentio',
  tags: ['movie', 'series', 'anime', 'torrent'],
  languages: ['en'],
  reliability: 0.9,

  async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
    const imdb = opts.imdbId ?? (mediaId.startsWith('tt') ? mediaId : null);
    if (!imdb) return [];
    const type = opts.mediaType === 'movie' ? 'movie' : 'series';
    const id = type === 'series' ? `${imdb}:${opts.season ?? 1}:${opts.episode ?? 1}` : imdb;
    const results: TorrentioStream[] = [];
    for (const base of BASES()) {
      try {
        const data = await sfJson<TorrentioResp>(`${base}/stream/${type}/${id}.json`, { timeoutMs: 12_000 });
        results.push(...(data?.streams ?? []));
      } catch {
        /* try next base */
      }
    }
    return results
      .map((s, i) => (s.infoHash ? { s, i } : null))
      .filter((x): x is { s: NonNullable<typeof results[number]>; i: number } => x !== null)
      .map(({ s, i }) => {
        const title = s.title ?? '';
        const label = `${s.name ?? ''} ${title}`;
        return {
          id: `torrentio:${imdb}:${type === 'series' ? `${opts.season ?? 1}x${opts.episode ?? 1}` : 'm'}:${i}`,
          source: 'torrentio',
          kind: 'torrent' as const,
          url: s.url ?? buildMagnet(s.infoHash!, s.sources),
          quality: qualityOf(label),
          sizeBytes: parseSize(title, s.size),
          seeders: parseSeeders(title, s.seeders),
          fileIndex: s.fileIdx,
          reliability: 0.85,
          meta: {
            infoHash: s.infoHash,
            fileIdx: s.fileIdx ?? 0,
            filename: s.behaviorHints?.filename,
            name: s.name,
            trackers: s.sources?.filter((x) => x.startsWith('tracker:')).length,
          },
        };
      });
  },
};