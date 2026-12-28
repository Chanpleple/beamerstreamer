import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 300;

/**
 * GET /api/stream/torrent?magnet=<urlencoded>&fileIndex=0&name=<file>
 *
 * WebTorrent-backed range streaming:
 *  - lazily creates a singleton WebTorrent client
 *  - adds the magnet, waits for metadata
 *  - serves the selected file with HTTP Range support so <video> can seek
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
let clientPromise: Promise<any> | null = null;

async function getClient(): Promise<any> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const mod = await import('webtorrent');
      const WebTorrent = (mod as any).default ?? mod;
      const client = new WebTorrent({ maxConns: 50 });
      client.on('error', (err: Error) => console.warn('[webtorrent] client error:', err.message));
      return client;
    })();
  }
  return clientPromise;
}

// Torrent cache keyed by magnet info hash prefix — avoids re-download on seeks.
const torrentCache = new Map<string, Promise<any>>();

function getTorrent(client: any, magnet: string): Promise<any> {
  const key = magnet.slice(0, 120);
  let p = torrentCache.get(key);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('torrent metadata timeout')), 45_000);
      const t = client.add(magnet, (torrent: any) => {
        clearTimeout(timer);
        resolve(torrent);
      });
      t.on('error', (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    torrentCache.set(key, p);
    p.catch(() => torrentCache.delete(key));
  }
  return p;
}

function mimeFor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    mp4: 'video/mp4',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
    m4v: 'video/mp4',
    avi: 'video/x-msvideo',
    mov: 'video/quicktime',
    m3u8: 'application/x-mpegURL',
  };
  return map[ext] ?? 'application/octet-stream';
}

export async function GET(req: NextRequest) {
  const magnet = req.nextUrl.searchParams.get('magnet');
  if (!magnet || !/^magnet:\?/i.test(magnet)) {
    return Response.json({ error: 'valid magnet link required' }, { status: 400 });
  }
  const fileIndex = Math.max(0, Number(req.nextUrl.searchParams.get('fileIndex') ?? 0));

  try {
    const client = await getClient();
    const torrent = await getTorrent(client, magnet);

    // Wait for file list if metadata just arrived.
    if (!torrent.files?.length) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('torrent file list timeout')), 60_000);
        torrent.on('ready', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    const files = torrent.files as any[];
    const file = files[Math.min(fileIndex, files.length - 1)];
    if (!file) return Response.json({ error: 'no files in torrent' }, { status: 404 });

    const total = file.length as number;
    const range = req.headers.get('range');
    let start = 0;
    let end = total - 1;
    let status = 200;

    if (range) {
      const m = /bytes=(\d*)-(\d*)/i.exec(range);
      if (m) {
        if (m[1]) {
          start = Number(m[1]);
          end = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
        } else if (m[2]) {
          // suffix range: last N bytes
          start = Math.max(0, total - Number(m[2]));
        }
        status = 206;
      }
    }

    const stream = file.createReadStream({ start, end });
    const body = new ReadableStream({
      start(controller) {
        stream.on('data', (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
        stream.on('end', () => controller.close());
        stream.on('error', (err: Error) => controller.error(err));
      },
      cancel() {
        stream.destroy();
      },
    });

    const headers = new Headers({
      'Content-Type': mimeFor(file.name),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length',
    });
    if (status === 206) {
      headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
    }
    headers.set('Content-Length', String(end - start + 1));

    return new Response(body as ReadableStream<Uint8Array>, { status, headers });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}