import type { AdapterHealth } from './types';
import { getDb, hasDb } from '@/lib/db';
import { sources } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

/**
 * In-process rolling health + circuit breaker per source.
 * State is mirrored to the `sources` table (best effort) so the admin
 * dashboard can show uptime / fail-rate across restarts.
 */

interface HealthState extends AdapterHealth {
  latencySamples: number[];
}

const states = new Map<string, HealthState>();
const BREAKER_THRESHOLD = 4;
const BREAKER_COOLDOWN_MS = 90_000;
const MAX_SAMPLES = 50;

export function initState(name: string, enabled = true, priority = 50): void {
  if (!states.has(name)) {
    states.set(name, {
      name,
      enabled,
      priority,
      requests: 0,
      failures: 0,
      avgLatencyMs: 0,
      consecutiveFailures: 0,
      breakerOpenUntil: undefined,
      latencySamples: [],
    });
  }
}

export function setEnabled(name: string, enabled: boolean): void {
  const s = states.get(name);
  if (s) s.enabled = enabled;
  persist(name);
}

export function setPriority(name: string, priority: number): void {
  const s = states.get(name);
  if (s) s.priority = priority;
  persist(name);
}

export function isBreakerOpen(name: string): boolean {
  const s = states.get(name);
  if (!s) return false;
  if (s.breakerOpenUntil && s.breakerOpenUntil > Date.now()) return true;
  if (s.breakerOpenUntil && s.breakerOpenUntil <= Date.now()) {
    s.breakerOpenUntil = undefined; // half-open: let one request through
  }
  return false;
}

export function recordSuccess(name: string, latencyMs: number): void {
  const s = states.get(name);
  if (!s) return;
  s.requests += 1;
  s.consecutiveFailures = 0;
  s.breakerOpenUntil = undefined;
  s.latencySamples.push(latencyMs);
  if (s.latencySamples.length > MAX_SAMPLES) s.latencySamples.shift();
  s.avgLatencyMs = Math.round(
    s.latencySamples.reduce((a, b) => a + b, 0) / Math.max(1, s.latencySamples.length),
  );
  persist(name);
}

export function recordFailure(name: string, message: string): void {
  const s = states.get(name);
  if (!s) return;
  s.requests += 1;
  s.failures += 1;
  s.consecutiveFailures += 1;
  s.lastFailure = message.slice(0, 300);
  if (s.consecutiveFailures >= BREAKER_THRESHOLD) {
    s.breakerOpenUntil = Date.now() + BREAKER_COOLDOWN_MS;
  }
  persist(name);
}

export function allHealth(): AdapterHealth[] {
  return [...states.values()].map(({ latencySamples: _ls, ...rest }) => rest);
}

export function getHealth(name: string): AdapterHealth | undefined {
  const s = states.get(name);
  if (!s) return undefined;
  const { latencySamples: _ls, ...rest } = s;
  return rest;
}

/** Combined score used by the resolver: static reliability * live health. */
export function effectiveScore(name: string, staticReliability: number): number {
  const s = states.get(name);
  if (!s) return staticReliability;
  const failRate = s.requests > 0 ? s.failures / s.requests : 0;
  const healthPenalty = Math.min(0.5, failRate * 0.6 + s.consecutiveFailures * 0.05);
  return Math.max(0.05, staticReliability * (1 - healthPenalty));
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function persist(name: string): void {
  if (!hasDb()) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const db = getDb();
      const s = states.get(name);
      if (!s) return;
      db.insert(sources)
        .values({
          name: s.name,
          enabled: s.enabled,
          priority: s.priority,
          requests: s.requests,
          failures: s.failures,
          avgLatencyMs: s.avgLatencyMs,
          consecutiveFailures: s.consecutiveFailures,
          breakerOpenUntil: s.breakerOpenUntil ? new Date(s.breakerOpenUntil) : null,
          lastFailure: s.lastFailure ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: sources.name,
          set: {
            requests: s.requests,
            failures: s.failures,
            avgLatencyMs: s.avgLatencyMs,
            consecutiveFailures: s.consecutiveFailures,
            breakerOpenUntil: s.breakerOpenUntil ? new Date(s.breakerOpenUntil) : null,
            lastFailure: s.lastFailure ?? null,
            updatedAt: new Date(),
          },
        })
        .execute()
        .catch(() => {
          /* dashboard is best-effort */
        });
    } catch {
      /* db not ready */
    }
  }, 2000);
}