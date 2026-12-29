/**
 * Supabase configuration detection.
 * The app works fully without Supabase (file-backed accounts + in-memory /
 * Drizzle fallbacks). When both env vars are present, Supabase becomes the
 * primary backend for auth, cloud sync and storage.
 */
export function supabaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
}

export function supabaseAnonKey(): string | null {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? null;
}

export function supabaseServiceRoleKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

export function hasServiceRole(): boolean {
  return isSupabaseConfigured() && Boolean(supabaseServiceRoleKey());
}

/** Bucket used for profile picture uploads. */
export function avatarBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET ?? 'avatars';
}