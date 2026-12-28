import { defineEmbed } from './embed';

/**
 * VidFast — redirects vidfast.pro → vidfast.vc. Confirmed reachable.
 */
export const vidfastAdapter = defineEmbed({
  name: 'vidfast',
  baseUrl: process.env.VIDFAST_BASE ?? 'https://vidfast.pro',
  movie: (id) => `/movie/${id}`,
  tv: (id, s, e) => `/tv/${id}/${s}/${e}`,
  reliability: 0.75,
});