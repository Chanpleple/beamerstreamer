import type { SourceAdapter, SourceTag, ResolvedStream, StreamOpts, Quality } from '../types';

/**
 * Generic embed-adapter template — a new embed host is ~20 lines:
 *
 *   export const myhostAdapter = defineEmbed({
 *     name: 'myhost',
 *     baseUrl: 'https://myhost.example',
 *     movie: (id) => `/embed/movie/${id}`,
 *     tv: (id, s, e) => `/embed/tv/${id}/${s}/${e}`,
 *   });
 *
 * Embeds are iframe-based: the server returns the iframe URL and the player
 * renders it in a sandboxed iframe. They can't be HEAD-probed meaningfully,
 * so they rank below direct HLS/MP4/torrent streams but are excellent
 * fallbacks.
 */

export interface EmbedConfig {
  name: string;
  baseUrl: string;
  movie: (tmdbId: string, opts?: StreamOpts) => string;
  tv?: (tmdbId: string, season: number, episode: number, opts?: StreamOpts) => string;
  tags?: SourceTag[];
  languages?: string[];
  reliability?: number;
  /** Extract quality hints from a stream title when present. */
  quality?: Quality;
}

export function defineEmbed(cfg: EmbedConfig): SourceAdapter {
  const tags = cfg.tags ?? (cfg.tv ? (['movie', 'series'] as SourceTag[]) : (['movie'] as SourceTag[]));
  return {
    name: cfg.name,
    tags,
    languages: cfg.languages ?? ['en'],
    reliability: cfg.reliability ?? 0.75,
    async getStreams(mediaId: string, opts: StreamOpts = {}): Promise<ResolvedStream[]> {
      const isSeries = (opts.mediaType === 'series' || opts.mediaType === 'anime') && cfg.tv;
      const season = opts.season ?? 1;
      const episode = opts.episode ?? 1;
      let path: string;
      if (isSeries && cfg.tv) {
        path = cfg.tv(mediaId, season, episode, opts);
      } else {
        path = cfg.movie(mediaId, opts);
      }
      const url = cfg.baseUrl.replace(/\/$/, '') + path;
      return [
        {
          id: `${cfg.name}:${mediaId}:${isSeries ? `${season}x${episode}` : 'm'}`,
          source: cfg.name,
          kind: 'embed',
          url,
          quality: cfg.quality ?? 'unknown',
          reliability: 0.7,
          meta: { host: cfg.name, embed: true },
        },
      ];
    },
  };
}