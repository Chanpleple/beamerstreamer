import { pgTable, text, integer, jsonb, timestamp, boolean, real, primaryKey } from 'drizzle-orm/pg-core';

/** Per-source admin state + rolling health (overrides registry defaults). */
export const sources = pgTable('sources', {
  name: text('name').primaryKey(),
  enabled: boolean('enabled').notNull().default(true),
  priority: integer('priority').notNull().default(50),
  pinned: jsonb('pinned').$type<Record<string, boolean>>(),
  requests: integer('requests').notNull().default(0),
  failures: integer('failures').notNull().default(0),
  avgLatencyMs: real('avg_latency_ms').notNull().default(0),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  breakerOpenUntil: timestamp('breaker_open_until', { withTimezone: true }),
  lastFailure: text('last_failure'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Aggressive metadata/artwork/resolve cache. */
export const cache = pgTable('cache', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Anonymous users get a client-generated uuid as userId; signed-in users get better-auth ids. */
export const watchlist = pgTable(
  'watchlist',
  {
    userId: text('user_id').notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    mediaType: text('media_type').$type<'movie' | 'series' | 'anime'>().notNull(),
    title: text('title'),
    poster: text('poster'),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tmdbId] })],
);

export const watchProgress = pgTable(
  'watch_progress',
  {
    userId: text('user_id').notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    mediaType: text('media_type').$type<'movie' | 'series' | 'anime'>().notNull(),
    episodeId: text('episode_id'),
    season: integer('season'),
    episode: integer('episode'),
    positionSec: real('position_sec').notNull().default(0),
    durationSec: real('duration_sec').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tmdbId, t.episodeId] })],
);

export const ratings = pgTable(
  'ratings',
  {
    userId: text('user_id').notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    rating: real('rating').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tmdbId] })],
);

/** Imported IPTV playlists. */
export const iptvPlaylists = pgTable('iptv_playlists', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  channelCount: integer('channel_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const iptvChannels = pgTable('iptv_channels', {
  id: text('id').primaryKey(),
  playlistId: text('playlist_id').references(() => iptvPlaylists.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  url: text('url').notNull(),
  logo: text('logo'),
  group: text('group'),
  language: text('language'),
  tvgId: text('tvg_id'),
});