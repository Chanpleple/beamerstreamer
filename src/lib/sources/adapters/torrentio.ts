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
  behaviorHints?: { filename?: string };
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
      .filter((s) => s.infoHash)
      .map((s, i) => {
        const label = `${s.name ?? ''} ${s.title ?? ''}`;
        return {
          id: `torrentio:${imdb}:${type === 'series' ? `${opts.season ?? 1}x${opts.episode ?? 1}` : 'm'}:${i}`,
          source: 'torrentio',
          kind: 'torrent' as const,
          url: s.url ?? `magnet:?xt=urn:btih:${s.infoHash}`,
          quality: qualityOf(label),
          sizeBytes: s.size,
          seeders: s.seeders,
          fileIndex: s.fileIdx,
          reliability: 0.85,
          meta: {
            infoHash: s.infoHash,
            fileIdx: s.fileIdx ?? 0,
            filename: s.behaviorHints?.filename,
            name: s.name,
          },
        };
      });
  },
};