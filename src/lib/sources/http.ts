/** Shared fetch helper with timeout + browser-like headers (server side only). */

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface FetchOpts extends RequestInit {
  timeoutMs?: number;
}

export async function sf(url: string, opts: FetchOpts = {}): Promise<Response> {
  const { timeoutMs = 10000, ...rest } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...rest,
      signal: controller.signal,
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(rest.headers as Record<string, string>),
      },
      // Let Next cache what it can; scrapers set their own cache headers.
      cache: rest.cache ?? 'no-store',
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function sfText(url: string, opts: FetchOpts = {}): Promise<string> {
  try {
    const res = await sf(url, opts);
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  }
}

export async function sfJson<T>(url: string, opts: FetchOpts = {}): Promise<T | null> {
  try {
    const res = await sf(url, opts);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function header(res: Response, name: string): string {
  return res.headers.get(name) ?? '';
}

/** HEAD probe used by stream pre-flight checks. Some hosts 405 HEAD, so fall back to a ranged GET. */
export async function probeUrl(url: string, timeoutMs = 4500): Promise<boolean> {
  try {
    const head = await sf(url, { method: 'HEAD', timeoutMs: Math.min(timeoutMs, 3500) });
    if (head.ok) return true;
    if (head.status === 403 || head.status === 405 || head.status === 404) {
      // 403 often means "HEAD not allowed" on embed CDNs; try a tiny ranged GET.
      const get = await sf(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        timeoutMs,
      });
      return get.ok || get.status === 206 || get.status === 403 ? get.ok || get.status === 206 : false;
    }
    return false;
  } catch {
    return false;
  }
}