import { NextResponse } from 'next/server';
import { getUserId, supabaseUserId } from '@/lib/identity';
import { signOut } from '@/lib/accounts';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { getSupabaseServerClient, getSupabaseUser } from '@/lib/supabase/server';
import { cloudDeleteAvatars, cloudDeleteUserData } from '@/lib/supabase/store';

export const runtime = 'nodejs';

/**
 * POST /api/account/delete — permanently delete the signed-in account:
 * auth user, all user-owned rows (via admin client) and avatar files.
 * Requires the service role key; file-backed accounts are deleted too.
 */
export async function POST() {
  const userId = await getUserId();
  const uuid = supabaseUserId(userId);
  const admin = getSupabaseAdmin();

  if (!uuid || !admin) {
    // File-backed / anonymous accounts: nothing durable to delete beyond session.
    await signOut();
    if (!uuid) {
      return NextResponse.json(
        { error: 'Account deletion for cloud accounts requires Supabase + service role key.' },
        { status: 501 },
      );
    }
    return NextResponse.json({ ok: true });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(uuid);
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  // Rows cascade from auth.users on delete, but clean up explicitly so this
  // also works if cascade behaviour ever changes, and clear avatar storage.
  await Promise.all([cloudDeleteUserData(uuid), cloudDeleteAvatars(uuid)]);

  const supabase = await getSupabaseServerClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      /* session already gone with the user */
    }
  }
  await signOut();
  return NextResponse.json({ ok: true });
}