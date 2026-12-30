import type { ResolvedStream, Quality, StreamOpts, SourceAdapter } from './types';
import { QUALITY_RANK } from './types';
import { enabledAdapters } from './registry';
import { recordSuccess, recordFailure, effectiveScore } from './health';
import { probeUrl } from './http';
import { cacheGet, cacheSet } from '@/lib/db/cache';

/**
 * Resolver pipeline:
 *  1. Fan out getStreams() to all enabled sources in parallel (bounded).
 *  2. Dedupe by normalized stream URL.
 *  3. Rank by quality, size/bitrate, seeders, source reliability.
 *  4. Pre-flight probe (HEAD + manifest parse) within a retry budget.
 *  5. Per-source circuit breaking handled in registry/health.
 */

const FANOUT_LIMIT = Number(process.env.RESOLVER_FANOUT_LIMIT ?? 12);
const PROBE_TIMEOUT = Number(process.env.RESOLVER_PROBE_TIMEOUT_MS ?? 4500);
const RETRY_BUDGET = Number(process.env.RESOLVER_RETRY_BUDGET ?? 6);

export interface ResolveRequest extends StreamOpts {
  tmdbId?: number;
  /** Source-native media id (adapters that need their own search do it here). */
  mediaId?: string;
}

export interface ResolveResult {
  streams: ResolvedStream[];
  /** Which sources answered / failed — surfaced in the source picker. */
  sourceStats: { source: string; count: number; latencyMs: number; error?: string }[];
  probeSkipped: boolean;
}

function normUrl(u: string): string {
  try {
    const url = new URL(u);
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return u;
  }
}

export function rankStreams(streams: ResolvedStream[]): ResolvedStream[] {
  const relOf = (s: ResolvedStream) => {
    const adapterRel = enabledAdapters().find((e) => e.adapter.name === s.source)?.score ?? 0.5;
    return Math.min(1, (s.reliability ?? 0.7) * adapterRel * 1.3);
  };
  return [...streams].sort((a, b) => {
    // Probed direct media (HLS/DASH/MP4) is the most reliable tier — it is
    // verified by a pre-flight request before being offered. Torrents can be
    // great but depend on peer availability and the viewer's network (CGNAT
    // users can't connect to peers), so they sit below probed media but above
    // unprobeable iframe embeds. Users can still pick any stream manually.
    const tier = (s: ResolvedStream) =>
      s.kind === 'hls' || s.kind === 'dash' || s.kind === 'mp4' ? 3 : s.kind === 'torrent' ? 2 : 1;
    const t = tier(b) - tier(a);
    if (t !== 0) return t;
    const q = QUALITY_RANK[b.quality] - QUALITY_RANK[a.quality];
    if (q !== 0) return q;
    const rel = relOf(b) - relOf(a);
    if (Math.abs(rel) > 0.01) return rel;
    const seed = (b.seeders ?? 0) - (a.seeders ?? 0);
    if (seed !== 0) return seed;
    return (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0);
  });
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return await Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);
}

/**
 * Pre-flight: verify the URL actually serves media before presenting it.
 * Embeds can't be probed reliably (they redirect through HTML), so they
 * skip probing but rank lower.
 */
async function preflight(streams: ResolvedStream[], budget: { left: number }): Promise<ResolvedStream[]> {
  const out: ResolvedStream[] = [];
  for (const s of streams) {
    if (s.kind === 'embed' || s.kind === 'torrent') {
      out.push(s);
      continue;
    }
    if (budget.left <= 0) {
      // Budget exhausted — keep unprobed streams but flag them.
      out.push({ ...s, reliability: Math.min(s.reliability ?? 0.7, 0.4), meta: { ...s.meta, unprobed: true } });
      continue;
    }
    const ok = await probeUrl(s.url, PROBE_TIMEOUT);
    budget.left -= 1;
    if (ok) out.push(s);
    // Failed probes are dropped; the player fallback chain covers late failures.
  }
  return out;
}

export async function resolveStreams(req: ResolveRequest): Promise<ResolveResult> {
  const cacheKey = `resolve:${req.tmdbId ?? req.mediaId}:${req.mediaType ?? 'movie'}:${req.episodeId ?? 'm'}:${req.quality ?? 'any'}`;
  const cached = await cacheGet<ResolveResult>(cacheKey);
  if (cached && cached.streams.length > 0) return { ...cached, sourceStats: [] };

  // Only fan out to adapters that can actually return streams — metadata and
  // subtitle-only sources would otherwise log "no getStreams" failures.
  const candidates = enabledAdapters()
    .filter((e) => typeof e.adapter.getStreams === 'function')
    .map((e) => ({ ...e, getStreams: e.adapter.getStreams!.bind(e.adapter) }))
    .slice(0, FANOUT_LIMIT);
  const sourceStats: ResolveResult['sourceStats'] = [];
  const all: ResolvedStream[] = [];

  // Bridge ids: embed sites want the bare TMDB numeric id (`tv-1399` -> `1399`).
  // Fall back to req.tmdbId when the client sends one without a prefixed mediaId.
  const rawId = req.mediaId ?? '';
  const stripped = rawId.match(/^(?:movie|tv)-(\d+)$/)?.[1];
  const adapterId = stripped ?? (req.tmdbId != null ? String(req.tmdbId) : rawId);

  // Recover season/episode from episodeId suffixes (e.g. `...-s2-e5`, `...-e3`).
  // Without this, series/anime embeds always defaulted to S1E1.
  const epStr = req.episodeId ?? '';
  const se = epStr.match(/[sS](\d+)[-_.]?[eE]?(\d+)$/);
  const epOnly =
    !se && (epStr.match(/[-_]e(?:p(?:isode)?)?[-_]?(\d+)$/i)?.[1] ?? epStr.match(/episode[-_](\d+)$/i)?.[1]);
  const season = se ? Number(se[1]) : req.season;
  const episode = se ? Number(se[2]) : epOnly ? Number(epOnly) : req.episode;
  const opts = {
    ...req,
    season: Number.isFinite(season as number) && (season as number) > 0 ? season : req.season,
    episode: Number.isFinite(episode as number) && (episode as number) > 0 ? episode : req.episode,
  };

  const settled = await Promise.allSettled(
    candidates.map(async ({ adapter, score, getStreams }): Promise<{ source: string; streams: ResolvedStream[]; latencyMs: number }> => {
      const t0 = Date.now();
      const streams = await withTimeout(
        getStreams(adapterId, opts),
        15000,
      );
      const latencyMs = Date.now() - t0;
      recordSuccess(adapter.name, latencyMs);
      return { source: adapter.name, streams: streams.map((s) => ({ ...s, reliability: Math.min(1, (s.reliability ?? 0.7) * (0.6 + score * 0.5)) })), latencyMs };
    }),
  );

  for (let i = 0; i < settled.length; i++) {
    const r = settled[i];
    const name = candidates[i]?.adapter.name ?? 'unknown';
    if (r.status === 'fulfilled') {
      sourceStats.push({ source: r.value.source, count: r.value.streams.length, latencyMs: r.value.latencyMs });
      all.push(...r.value.streams);
    } else {
      const msg = (r.reason as Error)?.message ?? 'error';
      recordFailure(name, msg);
      sourceStats.push({ source: name, count: 0, latencyMs: 0, error: msg });
    }
  }

  // Dedupe by normalized URL.
  const seen = new Set<string>();
  const deduped = all.filter((s) => {
    const k = normUrl(s.url);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const ranked = rankStreams(deduped);
  const budget = { left: RETRY_BUDGET };
  const probed = await preflight(ranked, budget);

  const result: ResolveResult = { streams: probed, sourceStats, probeSkipped: budget.left <= 0 };
  if (probed.length > 0) await cacheSet(cacheKey, result, 15 * 60);
  return result;
}

/** Fan-out search across every source that implements search() (used by /api/search). */
export async function fanoutSearch(
  query: string,
  type?: 'movie' | 'series' | 'anime',
): Promise<import('./types').SearchHit[]> {
  const cacheKey = `search:${query.toLowerCase()}:${type ?? 'all'}`;
  const cached = await cacheGet<import('./types').SearchHit[]>(cacheKey);
  if (cached) return cached;

  const adapters = enabledAdapters().filter((e) => e.adapter.search);
  const results = await Promise.allSettled(
    adapters.map(({ adapter }) =>
      withTimeout(adapter.search!(query, { type }), 12000).catch((e) => {
        recordFailure(adapter.name, (e as Error).message);
        throw e;
      }),
    ),
  );
  const hits: import('./types').SearchHit[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') hits.push(...r.value);
  }
  // Dedupe by TMDB id / title+year.
  const seen = new Set<string>();
  const deduped = hits.filter((h) => {
    const k = h.tmdbId ? `t${h.tmdbId}` : `${h.title.toLowerCase()}|${h.year ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (deduped.length) await cacheSet(cacheKey, deduped, 10 * 60);
  return deduped;
}

export function adapterInfo(a: SourceAdapter) {
  return { name: a.name, reliability: a.reliability, tags: a.tags };
}