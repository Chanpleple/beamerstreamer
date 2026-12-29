import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const runtime = 'nodejs';

/**
 * POST /api/mfa/verify
 *
 * Body { code, factorId? }
 * - With factorId: verifies a pending enrollment factor (challenge + verify)
 *   and, once, generates recovery codes for the user to display.
 * - Without factorId (login challenge): verifies against a verified TOTP
 *   factor, falling back to a one-time recovery code.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const factorId = typeof body?.factorId === 'string' ? body.factorId : null;
  if (!/^\d{6}$/.test(code.replace(/\s/g, '')) && code.length > 12) {
    return NextResponse.json({ error: 'Enter a valid 6-digit code.' }, { status: 400 });
  }
  if (!code) {
    return NextResponse.json({ error: 'Code required.' }, { status: 400 });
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

  // Enrollment verification.
  if (factorId) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      return NextResponse.json(
        { error: 'That code did not match. Check your authenticator app and try again.' },
        { status: 400 },
      );
    }
    // Generate first-time recovery codes (needs the experimental
    // auth.experimental.recoveryCodes project flag). Never fatal.
    let recoveryCodes: string[] | null = null;
    try {
      const { data: rcData, error: rcError } = await supabase.auth.mfa.recoveryCodes.generate();
      if (!rcError && rcData) recoveryCodes = rcData.codes ?? null;
    } catch {
      recoveryCodes = null;
    }
    return NextResponse.json({ ok: true, recoveryCodes });
  }

  // Login challenge.
  const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
  if (factorsError) {
    return NextResponse.json({ error: factorsError.message }, { status: 500 });
  }
  const verified = (factorsData?.totp ?? []).filter((f) => f.status === 'verified');
  for (const factor of verified) {
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: factor.id,
    });
    if (challengeError || !challenge) continue;
    const { error } = await supabase.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.id,
      code,
    });
    if (!error) return NextResponse.json({ ok: true });
  }
  // Fall back to a one-time recovery code.
  try {
    const { data, error } = await supabase.auth.mfa.recoveryCodes.verify({ code });
    if (!error && data) return NextResponse.json({ ok: true });
  } catch {
    // Recovery codes unavailable (flag off) — fall through to error below.
  }
  return NextResponse.json(
    { error: 'Invalid code. Try your authenticator code or a recovery code.' },
    { status: 401 },
  );
}