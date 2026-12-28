import { defineEmbed } from './embed';

/** EmbedSU — reliable multi-server embeds. Confirmed reachable. */
export const embedsuAdapter = defineEmbed({
  name: 'embedsu',
  baseUrl: process.env.EMBEDSU_BASE ?? 'https://embed.su',
  movie: (id) => `/embed/movie/${id}`,
  tv: (id, s, e) => `/embed/tv/${id}/${s}/${e}`,
  reliability: 0.75,
});