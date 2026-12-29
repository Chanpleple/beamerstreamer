import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabaseUrl, supabaseAnonKey } from './config';

/**
 * Cookie-aware Supabase client for Server Components, Server Actions and
 * Route Handlers. Returns `null` when Supabase is not configured so callers
 * can fall back to the file-backed account system.
 */
export async function getSupabaseServerClient() {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl()!, supabaseAnonKey()!, {
    auth: { experimental: { recoveryCodes: true } },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component where cookies are read-only —
          // the middleware refreshes sessions, so this is safe to ignore.
        }
      },
    },
  });
}

/**
 * Returns the authenticated Supabase user (verified server-side), or null.
 * Never throws — degrades to null so pages keep working.
 */
export async function getSupabaseUser(): Promise<User | null> {
  try {
    const supa = await getSupabaseServerClient();
    if (!supa) return null;
    const { data } = await supa.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}