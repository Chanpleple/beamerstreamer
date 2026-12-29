import { and, desc, eq } from 'drizzle-orm';
import { hasDb, getDb } from './db';
import { watchlist, watchProgress, ratings } from './db/schema';
import {
  cloudGetWatchlist,
  cloudAddToWatchlist,
  cloudRemoveFromWatchlist,
  cloudGetAllProgress,
  cloudSaveProgress,
  cloudGetRatings,
  cloudSetRating,
  cloudGetFavorites,
  cloudAddFavorite,
  cloudRemoveFavorite,
  cloudGetHistory,
  cloudAddHistory,
  cloudClearHistory,
  cloudGetSettings,
  cloudSetSettings,
} from './supabase/store';

/** Supabase UUID for `sb:`-prefixed ids, else null (local/fallback path). */
function cloudUuid(userId: string): string | null {
  return userId.startsWith('sb:') ? userId.slice(3) : null;
}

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

export interface FavoriteItem {
  tmdbId: number;
  mediaType: MediaType;
  title?: string | null;
  poster?: string | null;
  addedAt?: string;
}

export interface HistoryItem {
  mediaId: number;
  mediaType: MediaType;
  episodeId?: string | null;
  watchedAt?: string;
}

export interface UserSettings {
  language: string;
  theme: string;
  autoplay: boolean;
  autoplayNext: boolean;
}

// ── In-memory fallback ──────────────────────────────────────────────────────
const mem = {
  watchlist: new Map<string, WatchlistItem[]>(),
  progress: new Map<string, Map<string, ProgressItem>>(),
  ratings: new Map<string, Map<number, number>>(),
  favorites: new Map<string, FavoriteItem[]>(),
  history: new Map<string, HistoryItem[]>(),
  settings: new Map<string, UserSettings>(),
};

// ── Watchlist ───────────────────────────────────────────────────────────────
export async function getWatchlist(userId: string): Promise<WatchlistItem[]> {
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetWatchlist(uuid);
    if (cloud) return cloud;
  }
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
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudAddToWatchlist(uuid, item))) return;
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
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudRemoveFromWatchlist(uuid, tmdbId))) return;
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
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetAllProgress(uuid);
    if (cloud) return cloud;
  }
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

export async function saveProgress(
  userId: string,
  item: ProgressItem,
  clientUpdatedAt?: number,
): Promise<void> {
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudSaveProgress(uuid, item, clientUpdatedAt))) return;
  if (hasDb()) {
    try {
      // Stale-device guard: if the stored record is newer than the client's
      // last-known update, this write comes from a stale session — keep it.
      if (clientUpdatedAt && Number.isFinite(clientUpdatedAt)) {
        const existing = await getDb()
          .select({ updatedAt: watchProgress.updatedAt })
          .from(watchProgress)
          .where(
            and(
              eq(watchProgress.userId, userId),
              eq(watchProgress.tmdbId, item.tmdbId),
              eq(watchProgress.mediaType, item.mediaType),
            ),
          )
          .limit(1);
        const existingAt = existing[0]?.updatedAt?.getTime?.() ?? NaN;
        if (Number.isFinite(existingAt) && existingAt > clientUpdatedAt + 2000) return;
      }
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
  const cur = m.get(progressKey(item));
  if (clientUpdatedAt && Number.isFinite(clientUpdatedAt) && cur?.updatedAt) {
    const existingAt = Date.parse(cur.updatedAt);
    if (Number.isFinite(existingAt) && existingAt > clientUpdatedAt + 2000) return;
  }
  m.set(progressKey(item), { ...item, updatedAt: new Date().toISOString() });
  mem.progress.set(userId, m);
}

// ── Ratings ─────────────────────────────────────────────────────────────────
export async function getRatings(userId: string): Promise<RatingItem[]> {
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetRatings(uuid);
    if (cloud) return cloud;
  }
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
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudSetRating(uuid, tmdbId, rating))) return;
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

// ── Anonymous → account merge ───────────────────────────────────────────────
/**
 * Merge an anonymous visitor's state into a signed-in account id.
 * Works across every backend because it only uses the public accessors.
 * Progress conflicts are resolved by most-recent `updatedAt`.
 */
export async function mergeAnonymousState(
  targetUserId: string,
  anonUserId: string | null | undefined,
): Promise<void> {
  if (!anonUserId || targetUserId === anonUserId) return;
  try {
    // Watchlist: add items the target doesn't already have.
    const [anonList, targetList] = await Promise.all([
      getWatchlist(anonUserId),
      getWatchlist(targetUserId),
    ]);
    const have = new Set(targetList.map((x) => `${x.tmdbId}:${x.mediaType}`));
    for (const item of anonList) {
      const key = `${item.tmdbId}:${item.mediaType}`;
      if (have.has(key)) continue;
      have.add(key);
      await addToWatchlist(targetUserId, {
        tmdbId: item.tmdbId,
        mediaType: item.mediaType,
        title: item.title ?? null,
        poster: item.poster ?? null,
      });
    }
    // Ratings: anonymous ratings were just made — apply them.
    for (const r of await getRatings(anonUserId)) {
      await setRating(targetUserId, r.tmdbId, r.rating);
    }
    // Progress: keep whichever record was updated most recently.
    const [anonProg, targetProg] = await Promise.all([
      getAllProgress(anonUserId),
      getAllProgress(targetUserId),
    ]);
    const byKey = new Map(targetProg.map((p) => [progressKey(p), p]));
    for (const p of anonProg) {
      const cur = byKey.get(progressKey(p));
      const anonAt = p.updatedAt ? Date.parse(p.updatedAt) : 0;
      const curAt = cur?.updatedAt ? Date.parse(cur.updatedAt) : 0;
      if (!cur || anonAt > curAt) await saveProgress(targetUserId, p);
    }
  } catch {
    // Merging is best-effort; never block sign-in on it.
  }
}

// ── Favorites ───────────────────────────────────────────────────────────
export async function getFavorites(userId: string): Promise<FavoriteItem[]> {
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetFavorites(uuid);
    if (cloud) return cloud;
  }
  return [...(mem.favorites.get(userId) ?? [])];
}

export async function addFavorite(
  userId: string,
  item: Omit<FavoriteItem, 'addedAt'>,
): Promise<void> {
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudAddFavorite(uuid, item))) return;
  const list = mem.favorites.get(userId) ?? [];
  if (!list.some((f) => f.tmdbId === item.tmdbId && f.mediaType === item.mediaType)) {
    list.unshift({ ...item, addedAt: new Date().toISOString() });
    mem.favorites.set(userId, list);
  }
}

export async function removeFavorite(userId: string, tmdbId: number): Promise<void> {
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudRemoveFavorite(uuid, tmdbId))) return;
  const list = (mem.favorites.get(userId) ?? []).filter((f) => f.tmdbId !== tmdbId);
  mem.favorites.set(userId, list);
}

// ── History ────────────────────────────────────────────────────────────
export async function getHistory(userId: string, limit = 100): Promise<HistoryItem[]> {
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetHistory(uuid, limit);
    if (cloud) return cloud;
  }
  return [...(mem.history.get(userId) ?? [])].slice(0, limit);
}

export async function addHistoryItem(
  userId: string,
  mediaId: number,
  mediaType: MediaType,
  episodeId?: string | null,
): Promise<void> {
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudAddHistory(uuid, mediaId, mediaType, episodeId))) return;
  const list = mem.history.get(userId) ?? [];
  list.unshift({
    mediaId,
    mediaType,
    episodeId: episodeId ?? null,
    watchedAt: new Date().toISOString(),
  });
  mem.history.set(userId, list.slice(0, 500));
}

export async function clearHistory(userId: string): Promise<void> {
  const uuid = cloudUuid(userId);
  if (uuid && (await cloudClearHistory(uuid))) return;
  mem.history.delete(userId);
}

// ── Settings ───────────────────────────────────────────────────────────
const DEFAULT_SETTINGS: UserSettings = {
  language: 'en',
  theme: 'dark',
  autoplay: true,
  autoplayNext: true,
};

export async function getSettings(userId: string): Promise<UserSettings> {
  const uuid = cloudUuid(userId);
  if (uuid) {
    const cloud = await cloudGetSettings(uuid);
    if (cloud)
      return {
        language: cloud.language ?? DEFAULT_SETTINGS.language,
        theme: cloud.theme ?? DEFAULT_SETTINGS.theme,
        autoplay: cloud.autoplay ?? DEFAULT_SETTINGS.autoplay,
        autoplayNext: cloud.autoplayNext ?? DEFAULT_SETTINGS.autoplayNext,
      };
  }
  return mem.settings.get(userId) ?? { ...DEFAULT_SETTINGS };
}

export async function setSettings(
  userId: string,
  settings: Partial<UserSettings>,
): Promise<UserSettings> {
  const merged = { ...(await getSettings(userId)), ...settings };
  const uuid = cloudUuid(userId);
  if (uuid) {
    const ok = await cloudSetSettings(uuid, {
      language: merged.language,
      theme: merged.theme,
      autoplay: merged.autoplay,
      autoplayNext: merged.autoplayNext,
    });
    if (ok) return merged;
  }
  mem.settings.set(userId, merged);
  return merged;
}