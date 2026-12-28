import { and, desc, eq } from 'drizzle-orm';
import { hasDb, getDb } from './db';
import { watchlist, watchProgress, ratings } from './db/schema';

/**
 * Per-user state (watchlist / progress / ratings).
 * Uses Postgres when DATABASE_URL is configured; otherwise falls back to an
 * in-memory store so the app is fully functional out of the box (data lives
 * until the process restarts).
 */

type MediaType = 'movie' | 'series' | 'anime';

export interface WatchlistItem {
  tmdbId: number;
  mediaType: MediaType;
  title?: string | null;
  poster?: string | null;
  addedAt?: string;
}

export interface ProgressItem {
  tmdbId: number;
  mediaType: MediaType;
  episodeId?: string | null;
  season?: number | null;
  episode?: number | null;
  positionSec: number;
  durationSec: number;
  updatedAt?: string;
}

export interface RatingItem {
  tmdbId: number;
  rating: number;
}

// ── In-memory fallback ──────────────────────────────────────────────────────
const mem = {
  watchlist: new Map<string, WatchlistItem[]>(),
  progress: new Map<string, Map<string, ProgressItem>>(),
  ratings: new Map<string, Map<number, number>>(),
};

// ── Watchlist ───────────────────────────────────────────────────────────────
export async function getWatchlist(userId: string): Promise<WatchlistItem[]> {
  if (hasDb()) {
    try {
      const rows = await getDb()
        .select()
        .from(watchlist)
        .where(eq(watchlist.userId, userId))
        .orderBy(desc(watchlist.addedAt));
      return rows.map((r) => ({
        tmdbId: r.tmdbId,
        mediaType: r.mediaType as MediaType,
        title: r.title,
        poster: r.poster,
        addedAt: r.addedAt?.toISOString(),
      }));
    } catch {
      /* fall through */
    }
  }
  return mem.watchlist.get(userId) ?? [];
}

export async function addToWatchlist(
  userId: string,
  item: Omit<WatchlistItem, 'addedAt'>,
): Promise<void> {
  if (hasDb()) {
    try {
      await getDb()
        .insert(watchlist)
        .values({
          userId,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
          title: item.title ?? null,
          poster: item.poster ?? null,
        })
        .onConflictDoNothing();
      return;
    } catch {
      /* fall through */
    }
  }
  const list = mem.watchlist.get(userId) ?? [];
  if (!list.some((x) => x.tmdbId === item.tmdbId)) {
    list.unshift({ ...item, addedAt: new Date().toISOString() });
    mem.watchlist.set(userId, list);
  }
}

export async function removeFromWatchlist(userId: string, tmdbId: number): Promise<void> {
  if (hasDb()) {
    try {
      await getDb()
        .delete(watchlist)
        .where(and(eq(watchlist.userId, userId), eq(watchlist.tmdbId, tmdbId)));
      return;
    } catch {
      /* fall through */
    }
  }
  const list = (mem.watchlist.get(userId) ?? []).filter((x) => x.tmdbId !== tmdbId);
  mem.watchlist.set(userId, list);
}

// ── Progress (continue watching) ────────────────────────────────────────────
function progressKey(p: Pick<ProgressItem, 'tmdbId' | 'episodeId'>): string {
  return `${p.tmdbId}:${p.episodeId ?? 'movie'}`;
}

export async function getAllProgress(userId: string): Promise<ProgressItem[]> {
  if (hasDb()) {
    try {
      const rows = await getDb()
        .select()
        .from(watchProgress)
        .where(eq(watchProgress.userId, userId))
        .orderBy(desc(watchProgress.updatedAt));
      return rows.map((r) => ({
        tmdbId: r.tmdbId,
        mediaType: r.mediaType as MediaType,
        episodeId: r.episodeId,
        season: r.season,
        episode: r.episode,
        positionSec: r.positionSec,
        durationSec: r.durationSec,
        updatedAt: r.updatedAt?.toISOString(),
      }));
    } catch {
      /* fall through */
    }
  }
  return [...(mem.progress.get(userId)?.values() ?? [])];
}

export async function saveProgress(userId: string, item: ProgressItem): Promise<void> {
  if (hasDb()) {
    try {
      await getDb()
        .insert(watchProgress)
        .values({
          userId,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
          episodeId: item.episodeId ?? null,
          season: item.season ?? null,
          episode: item.episode ?? null,
          positionSec: item.positionSec,
          durationSec: item.durationSec,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [watchProgress.userId, watchProgress.tmdbId, watchProgress.episodeId],
          set: {
            positionSec: item.positionSec,
            durationSec: item.durationSec,
            season: item.season ?? null,
            episode: item.episode ?? null,
            updatedAt: new Date(),
          },
        });
      return;
    } catch {
      /* fall through */
    }
  }
  const m = mem.progress.get(userId) ?? new Map<string, ProgressItem>();
  m.set(progressKey(item), { ...item, updatedAt: new Date().toISOString() });
  mem.progress.set(userId, m);
}

// ── Ratings ─────────────────────────────────────────────────────────────────
export async function getRatings(userId: string): Promise<RatingItem[]> {
  if (hasDb()) {
    try {
      const rows = await getDb()
        .select()
        .from(ratings)
        .where(eq(ratings.userId, userId));
      return rows.map((r) => ({ tmdbId: r.tmdbId, rating: r.rating }));
    } catch {
      /* fall through */
    }
  }
  return [...(mem.ratings.get(userId)?.entries() ?? [])].map(([tmdbId, rating]) => ({
    tmdbId,
    rating,
  }));
}

export async function setRating(userId: string, tmdbId: number, rating: number): Promise<void> {
  if (hasDb()) {
    try {
      await getDb()
        .insert(ratings)
        .values({ userId, tmdbId, rating, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [ratings.userId, ratings.tmdbId],
          set: { rating, updatedAt: new Date() },
        });
      return;
    } catch {
      /* fall through */
    }
  }
  const m = mem.ratings.get(userId) ?? new Map<number, number>();
  m.set(tmdbId, rating);
  mem.ratings.set(userId, m);
}