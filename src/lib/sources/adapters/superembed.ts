import { defineEmbed } from './embed';

/**
 * SuperEmbed — DNS-dead from some networks at time of writing; base URL is
 * env-configurable so self-hosters can point it at a live mirror.
 */
export const superembedAdapter = defineEmbed({
  name: 'superembed',
  baseUrl: process.env.SUPEREMBED_BASE ?? 'https://superembed.site',
  movie: (id, opts) => `/embed/movie?tmdb=${id}${opts?.imdbId ? `&imdb=${opts.imdbId}` : ''}`,
  tv: (id, s, e, opts) => `/embed/tv?tmdb=${id}&s=${s}&e=${e}${opts?.imdbId ? `&imdb=${opts.imdbId}` : ''}`,
  reliability: 0.5,
});