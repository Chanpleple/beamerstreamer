'use client';

/** Client-side anonymous identity helpers (mirrors src/lib/identity.ts). */

export const UID_COOKIE = 'bs_uid';

export function getUid(): string | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(/(?:^|;\s*)bs_uid=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function ensureUid(): string {
  const existing = getUid();
  if (existing) return existing;
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  document.cookie = `bs_uid=${id};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
  return id;
}

/** Tiny fetch wrapper that always sends credentials so bs_uid rides along. */
export async function api<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', ...init });
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const j = (await res.json()) as { error?: string };
      if (j?.error) msg = j.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}