import { betterAuth } from 'better-auth';

/**
 * Optional Better Auth instance.
 *
 * Auth is entirely opt-in: BeamerStreamer works fully anonymously
 * (uid cookie). Configure BOTH BETTER_AUTH_SECRET and DATABASE_URL to
 * enable email/password accounts; otherwise every auth route returns 501.
 */

const secret = process.env.BETTER_AUTH_SECRET;
const databaseUrl = process.env.DATABASE_URL;
const baseURL = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000';

function createAuth() {
  if (!secret || !databaseUrl) return null;
  try {
    return betterAuth({
      baseURL,
      secret,
      emailAndPassword: { enabled: true, autoSignIn: true },
      database: {
        provider: 'postgres',
        url: databaseUrl,
      },
    });
  } catch (e) {
    console.warn('[auth] failed to initialise better-auth:', (e as Error).message);
    return null;
  }
}

export const auth = createAuth();
export const authEnabled = auth !== null;