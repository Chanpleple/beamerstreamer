import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { hasServiceRole, supabaseUrl, supabaseServiceRoleKey } from './config';

let cached: SupabaseClient | null = null;

/**
 * Service-role client — bypasses RLS. Server-only; never import from client
 * code. Used for account deletion, data export and cross-user admin reads.
 * Returns null when the service role key is not configured.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!hasServiceRole()) return null;
  if (!cached) {
    cached = createClient(supabaseUrl()!, supabaseServiceRoleKey()!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}