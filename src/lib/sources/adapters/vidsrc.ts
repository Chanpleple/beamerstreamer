import { defineEmbed } from './embed';

/** Vidsrc — multi-quality embeds, auto-selects server. Confirmed reachable. */
export const vidsrcAdapter = defineEmbed({
  name: 'vidsrc',
  baseUrl: process.env.VIDSRC_BASE ?? 'https://vidsrc.to',
  movie: (id) => `/embed/movie/${id}?auto=1`,
  tv: (id, s, e) => `/embed/tv/${id}?s=${s}&e=${e}&auto=1`,
});