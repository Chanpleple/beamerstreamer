import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const runtime = 'nodejs';

/**
 * POST /api/mfa/enroll
 * Starts a TOTP enrollment: cleans up unverified factors, enrolls a new one
 * and returns the QR code (data URL), secret and otpauth URI. The factor is
 * pending until POST /api/mfa/verify succeeds.
 */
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
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
  if (factorsError) {
    return NextResponse.json({ error: factorsError.message }, { status: 500 });
  }
  // Remove leftover unverified TOTP factors so users don't accumulate them.
  await Promise.all(
    (factorsData?.all ?? [])
      .filter((f) => f.factor_type === 'totp' && f.status === 'unverified')
      .map((f) => supabase.auth.mfa.unenroll({ factorId: f.id })),
  );

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    issuer: 'BeamerStreamer',
  });
  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? 'Enrollment failed.' }, { status: 500 });
  }
  return NextResponse.json({
    factorId: data.id,
    qrCode: data.totp.qr_code, // already a data:image/svg+xml URL
    secret: data.totp.secret,
    uri: data.totp.uri,
  });
}