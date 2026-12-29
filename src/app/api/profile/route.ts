import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient, getSupabaseUser } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

/** GET /api/profile — current user's profile row (Supabase-backed). */
export async function GET() {
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ profile: null });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ profile: null });
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, language, theme, privacy, created_at')
    .eq('id', user.id)
    .maybeSingle();
  return NextResponse.json({ profile: profile ?? null });
}

/** PATCH /api/profile — update username / display name / language / theme / privacy. */
export async function PATCH(req: NextRequest) {
  const user = await getSupabaseUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Supabase sign-in required to edit profiles.' },
      { status: 401 },
    );
  }
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase is not configured on this server.' },
      { status: 501 },
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.username !== undefined) {
    if (typeof body.username !== 'string' || !USERNAME_RE.test(body.username)) {
      return NextResponse.json(
        { error: 'Username must be 3–20 characters: letters, numbers and underscores only.' },
        { status: 400 },
      );
    }
    updates.username = body.username;
  }
  if (body.display_name !== undefined) {
    if (typeof body.display_name !== 'string' || body.display_name.length > 80) {
      return NextResponse.json({ error: 'Display name must be 80 characters or fewer.' }, { status: 400 });
    }
    updates.display_name = body.display_name.trim() || null;
  }
  if (body.language !== undefined) {
    if (typeof body.language !== 'string' || !/^[a-zA-Z-]{2,10}$/.test(body.language)) {
      return NextResponse.json({ error: 'Invalid language code.' }, { status: 400 });
    }
    updates.language = body.language;
  }
  if (body.theme !== undefined) {
    if (!['dark', 'light', 'system'].includes(body.theme)) {
      return NextResponse.json({ error: 'Invalid theme.' }, { status: 400 });
    }
    updates.theme = body.theme;
  }
  if (body.privacy !== undefined) {
    if (!['private', 'public'].includes(body.privacy)) {
      return NextResponse.json({ error: 'Invalid privacy setting.' }, { status: 400 });
    }
    updates.privacy = body.privacy;
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
  }

  // Upsert (the signup trigger usually creates the row already, but be safe).
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, ...updates }, { onConflict: 'id' });
  if (error) {
    const duplicate = error.code === '23505' || /duplicate key/i.test(error.message);
    return NextResponse.json(
      { error: duplicate ? 'That username is already taken.' : error.message },
      { status: duplicate ? 409 : 500 },
    );
  }
  return NextResponse.json({ ok: true });
}