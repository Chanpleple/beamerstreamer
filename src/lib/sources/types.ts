/**
 * Core source-adapter contract.
 * Every stream provider (embed sites, torrent indexers, IPTV, anime CDNs…)
 * implements SourceAdapter. Adding a new source should be ~20 lines using
 * `defineEmbed()` from ./embed.
 */

export type SourceTag =
  | 'movie'
  | 'series'
  | 'anime'
  | 'live'
  | 'subtitles'
  | 'metadata'
  | 'torrent'
  | 'usenet';

export type StreamKind = 'hls' | 'dash' | 'mp4' | 'embed' | 'torrent';

export interface StreamSub {
  url: string;
  lang: string;
  label?: string;
}

export interface ResolvedStream {
  /** Stable id used for fallback ordering. */
  id: string;
  source: string;
  kind: StreamKind;
  /** Playback URL. For `embed` this is an iframe URL; for `torrent` a magnet. */
  url: string;
  quality: Quality;
  /** Bytes (torrent size or estimated). Used for bitrate ranking. */
  sizeBytes?: number;
  seeders?: number;
  /** File index within a multi-file torrent (set by torrent adapter). */
  fileIndex?: number;
  headers?: Record<string, string>;
  subtitles?: StreamSub[];
  /** 0..1 adapter-reported confidence; combined with source reliability. */
  reliability?: number;
  /** Extra hints for the player (e.g. embed extractor id). */
  meta?: Record<string, unknown>;
}

export type Quality = '480p' | '720p' | '1080p' | '2160p' | '4k' | 'unknown';

export const QUALITY_RANK: Record<Quality, number> = {
  '480p': 1,
  '720p': 2,
  '1080p': 3,
  '2160p': 4,
  '4k': 4,
  unknown: 0,
};

export interface SearchHit {
  /** TMDB id when known — the dedupe key of the resolver pipeline. */
  tmdbId?: number;
  /** Source-native id (used by getDetails/getEpisodes/getStreams). */
  id: string;
  title: string;
  year?: number;
  mediaType: 'movie' | 'series' | 'anime';
  poster?: string;
  genres?: string[];
  /** AniList / TVDB / source-native cross ids. */
  anilistId?: number;
  tvdbId?: number;
  imdbId?: string;
  source: string;
}

export interface EpisodeRef {
  id: string;
  season: number;
  episode: number;
  title?: string;
  thumb?: string;
  aired?: string;
}

export interface TitleDetails {
  tmdbId?: number;
  anilistId?: number;
  tvdbId?: number;
  imdbId?: string;
  title: string;
  year?: number;
  synopsis?: string;
  poster?: string;
  backdrop?: string;
  rating?: number;
  mediaType: 'movie' | 'series' | 'anime';
  seasons?: { season: number; episodes: EpisodeRef[] }[];
}

export interface StreamOpts {
  episodeId?: string;
  quality?: Quality;
  /** Provided by the resolver from the metadata layer. */
  mediaType?: 'movie' | 'series' | 'anime';
  title?: string;
  year?: number;
  imdbId?: string;
  anilistId?: number;
  tvdbId?: number;
  season?: number;
  episode?: number;
}

export interface SourceAdapter {
  name: string;
  tags: SourceTag[];
  languages: string[];
  /** Static prior 0..1; live health score adjusts it. */
  reliability: number;
  search?(query: string, opts?: { type?: 'movie' | 'series' | 'anime' }): Promise<SearchHit[]>;
  getDetails?(id: string): Promise<TitleDetails | null>;
  getEpisodes?(id: string): Promise<EpisodeRef[]>;
  getStreams?(mediaId: string, opts?: StreamOpts): Promise<ResolvedStream[]>;
  getSubtitles?(id: string): Promise<StreamSub[]>;
}

export interface AdapterHealth {
  name: string;
  enabled: boolean;
  priority: number;
  /** Rolling stats, refreshed by the health dashboard. */
  requests: number;
  failures: number;
  avgLatencyMs: number;
  lastFailure?: string;
  consecutiveFailures: number;
  breakerOpenUntil?: number;
}