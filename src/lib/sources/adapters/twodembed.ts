import { defineEmbed } from './embed';

/**
 * 2Embed — TMDB-based embeds. Returns 403 to some datacenter IPs; works fine
 * from residential lines. The circuit breaker auto-skips it where blocked.
 */
export const twodembedAdapter = defineEmbed({
  name: '2embed',
  baseUrl: process.env.TWOEMBED_BASE ?? 'https://www.2embed.cc',
  movie: (id) => `/embed/${id}`,
  tv: (id, s, e) => `/embedtv/${id}&s=${s}&e=${e}`,
  reliability: 0.55,
});