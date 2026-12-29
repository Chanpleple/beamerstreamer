import { NextRequest, NextResponse } from 'next/server';
import { getUserId, supabaseUserId } from '@/lib/identity';
import { getSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const DEVICE_TYPES = ['desktop', 'mobile', 'tablet', 'tv', 'other'];

/** GET /api/devices — list this user's device rows (approximate device info). */
export async function GET() {
  const userId = await getUserId();
  const uuid = supabaseUserId(userId);
  if (!uuid) return NextResponse.json({ devices: [] });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ devices: [] });
  const { data, error } = await supabase
    .from('devices')
    .select('id, device_name, device_type, last_active, created_at')
    .eq('user_id', uuid)
    .order('last_active', { ascending: false });
  if (error) return NextResponse.json({ devices: [], error: error.message });
  return NextResponse.json({ devices: data ?? [] });
}

/** POST /api/devices — heartbeat: upsert this device row. */
export async function POST(req: NextRequest) {
  const userId = await getUserId();
  const uuid = supabaseUserId(userId);
  if (!uuid) return NextResponse.json({ error: 'Supabase sign-in required for device tracking.' }, { status: 401 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Supabase not configured.' }, { status: 501 });

  const body = await req.json().catch(() => null);
  const deviceName = typeof body?.deviceName === 'string' ? body.deviceName.trim().slice(0, 60) : '';
  const deviceType = DEVICE_TYPES.includes(body?.deviceType) ? body.deviceType : 'other';
  if (!deviceName) return NextResponse.json({ error: 'deviceName required.' }, { status: 400 });

  const { error } = await supabase
    .from('devices')
    .upsert(
      { user_id: uuid, device_name: deviceName, device_type: deviceType, last_active: new Date().toISOString() },
      { onConflict: 'user_id,device_name' },
    );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/devices — { id } removes one row; { action: 'revokeAll' } clears all + signs out sessions. */
export async function DELETE(req: NextRequest) {
  const userId = await getUserId();
  const uuid = supabaseUserId(userId);
  if (!uuid) return NextResponse.json({ error: 'Supabase sign-in required.' }, { status: 401 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Supabase not configured.' }, { status: 501 });

  const body = await req.json().catch(() => null);
  if (body?.action === 'revokeAll') {
    const { error } = await supabase.from('devices').delete().eq('user_id', uuid);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    // Best-effort: revoke every auth session for this user too.
    try {
      await supabase.auth.signOut({ scope: 'global' });
    } catch {
      /* device rows cleared even if auth sessions could not be revoked */
    }
    return NextResponse.json({ ok: true });
  }

  const id = typeof body?.id === 'string' ? body.id : null;
  if (!id) return NextResponse.json({ error: 'id or action required.' }, { status: 400 });
  const { error } = await supabase.from('devices').delete().eq('id', id).eq('user_id', uuid);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}