import { cookies } from 'next/headers';

/**
 * Anonymous identity: a client-generated uuid stored in the `bs_uid` cookie.
 * Optional accounts (Better Auth) layer on top; anonymous mode works with
 * zero signup. Routes read this to scope watchlist / progress / ratings.
 */
export const UID_COOKIE = 'bs_uid';
const UID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export async function getUserId(): Promise<string> {
  const store = await cookies();
  const v = store.get(UID_COOKIE)?.value;
  if (v && UID_RE.test(v)) return v;
  const id = crypto.randomUUID();
  store.set(UID_COOKIE, id, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  return id;
}