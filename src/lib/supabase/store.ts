import { getSupabaseServerClient } from './server';
import { getSupabaseAdmin } from './admin';
import type { WatchlistItem, ProgressItem, RatingItem } from '../userstore';

/**
 * Supabase-backed cloud accessors (RLS-enforced via the cookie-scoped client).
 * Every function returns `null` when Supabase is unconfigured or the request
 * fails, letting `userstore.ts` fall through to the local fallback path.
 */

type MediaType = 'movie' | 'series' | 'anime';

interface FavoriteItem {
  tmdbId: number;
  mediaType: MediaType;
  title?: string | null;
  poster?: string | null;
  addedAt?: string;
}

interface HistoryItem {
  mediaId: number;
  mediaType: MediaType;
  episodeId?: string | null;
  watchedAt?: string;
}

interface UserSettings {
  language?: string;
  theme?: string;
  autoplay?: boolean;
  autoplayNext?: boolean;
  subtitlePrefs?: Record<string, unknown>;
  playbackPrefs?: Record<string, unknown>;
}

// ── Watchlist ───────────────────────────────────────────────────────────────
export async function cloudGetWatchlist(uuid: string): Promise<WatchlistItem[] | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('watchlist')
      .select('tmdb_id, media_type, title, poster, added_at')
      .eq('user_id', uuid)
      .order('added_at', { ascending: false });
    if (error) return null;
    return (data ?? []).map((r) => ({
      tmdbId: r.tmdb_id,
      mediaType: r.media_type as MediaType,
      title: r.title,
      poster: r.poster,
      addedAt: r.added_at ?? undefined,
    }));
  } catch {
    return null;
  }
}

export async function cloudAddToWatchlist(
  uuid: string,
  item: Omit<WatchlistItem, 'addedAt'>,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa.from('watchlist').upsert(
      {
        user_id: uuid,
        tmdb_id: item.tmdbId,
        media_type: item.mediaType,
        title: item.title ?? null,
        poster: item.poster ?? null,
      },
      { onConflict: 'user_id,media_id,media_type', ignoreDuplicates: true },
    );
    return !error;
  } catch {
    return false;
  }
}

export async function cloudRemoveFromWatchlist(uuid: string, tmdbId: number): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa
      .from('watchlist')
      .delete()
      .eq('user_id', uuid)
      .eq('tmdb_id', tmdbId);
    return !error;
  } catch {
    return false;
  }
}

// ── Progress (continue watching) ────────────────────────────────────────────
export async function cloudGetAllProgress(uuid: string): Promise<ProgressItem[] | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('watch_progress')
      .select(
        'tmdb_id, media_type, episode_id, season_number, episode_number, position_seconds, duration_seconds, completed, updated_at',
      )
      .eq('user_id', uuid)
      .order('updated_at', { ascending: false });
    if (error) return null;
    return (data ?? []).map((r) => ({
      tmdbId: r.tmdb_id,
      mediaType: r.media_type as MediaType,
      episodeId: r.episode_id,
      season: r.season_number,
      episode: r.episode_number,
      positionSec: Number(r.position_seconds),
      durationSec: Number(r.duration_seconds),
      updatedAt: r.updated_at ?? undefined,
    }));
  } catch {
    return null;
  }
}

/**
 * Save playback progress with a stale-device guard: if `clientUpdatedAt`
 * (epoch ms) is older than the stored `updated_at`, the write is skipped so
 * a lagging device cannot overwrite a newer one.
 */
export async function cloudSaveProgress(
  uuid: string,
  item: ProgressItem,
  clientUpdatedAt?: number,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    if (clientUpdatedAt && Number.isFinite(clientUpdatedAt)) {
      const { data: existing } = await supa
        .from('watch_progress')
        .select('updated_at')
        .eq('user_id', uuid)
        .eq('tmdb_id', item.tmdbId)
        .eq('media_type', item.mediaType)
        .eq('episode_id', item.episodeId ?? '')
        .maybeSingle();
      if (existing?.updated_at) {
        const existingAt = Date.parse(existing.updated_at);
        if (Number.isFinite(existingAt) && existingAt > clientUpdatedAt + 2000) {
          return true; // stored record is newer — keep it, not a failure
        }
      }
    }
    const { error } = await supa.from('watch_progress').upsert(
      {
        user_id: uuid,
        tmdb_id: item.tmdbId,
        media_type: item.mediaType,
        episode_id: item.episodeId ?? null,
        season_number: item.season ?? 1,
        episode_number: item.episode ?? 1,
        position_seconds: item.positionSec,
        duration_seconds: item.durationSec,
        completed:
          item.durationSec > 0 && item.positionSec / item.durationSec >= 0.95
            ? true
            : undefined,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,tmdb_id,media_type,episode_id' },
    );
    // The unique index uses coalesce(episode_id,''); when episode_id is null
    // the onConflict column list won't match, so retry without it.
    if (error && !item.episodeId) {
      const { error: retryError } = await supa.from('watch_progress').insert({
        user_id: uuid,
        tmdb_id: item.tmdbId,
        media_type: item.mediaType,
        episode_id: null,
        season_number: item.season ?? 1,
        episode_number: item.episode ?? 1,
        position_seconds: item.positionSec,
        duration_seconds: item.durationSec,
        updated_at: new Date().toISOString(),
      });
      if (retryError) {
        // Likely a duplicate (movie without episode row): update explicitly.
        const { error: updError } = await supa
          .from('watch_progress')
          .update({
            position_seconds: item.positionSec,
            duration_seconds: item.durationSec,
            season_number: item.season ?? 1,
            episode_number: item.episode ?? 1,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', uuid)
          .eq('tmdb_id', item.tmdbId)
          .eq('media_type', item.mediaType)
          .is('episode_id', null);
        return !updError;
      }
      return true;
    }
    return !error;
  } catch {
    return false;
  }
}

// ── Ratings ─────────────────────────────────────────────────────────────────
export async function cloudGetRatings(uuid: string): Promise<RatingItem[] | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('user_ratings')
      .select('tmdb_id, rating')
      .eq('user_id', uuid);
    if (error) return null;
    return (data ?? []).map((r) => ({ tmdbId: r.tmdb_id, rating: r.rating }));
  } catch {
    return null;
  }
}

export async function cloudSetRating(
  uuid: string,
  tmdbId: number,
  rating: number,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa
      .from('user_ratings')
      .upsert(
        { user_id: uuid, tmdb_id: tmdbId, rating, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,tmdb_id' },
      );
    return !error;
  } catch {
    return false;
  }
}

// ── Favorites ───────────────────────────────────────────────────────────────
export async function cloudGetFavorites(uuid: string): Promise<FavoriteItem[] | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('favorites')
      .select('media_id, media_type, title, poster, added_at')
      .eq('user_id', uuid)
      .order('added_at', { ascending: false });
    if (error) return null;
    return (data ?? []).map((r) => ({
      tmdbId: r.media_id,
      mediaType: r.media_type as MediaType,
      title: r.title,
      poster: r.poster,
      addedAt: r.added_at ?? undefined,
    }));
  } catch {
    return null;
  }
}

export async function cloudAddFavorite(
  uuid: string,
  item: Omit<FavoriteItem, 'addedAt'>,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa.from('favorites').upsert(
      {
        user_id: uuid,
        media_id: item.tmdbId,
        media_type: item.mediaType,
        title: item.title ?? null,
        poster: item.poster ?? null,
      },
      { onConflict: 'user_id,media_id,media_type', ignoreDuplicates: true },
    );
    return !error;
  } catch {
    return false;
  }
}

export async function cloudRemoveFavorite(uuid: string, tmdbId: number): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa
      .from('favorites')
      .delete()
      .eq('user_id', uuid)
      .eq('media_id', tmdbId);
    return !error;
  } catch {
    return false;
  }
}

// ── History ─────────────────────────────────────────────────────────────────
export async function cloudGetHistory(uuid: string, limit = 100): Promise<HistoryItem[] | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('watch_history')
      .select('media_id, media_type, episode_id, watched_at')
      .eq('user_id', uuid)
      .order('watched_at', { ascending: false })
      .limit(limit);
    if (error) return null;
    return (data ?? []).map((r) => ({
      mediaId: r.media_id,
      mediaType: r.media_type as MediaType,
      episodeId: r.episode_id,
      watchedAt: r.watched_at ?? undefined,
    }));
  } catch {
    return null;
  }
}

export async function cloudAddHistory(
  uuid: string,
  mediaId: number,
  mediaType: MediaType,
  episodeId?: string | null,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa.from('watch_history').insert({
      user_id: uuid,
      media_id: mediaId,
      media_type: mediaType,
      episode_id: episodeId ?? null,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function cloudClearHistory(uuid: string): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa.from('watch_history').delete().eq('user_id', uuid);
    return !error;
  } catch {
    return false;
  }
}

// ── Settings ────────────────────────────────────────────────────────────────
export async function cloudGetSettings(uuid: string): Promise<UserSettings | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data, error } = await supa
      .from('user_settings')
      .select('language, theme, autoplay, autoplay_next, subtitle_prefs, playback_prefs')
      .eq('user_id', uuid)
      .maybeSingle();
    if (error) return null;
    if (!data) return null;
    return {
      language: data.language,
      theme: data.theme,
      autoplay: data.autoplay,
      autoplayNext: data.autoplay_next,
      subtitlePrefs: data.subtitle_prefs as Record<string, unknown>,
      playbackPrefs: data.playback_prefs as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

export async function cloudSetSettings(
  uuid: string,
  settings: UserSettings,
): Promise<boolean> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return false;
    const { error } = await supa.from('user_settings').upsert(
      {
        user_id: uuid,
        ...(settings.language !== undefined ? { language: settings.language } : {}),
        ...(settings.theme !== undefined ? { theme: settings.theme } : {}),
        ...(settings.autoplay !== undefined ? { autoplay: settings.autoplay } : {}),
        ...(settings.autoplayNext !== undefined ? { autoplay_next: settings.autoplayNext } : {}),
        ...(settings.subtitlePrefs !== undefined
          ? { subtitle_prefs: settings.subtitlePrefs }
          : {}),
        ...(settings.playbackPrefs !== undefined
          ? { playback_prefs: settings.playbackPrefs }
          : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    return !error;
  } catch {
    return false;
  }
}

// ── Account deletion (service role, server-side only) ───────────────────────
/**
 * Deletes all user-owned rows. `auth.users` cascades to `profiles`; storage
 * objects are removed separately by the caller (admin client).
 */
export async function cloudDeleteUserData(uuid: string): Promise<boolean> {
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return false;
    const results = await Promise.all([
      admin.from('watch_progress').delete().eq('user_id', uuid),
      admin.from('watch_history').delete().eq('user_id', uuid),
      admin.from('watchlist').delete().eq('user_id', uuid),
      admin.from('favorites').delete().eq('user_id', uuid),
      admin.from('user_ratings').delete().eq('user_id', uuid),
      admin.from('user_settings').delete().eq('user_id', uuid),
      admin.from('devices').delete().eq('user_id', uuid),
      admin.from('collections').delete().eq('user_id', uuid),
      admin.from('mfa_recovery_codes').delete().eq('user_id', uuid),
    ]);
    return results.every((r) => !r.error);
  } catch {
    return false;
  }
}

/** Remove a user's uploaded avatars from storage. */
export async function cloudDeleteAvatars(uuid: string): Promise<void> {
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    const { data: files } = await admin.storage.from('avatars').list(uuid);
    if (!files?.length) return;
    await admin.storage
      .from('avatars')
      .remove(files.map((f) => `${uuid}/${f.name}`));
  } catch {
    // Best-effort.
  }
}