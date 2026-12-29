import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/**
 * Refreshes the Supabase auth session on every request so access tokens
 * never expire mid-session. Passes through untouched when Supabase is not
 * configured, keeping the app fully functional in anonymous / file-account
 * mode.
 */
export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request: { headers: request.headers } });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser() validates the JWT against the Supabase auth server; this is
  // what keeps sessions fresh and revocation effective.
  try {
    await supabase.auth.getUser();
  } catch {
    // Network hiccup — keep the request alive rather than 500 the app.
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on everything except static assets and images, which don't need
     * an auth check.
     */
    '/((?!_next/static|_next/image|favicon.ico|brand/|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)',
  ],
};