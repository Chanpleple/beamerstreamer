/**
 * Bundled demo catalog — used when TMDB_API_KEY is not configured so the
 * app is fully functional out of the box (with a "DEMO" badge in the UI).
 * Artwork comes from the public Cinemeta/MetaHub CDN and TMDB image URLs
 * (both keyless). When an entry has no poster the UI falls back to a
 * deterministic gradient card derived from the title.
 */

const METAHUB = (imdbId: string) =>
  `https://images.metahub.space/poster/large/${imdbId}/img`;

/** Keyless poster artwork for every demo title, keyed by TMDB id. */
export const DEMO_POSTERS: Record<number, string> = {
  27205: METAHUB('tt1375666'), // Inception
  155: METAHUB('tt0468569'), // The Dark Knight
  680: METAHUB('tt0110912'), // Pulp Fiction
  238: METAHUB('tt0068646'), // The Godfather
  120: METAHUB('tt0120737'), // Fellowship of the Ring
  13: METAHUB('tt0109830'), // Forrest Gump
  603: METAHUB('tt0133093'), // The Matrix
  157336: METAHUB('tt0816692'), // Interstellar
  278: METAHUB('tt0111161'), // Shawshank
  19995: METAHUB('tt0499549'), // Avatar
  1399: METAHUB('tt0944947'), // Game of Thrones
  1396: METAHUB('tt0903747'), // Breaking Bad
  94997: METAHUB('tt11198330'), // House of the Dragon
  76479: METAHUB('tt1190634'), // The Boys
  66732: METAHUB('tt4574334'), // Stranger Things
  60059: METAHUB('tt3032476'), // Better Call Saul
  94605: METAHUB('tt11126994'), // Arcane
  37854: METAHUB('tt0388629'), // One Piece
  85937: 'https://image.tmdb.org/t/p/w500/xUfRZu2mi8jH6SzQEJGP6tjBuYj.jpg', // Attack on Titan
  31910: 'https://image.tmdb.org/t/p/w500/kV27j3Nz4d5z8u6mN3EJw9RiLg2.jpg', // FMA: Brotherhood
};

/** Poster URL for a demo title, or undefined (UI shows a gradient fallback). */
export function demoPoster(tmdbId: number): string | undefined {
  return DEMO_POSTERS[tmdbId];
}

export interface DemoTitle {
  tmdbId: number;
  title: string;
  year?: number;
  mediaType: 'movie' | 'series' | 'anime';
  synopsis: string;
  rating?: number;
  genres: string[];
}

export const DEMO_TITLES: DemoTitle[] = [
  {
    tmdbId: 27205,
    title: 'Inception',
    year: 2010,
    mediaType: 'movie',
    rating: 8.4,
    genres: ['Sci-Fi', 'Action', 'Thriller'],
    synopsis:
      'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea into the mind of a C.E.O.',
  },
  {
    tmdbId: 155,
    title: 'The Dark Knight',
    year: 2008,
    mediaType: 'movie',
    rating: 8.5,
    genres: ['Action', 'Crime', 'Drama'],
    synopsis:
      'When the Joker wreaks havoc on Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice.',
  },
  {
    tmdbId: 680,
    title: 'Pulp Fiction',
    year: 1994,
    mediaType: 'movie',
    rating: 8.5,
    genres: ['Thriller', 'Crime', 'Comedy'],
    synopsis:
      'The lives of two mob hitmen, a boxer, a gangster and his wife, and a pair of diner bandits intertwine in four tales of violence and redemption.',
  },
  {
    tmdbId: 238,
    title: 'The Godfather',
    year: 1972,
    mediaType: 'movie',
    rating: 8.7,
    genres: ['Crime', 'Drama'],
    synopsis:
      'The aging patriarch of an organized crime dynasty transfers control of his clandestine empire to his reluctant youngest son.',
  },
  {
    tmdbId: 120,
    title: 'The Lord of the Rings: The Fellowship of the Ring',
    year: 2001,
    mediaType: 'movie',
    rating: 8.4,
    genres: ['Fantasy', 'Adventure', 'Action'],
    synopsis:
      'A meek hobbit of the Shire and eight companions set out on a journey to Mount Doom to destroy the One Ring and the dark lord Sauron.',
  },
  {
    tmdbId: 13,
    title: 'Forrest Gump',
    year: 1994,
    mediaType: 'movie',
    rating: 8.5,
    genres: ['Comedy', 'Drama', 'Romance'],
    synopsis:
      'The presidencies of Kennedy and Johnson, the Vietnam War, and other historical events unfold from the perspective of an Alabama man with an IQ of 75.',
  },
  {
    tmdbId: 603,
    title: 'The Matrix',
    year: 1999,
    mediaType: 'movie',
    rating: 8.2,
    genres: ['Sci-Fi', 'Action'],
    synopsis:
      'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.',
  },
  {
    tmdbId: 157336,
    title: 'Interstellar',
    year: 2014,
    mediaType: 'movie',
    rating: 8.4,
    genres: ['Adventure', 'Drama', 'Sci-Fi'],
    synopsis:
      'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\u2019s survival.',
  },
  {
    tmdbId: 278,
    title: 'The Shawshank Redemption',
    year: 1994,
    mediaType: 'movie',
    rating: 8.7,
    genres: ['Drama', 'Crime'],
    synopsis:
      'Two imprisoned men bond over a number of years, finding solace and eventual redemption through acts of common decency.',
  },
  {
    tmdbId: 19995,
    title: 'Avatar',
    year: 2009,
    mediaType: 'movie',
    rating: 7.6,
    genres: ['Fantasy', 'Sci-Fi', 'Action'],
    synopsis:
      'A marine on an alien planet becomes torn between following his orders and protecting the world he feels is his home.',
  },
  {
    tmdbId: 1399,
    title: 'Game of Thrones',
    year: 2011,
    mediaType: 'series',
    rating: 8.4,
    genres: ['Fantasy', 'Drama', 'Adventure'],
    synopsis:
      'Nine noble families fight for control over the lands of Westeros, while an ancient enemy rises after being forgotten.',
  },
  {
    tmdbId: 1396,
    title: 'Breaking Bad',
    year: 2008,
    mediaType: 'series',
    rating: 8.9,
    genres: ['Drama', 'Crime', 'Thriller'],
    synopsis:
      'A chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine with a former student.',
  },
  {
    tmdbId: 94997,
    title: 'House of the Dragon',
    year: 2022,
    mediaType: 'series',
    rating: 8.4,
    genres: ['Fantasy', 'Drama', 'Action'],
    synopsis:
      'The Targaryen dynasty at the height of its power, as the civil war for the Iron Throne begins.',
  },
  {
    tmdbId: 76479,
    title: 'The Boys',
    year: 2019,
    mediaType: 'series',
    rating: 8.4,
    genres: ['Sci-Fi', 'Action', 'Comedy'],
    synopsis:
      'A group of vigilantes set out to take down corrupt superheroes who abuse their powers.',
  },
  {
    tmdbId: 66732,
    title: 'Stranger Things',
    year: 2016,
    mediaType: 'series',
    rating: 8.6,
    genres: ['Drama', 'Fantasy', 'Horror'],
    synopsis:
      'When a young boy vanishes, a small town uncovers a mystery involving secret experiments, terrifying supernatural forces and one strange little girl.',
  },
  {
    tmdbId: 60059,
    title: 'Better Call Saul',
    year: 2015,
    mediaType: 'series',
    rating: 8.7,
    genres: ['Crime', 'Drama'],
    synopsis:
      'The trials and tribulations of criminal lawyer Jimmy McGill in the time before he established his law office in Albuquerque.',
  },
  {
    tmdbId: 94605,
    title: 'Arcane',
    year: 2021,
    mediaType: 'anime',
    rating: 8.8,
    genres: ['Animation', 'Action', 'Adventure'],
    synopsis:
      'Amid the stark discord of twin cities Piltover and Zaun, two sisters fight on rival sides of a war between magic technologies and clashing convictions.',
  },
  {
    tmdbId: 85937,
    title: 'Attack on Titan',
    year: 2013,
    mediaType: 'anime',
    rating: 8.6,
    genres: ['Animation', 'Action', 'Drama'],
    synopsis:
      'After his hometown is destroyed and his mother is killed, young Eren Yeager vows to cleanse the earth of the giant humanoid Titans.',
  },
  {
    tmdbId: 31910,
    title: 'Fullmetal Alchemist: Brotherhood',
    year: 2009,
    mediaType: 'anime',
    rating: 8.7,
    genres: ['Animation', 'Action', 'Fantasy'],
    synopsis:
      'Two brothers search for the Philosopher\u2019s Stone to restore their bodies after a failed alchemical ritual.',
  },
  {
    tmdbId: 37854,
    title: 'One Piece',
    year: 1999,
    mediaType: 'anime',
    rating: 8.8,
    genres: ['Animation', 'Adventure', 'Comedy'],
    synopsis:
      'Monkey D. Luffy sets off on an adventure with his pirate crew in hopes of finding the greatest treasure ever left by the legendary Pirate, Gol D. Roger.',
  },
];

export function demoSearch(
  query: string,
  type?: 'movie' | 'series' | 'anime',
): {
  id: string;
  title: string;
  year?: number;
  mediaType: 'movie' | 'series' | 'anime';
  tmdbId: number;
  poster?: string;
  source: string;
}[] {
  const q = query.trim().toLowerCase();
  return DEMO_TITLES.filter(
    (t) =>
      (!q || t.title.toLowerCase().includes(q)) && (!type || t.mediaType === type),
  )
    .slice(0, 12)
    .map((t) => ({
      id: `${t.mediaType === 'movie' ? 'movie' : 'tv'}-${t.tmdbId}`,
      title: t.title,
      year: t.year,
      mediaType: t.mediaType,
      tmdbId: t.tmdbId,
      poster: demoPoster(t.tmdbId),
      source: 'tmdb-demo',
    }));
}

export function demoDetails(id: string): {
  tmdbId?: number;
  title: string;
  year?: number;
  synopsis?: string;
  rating?: number;
  mediaType: 'movie' | 'series' | 'anime';
  poster?: string;
  genres?: string[];
} | null {
  const m = id.match(/^(movie|tv)-(\d+)$/);
  if (!m) return null;
  const t = DEMO_TITLES.find((x) => String(x.tmdbId) === m[2]);
  if (!t) return null;
  return {
    tmdbId: t.tmdbId,
    title: t.title,
    year: t.year,
    synopsis: t.synopsis,
    rating: t.rating,
    mediaType: t.mediaType,
    poster: demoPoster(t.tmdbId),
    genres: t.genres,
  };
}