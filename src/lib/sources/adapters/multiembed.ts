import { defineEmbed } from './embed';

/**
 * MultiEmbed — IMDb-first (falls back to TMDB). Redirects to streamingnow.mov.
 * Confirmed reachable.
 */
export const multiembedAdapter = defineEmbed({
  name: 'multiembed',
  baseUrl: process.env.MULTIEMBED_BASE ?? 'https://multiembed.mov',
  movie: (id, opts) => `/?video_id=${opts?.imdbId ?? id}&autoPlay=true`,
  tv: (id, s, e, opts) => `/?video_id=${opts?.imdbId ?? id}&s=${s}&e=${e}&autoPlay=true`,
  reliability: 0.7,
});