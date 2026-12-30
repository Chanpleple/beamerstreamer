import type { SourceAdapter, SourceTag } from './types';
import { initState, effectiveScore, isBreakerOpen, allHealth } from './health';
import type { AdapterHealth } from './types';

// ── Adapter imports ─────────────────────────────────────────────────────────
// Each adapter is self-contained. Add new ones here — that's the only wiring
// needed (see README "Adding a source").
import { tmdbAdapter } from './adapters/tmdb';
import { vidsrcAdapter } from './adapters/vidsrc';
import { vidlinkAdapter } from './adapters/vidlink';
import { superembedAdapter } from './adapters/superembed';
import { embedsuAdapter } from './adapters/embedsu';
import { multiembedAdapter } from './adapters/multiembed';
import { twodembedAdapter } from './adapters/twodembed';
import { vidfastAdapter } from './adapters/vidfast';
import { animekaiAdapter } from './adapters/animekai';
import { aniwatchAdapter } from './adapters/aniwatch';
import { gogoAdapter } from './adapters/gogo';
import { ytsAdapter } from './adapters/yts';
import { x1337Adapter } from './adapters/x1337';
import { eztvAdapter } from './adapters/eztv';
import { torrentioAdapter } from './adapters/torrentio';
import { jackettAdapter } from './adapters/jackett';
import { newznabAdapter } from './adapters/newznab';
import { opensubtitlesAdapter } from './adapters/opensubtitles';
import { tvmazeAdapter } from './adapters/tvmaze';
import { anilistAdapter } from './adapters/anilist';

const ADAPTERS: SourceAdapter[] = [
  tmdbAdapter,
  vidsrcAdapter,
  vidlinkAdapter,
  superembedAdapter,
  embedsuAdapter,
  multiembedAdapter,
  twodembedAdapter,
  vidfastAdapter,
  animekaiAdapter,
  aniwatchAdapter,
  gogoAdapter,
  ytsAdapter,
  x1337Adapter,
  eztvAdapter,
  torrentioAdapter,
  jackettAdapter,
  newznabAdapter,
  opensubtitlesAdapter,
  tvmazeAdapter,
  anilistAdapter,
];

const byName = new Map<string, SourceAdapter>(ADAPTERS.map((a) => [a.name, a]));

/**
 * Sources confirmed dead at build time (DNS failure, 403 wall, or shutdown).
 * Disabled by default so they never burn a fan-out slot; the admin dashboard
 * can re-enable them if a source comes back.
 */
const DEFAULT_DISABLED = new Set(['superembed', 'embedsu', 'animekai', 'aniwatch', 'gogo', 'x1337']);

// Initialize health state for every adapter.
for (const a of ADAPTERS) initState(a.name, !DEFAULT_DISABLED.has(a.name));

export function getAdapter(name: string): SourceAdapter | undefined {
  return byName.get(name);
}

export function listAdapters(): { name: string; tags: SourceTag[]; languages: string[]; reliability: number }[] {
  return ADAPTERS.map((a) => ({ name: a.name, tags: a.tags, languages: a.languages, reliability: a.reliability }));
}

export interface EnabledAdapter {
  adapter: SourceAdapter;
  score: number;
}

/**
 * Adapters eligible for a resolve fan-out, ordered by priority then score.
 * Honors admin toggles and the circuit breaker.
 */
export function enabledAdapters(tag?: SourceTag): EnabledAdapter[] {
  const health = new Map(allHealth().map((h: AdapterHealth) => [h.name, h]));
  return ADAPTERS.filter((a) => {
    if (tag && !a.tags.includes(tag)) return false;
    const h = health.get(a.name);
    if (h && !h.enabled) return false;
    if (isBreakerOpen(a.name)) return false;
    return true;
  })
    .map((adapter) => ({
      adapter,
      score: effectiveScore(adapter.name, adapter.reliability),
    }))
    .sort((a, b) => {
      const ha = health.get(a.adapter.name);
      const hb = health.get(b.adapter.name);
      const pa = ha?.priority ?? 50;
      const pb = hb?.priority ?? 50;
      if (pa !== pb) return pa - pb;
      return b.score - a.score;
    });
}

/** Per-title manual pin/exclude overrides (stored in DB `sources.pinned`). */
export function applyTitleOverrides<T extends { id: string; source: string }>(
  streams: T[],
  pins: Record<string, boolean> | undefined,
): T[] {
  if (!pins) return streams;
  const pinned = streams.filter((s) => pins[s.id] === true);
  const excluded = new Set(Object.entries(pins).filter(([, v]) => v === false).map(([k]) => k));
  const rest = streams.filter((s) => !pins[s.id] && !excluded.has(s.id));
  return [...pinned, ...rest];
}