import crypto from 'crypto';
import { cookies } from 'next/headers';
import { readJsonFile, writeJsonFile } from './filestore';

/**
 * Built-in email/password accounts — zero configuration required.
 *
 * Users + sessions persist to JSON files under ./data so accounts (and their
 * continue-watching state) survive restarts and work across devices on the
 * same server with no Postgres needed. Passwords are scrypt-hashed; sessions
 * are opaque random tokens in an httpOnly cookie.
 */

export const SESSION_COOKIE = 'bs_session';
const SESSION_DAYS = 90;

export interface AccountUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
}

interface StoredUser extends AccountUser {
  passwordHash: string; // "salt:hash" (scrypt, hex)
}

interface StoredSession {
  token: string;
  userId: string;
  expiresAt: string;
}

interface UsersFile {
  users: StoredUser[];
}
interface SessionsFile {
  sessions: StoredSession[];
}

const USERS_FILE = 'accounts-users.json';
const SESSIONS_FILE = 'accounts-sessions.json';

async function loadUsers(): Promise<UsersFile> {
  return readJsonFile<UsersFile>(USERS_FILE, { users: [] });
}
async function loadSessions(): Promise<SessionsFile> {
  return readJsonFile<SessionsFile>(SESSIONS_FILE, { sessions: [] });
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function publicUser(u: StoredUser): AccountUser {
  return { id: u.id, email: u.email, name: u.name, createdAt: u.createdAt };
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Create an account. Returns the user, or an error message. */
export async function signUp(
  email: string,
  password: string,
  name?: string | null,
): Promise<{ user: AccountUser } | { error: string }> {
  const clean = email.trim().toLowerCase();
  if (!EMAIL_RE.test(clean)) return { error: 'Enter a valid email address.' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' };
  const data = await loadUsers();
  if (data.users.some((u) => u.email === clean)) {
    return { error: 'An account with that email already exists. Try signing in.' };
  }
  const user: StoredUser = {
    id: crypto.randomUUID(),
    email: clean,
    name: name?.trim() || null,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  data.users.push(user);
  await writeJsonFile(USERS_FILE, data);
  return { user: publicUser(user) };
}

/** Verify credentials. Returns the user, or an error message. */
export async function signIn(
  email: string,
  password: string,
): Promise<{ user: AccountUser } | { error: string }> {
  const clean = email.trim().toLowerCase();
  const data = await loadUsers();
  const user = data.users.find((u) => u.email === clean);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { error: 'Incorrect email or password.' };
  }
  return { user: publicUser(user) };
}

/** Create a session row for a user (call after signUp/signIn succeeds). */
export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const data = await loadSessions();
  data.sessions = data.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  data.sessions.push({
    token,
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(),
  });
  await writeJsonFile(SESSIONS_FILE, data);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: SESSION_DAYS * 86_400,
  });
  return token;
}

/** Destroy the current session (no-op when signed out). */
export async function signOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const data = await loadSessions();
    data.sessions = data.sessions.filter((s) => s.token !== token);
    await writeJsonFile(SESSIONS_FILE, data);
  }
  store.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
}

/** Resolve the signed-in user from the session cookie, or null. */
export async function getSessionUser(): Promise<AccountUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [users, sessions] = await Promise.all([loadUsers(), loadSessions()]);
  const session = sessions.sessions.find(
    (s) => s.token === token && new Date(s.expiresAt).getTime() > Date.now(),
  );
  if (!session) return null;
  const user = users.users.find((u) => u.id === session.userId);
  return user ? publicUser(user) : null;
}

/** Session user id or null — used by identity to scope user state. */
export async function getSessionUserId(): Promise<string | null> {
  const user = await getSessionUser();
  return user ? `acct:${user.id}` : null;
}