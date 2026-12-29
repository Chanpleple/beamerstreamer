import { cookies } from 'next/headers';
import { getSessionUserId } from './accounts';
import { getSupabaseUser } from './supabase/server';

/**
 * Identity resolution (highest precedence first):
 *   1. Supabase auth user      → `sb:<uuid>`   (cloud sync, RLS-protected)
 *   2. File-backed account     → `acct:<uuid>` (zero-config fallback)
 *   3. Anonymous `bs_uid`      → raw uuid      (works with zero signup)
 */

export const UID_COOKIE = 'bs_uid';
const UID_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** Strip the `sb:` prefix to get the raw Supabase UUID, or null. */
export function supabaseUserId(userId: string): string | null {
  return userId.startsWith('sb:') ? userId.slice(3) : null;
}

export async function getUserId(): Promise<string> {
  const su = await getSupabaseUser();
  if (su) return `sb:${su.id}`;
  const sessionUserId = await getSessionUserId();
  if (sessionUserId) return sessionUserId;
  const store = await cookies();
  const v = store.get(UID_COOKIE)?.value;
  if (v && UID_RE.test(v)) return v;
  const id = crypto.randomUUID();
  store.set(UID_COOKIE, id, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  return id;
}