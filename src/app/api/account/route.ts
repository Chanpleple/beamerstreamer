import { NextRequest, NextResponse } from 'next/server';
import {
  createSession,
  getSessionUser,
  signIn,
  signOut,
  signUp as fileSignUp,
} from '@/lib/accounts';
import { mergeAnonymousState } from '@/lib/userstore';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const runtime = 'nodejs';

export interface SessionUser {
  id: string; // sb:<uuid> | acct:<uuid>
  email: string | null;
  name: string | null;
  provider: 'supabase' | 'file';
  createdAt: string | null;
  mfaEnabled?: boolean;
}

async function supabaseSessionUser(): Promise<SessionUser | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, factors] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.auth.mfa.listFactors().catch(() => null),
  ]);
  const mfaEnabled = !!factors?.data?.totp?.some((f) => f.status === 'verified');
  return {
    id: `sb:${user.id}`,
    email: user.email ?? null,
    name: profile?.display_name ?? profile?.username ?? user.user_metadata?.name ?? null,
    provider: 'supabase',
    createdAt: user.created_at ?? null,
    mfaEnabled,
  };
}

/** GET /api/account — current account (or null). */
export async function GET() {
  const supabaseUser = await supabaseSessionUser();
  if (supabaseUser) {
    return NextResponse.json({ user: supabaseUser, configured: true });
  }
  const fileUser = await getSessionUser();
  const user: SessionUser | null = fileUser
    ? {
        id: `acct:${fileUser.id}`,
        email: fileUser.email,
        name: fileUser.name,
        provider: 'file',
        createdAt: fileUser.createdAt,
        mfaEnabled: false,
      }
    : null;
  return NextResponse.json({ user, configured: isSupabaseConfigured() });
}

/**
 * POST /api/account — { action: 'signup' | 'login', email, password, name? }
 *
 * Supabase when configured (email/password, verification, MFA challenge);
 * the file-backed store otherwise. On success any anonymous (bs_uid)
 * watchlist / progress / ratings are merged into the account.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const action = body?.action;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
  }

  // Skip the merge when a session cookie already exists — the anonymous uid
  // would be stale.
  const alreadySignedIn = !!(req.cookies.get('sb-access-token') ?? req.cookies.get('bs_session'));
  const anonUid = alreadySignedIn ? null : req.cookies.get('bs_uid')?.value ?? null;

  const supabase = isSupabaseConfigured() ? await getSupabaseServerClient() : null;

  if (action === 'signup') {
    if (supabase) {
      const name = typeof body?.name === 'string' ? body.name.trim() : null;
      const origin = req.nextUrl.origin;
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: name ? { name, username: name } : undefined,
          emailRedirectTo: `${origin}/api/auth/callback?next=/`,
        },
      });
      if (error) {
        const duplicate = /already registered/i.test(error.message);
        return NextResponse.json(
          { error: duplicate ? 'An account with this email already exists.' : error.message },
          { status: duplicate ? 409 : 400 },
        );
      }
      if (!data.session) {
        // Email confirmation required.
        return NextResponse.json({ user: null, needsEmailConfirm: true });
      }
      if (anonUid && data.user) await mergeAnonymousState(`sb:${data.user.id}`, anonUid);
      return NextResponse.json({ user: await supabaseSessionUser() });
    }
    const name = typeof body?.name === 'string' ? body.name : null;
    const result = await fileSignUp(email, password, name);
    if ('error' in result) {
      const duplicate = /already/i.test(result.error);
      return NextResponse.json({ error: result.error }, { status: duplicate ? 409 : 400 });
    }
    await createSession(result.user.id);
    if (anonUid) await mergeAnonymousState(`acct:${result.user.id}`, anonUid);
    return NextResponse.json({ user: { ...result.user, provider: 'file' } });
  }

  if (action === 'login') {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const invalid = /invalid login credentials/i.test(error.message);
        return NextResponse.json(
          { error: invalid ? 'Invalid email or password.' : error.message },
          { status: 401 },
        );
      }
      if (anonUid && data.user) await mergeAnonymousState(`sb:${data.user.id}`, anonUid);
      const needsMfa = !!data.user?.factors?.some(
        (f) => f.factor_type === 'totp' && f.status === 'verified',
      );
      if (needsMfa) {
        return NextResponse.json({ mfaRequired: true, email });
      }
      return NextResponse.json({ user: await supabaseSessionUser() });
    }
    const result = await signIn(email, password);
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 401 });
    await createSession(result.user.id);
    if (anonUid) await mergeAnonymousState(`acct:${result.user.id}`, anonUid);
    return NextResponse.json({ user: { ...result.user, provider: 'file' } });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}

/** DELETE /api/account — sign out (Supabase + file fallback). */
export async function DELETE() {
  const supabase = isSupabaseConfigured() ? await getSupabaseServerClient() : null;
  await Promise.all([
    supabase ? supabase.auth.signOut() : Promise.resolve(),
    signOut(),
  ]);
  return NextResponse.json({ ok: true });
}
