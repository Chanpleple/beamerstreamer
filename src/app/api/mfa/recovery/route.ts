import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const runtime = 'nodejs';

/** GET /api/mfa/recovery — recovery-code status (enabled/total/remaining). */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ enabled: false }, { status: 501 });
  }
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }
  try {
    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    const verifiedFactors = (factorsData?.totp ?? []).filter((f) => f.status === 'verified');
    const factorId = verifiedFactors[0]?.id ?? null;
    if (!factorId) return NextResponse.json({ enabled: false });
    let status = { total: 0, remaining: 0 };
    try {
      const { data } = await supabase.auth.mfa.recoveryCodes.getStatus();
      if (data) status = { total: data.total, remaining: data.remaining };
    } catch {
      // Recovery-code flag unavailable — still report 2FA enabled.
    }
    return NextResponse.json({ enabled: true, factorId, ...status });
  } catch {
    return NextResponse.json({ enabled: false });
  }
}

/** POST /api/mfa/recovery — generate (first time) or regenerate codes. */
export async function POST() {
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
  try {
    const { data: status } = await supabase.auth.mfa.recoveryCodes.getStatus();
    const result = status
      ? await supabase.auth.mfa.recoveryCodes.regenerate()
      : await supabase.auth.mfa.recoveryCodes.generate();
    if (result.error) {
      return NextResponse.json({ error: result.error.message }, { status: 400 });
    }
    return NextResponse.json({ codes: result.data?.codes ?? [] });
  } catch {
    return NextResponse.json(
      {
        error:
          'Recovery codes require the experimental auth.experimental.recoveryCodes flag in Supabase project settings (API → Authentication).',
      },
      { status: 501 },
    );
  }
}