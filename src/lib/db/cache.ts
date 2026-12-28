import { cache } from './schema';
import { eq, lt } from 'drizzle-orm';
import { getDb, hasDb } from './index';

interface MemEntry {
  value: unknown;
  expiresAt: number | null;
}

const mem = new Map<string, MemEntry>();

/**
 * Aggressive cache with two tiers:
 *  - Postgres (drizzle) when DATABASE_URL is configured
 *  - in-memory Map fallback so the app runs with zero setup
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    if (hasDb()) {
      const db = getDb();
      const rows = await db.select().from(cache).where(eq(cache.key, key)).limit(1);
      const row = rows[0];
      if (!row) return null;
      if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
        db.delete(cache).where(eq(cache.key, key)).then(() => {}, () => {});
        return null;
      }
      return row.value as T;
    }
    const hit = mem.get(key);
    if (!hit) return null;
    if (hit.expiresAt && hit.expiresAt < Date.now()) {
      mem.delete(key);
      return null;
    }
    return hit.value as T;
  } catch (err) {
    console.warn(`[cache] get failed for ${key}:`, (err as Error).message);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
  const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
  try {
    if (hasDb()) {
      const db = getDb();
      await db
        .insert(cache)
        .values({
          key,
          value: value as Record<string, unknown>,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        })
        .onConflictDoUpdate({
          target: cache.key,
          set: {
            value: value as Record<string, unknown>,
            expiresAt: expiresAt ? new Date(expiresAt) : null,
            updatedAt: new Date(),
          },
        });
      return;
    }
    mem.set(key, { value, expiresAt });
  } catch (err) {
    console.warn(`[cache] set failed for ${key}:`, (err as Error).message);
    mem.set(key, { value, expiresAt });
  }
}

export async function cacheDelete(key: string): Promise<void> {
  mem.delete(key);
  try {
    if (hasDb()) await getDb().delete(cache).where(eq(cache.key, key));
  } catch {
    /* best effort */
  }
}

/** Periodic expired-row cleanup (fire and forget). */
export async function cachePrune(): Promise<void> {
  try {
    if (hasDb()) await getDb().delete(cache).where(lt(cache.expiresAt, new Date()));
  } catch {
    /* best effort */
  }
}