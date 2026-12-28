import { defineEmbed } from './embed';

/** VidLink — clean embeds with built-in subtitle support. Confirmed reachable. */
export const vidlinkAdapter = defineEmbed({
  name: 'vidlink',
  baseUrl: process.env.VIDLINK_BASE ?? 'https://vidlink.pro',
  movie: (id) => `/movie/${id}?nextep=true&primaryColor=22d3ee`,
  tv: (id, s, e) => `/tv/${id}/${s}/${e}?primaryColor=22d3ee`,
  reliability: 0.8,
});