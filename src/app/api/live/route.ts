import { NextRequest, NextResponse } from 'next/server';
import { parseM3u, PUBLIC_PACKS, type IptvChannel } from '@/lib/iptv';
import { cacheGet, cacheSet } from '@/lib/db/cache';

export const runtime = 'nodejs';

const TTL = 6 * 3600; // 6h — playlists change slowly

async function fetchPlaylist(url: string): Promise<IptvChannel[]> {
  const key = `iptv:${url}`;
  const cached = await cacheGet<IptvChannel[]>(key);
  if (cached) return cached;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { 'user-agent': 'BeamerStreamer/1.0' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`playlist fetch failed: ${res.status}`);
  const channels = parseM3u(await res.text());
  await cacheSet(key, channels, TTL);
  return channels;
}

/** GET /api/live — built-in packs, or ?url=... for a custom M3U playlist. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('url');
  if (!url) return NextResponse.json({ packs: PUBLIC_PACKS });
  try {
    return NextResponse.json({ channels: await fetchPlaylist(url) });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message, channels: [] },
      { status: 502 },
    );
  }
}

/** POST /api/live — import raw M3U text or a URL. Body: { url } | { m3u } */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  try {
    if (typeof body?.m3u === 'string') {
      return NextResponse.json({ channels: parseM3u(body.m3u) });
    }
    if (typeof body?.url === 'string' && /^https?:\/\//i.test(body.url)) {
      return NextResponse.json({ channels: await fetchPlaylist(body.url) });
    }
    return NextResponse.json({ error: 'url or m3u required' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, channels: [] }, { status: 502 });
  }
}