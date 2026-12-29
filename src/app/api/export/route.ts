import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/identity';
import {
  getAllProgress,
  getFavorites,
  getHistory,
  getRatings,
  getSettings,
  getWatchlist,
} from '@/lib/userstore';
import { getSessionUser } from '@/lib/accounts';
import { getSupabaseServerClient, getSupabaseUser } from '@/lib/supabase/server';

export const runtime = 'nodejs';

/** GET /api/export — download all of this account's data as JSON. */
export async function GET() {
  const userId = await getUserId();
  const supabaseUser = await getSupabaseUser();

  const [watchlist, progress, ratings, favorites, history, settings] = await Promise.all([
    getWatchlist(userId),
    getAllProgress(userId),
    getRatings(userId),
    getFavorites(userId),
    getHistory(userId),
    getSettings(userId),
  ]);

  let profile: unknown = null;
  if (supabaseUser) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase
        .from('profiles')
        .select('username, display_name, avatar_url, language, theme, privacy, created_at')
        .eq('id', supabaseUser.id)
        .maybeSingle();
      profile = data;
    }
  }
  const fileUser = supabaseUser ? null : await getSessionUser();

  const payload = {
    exportedAt: new Date().toISOString(),
    account: supabaseUser
      ? { provider: 'supabase', email: supabaseUser.email, createdAt: supabaseUser.created_at }
      : fileUser
        ? { provider: 'file', email: fileUser.email, createdAt: fileUser.createdAt }
        : { provider: 'anonymous', id: userId },
    profile,
    settings,
    watchlist,
    progress,
    ratings,
    favorites,
    history,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="beamerstreamer-export-${Date.now()}.json"`,
    },
  });
}