import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const runtime = 'nodejs';

/** POST /api/mfa/unenroll  body: { factorId } — removes a TOTP factor. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const factorId = typeof body?.factorId === 'string' ? body.factorId : '';
  if (!factorId) {
    return NextResponse.json({ error: 'factorId required.' }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured on this server.' },
      { status: 501 },
    );
  }
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}