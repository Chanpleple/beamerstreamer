import { NextRequest } from 'next/server';

export const runtime = 'nodejs';

const NOT_CONFIGURED = Response.json(
  { error: 'Auth is not configured. Set BETTER_AUTH_SECRET and DATABASE_URL to enable accounts.' },
  { status: 501 },
);

async function handler(req: Request) {
  const { auth } = await import('@/lib/auth');
  if (!auth) return NOT_CONFIGURED;
  return auth.handler(req);
}

export { handler as GET, handler as POST };