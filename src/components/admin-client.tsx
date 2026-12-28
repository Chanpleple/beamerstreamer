'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Activity, RefreshCw } from 'lucide-react';
import { api } from '@/lib/client';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

interface AdapterHealth {
  name: string;
  enabled: boolean;
  priority: number;
  requests: number;
  failures: number;
  avgLatencyMs: number;
  lastFailure?: string;
  consecutiveFailures: number;
  breakerOpenUntil?: number;
}

interface AdapterRow {
  name: string;
  tags: string[];
  languages: string[];
  reliability: number;
  health: AdapterHealth | null;
}

export function AdminClient() {
  const [adapters, setAdapters] = useState<AdapterRow[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ adapters: AdapterRow[] }>('/api/admin/sources')
      .then((r) => setAdapters(r.adapters ?? []))
      .catch(() => setAdapters([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function patch(name: string, body: { enabled?: boolean; priority?: number }) {
    setSaving(name);
    try {
      await api('/api/admin/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, ...body }),
      });
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <Activity className="h-6 w-6 text-cyan-400" aria-hidden />
        <h1 className="text-2xl font-bold">Source health</h1>
        <Button variant="ghost" size="sm" onClick={load} aria-label="Refresh">
          <RefreshCw className="h-4 w-4" aria-hidden />
        </Button>
      </div>

      {adapters === null ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/5 text-left text-xs uppercase tracking-wider text-zinc-400">
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Lang</th>
                <th className="px-3 py-2">Base rel.</th>
                <th className="px-3 py-2">Requests</th>
                <th className="px-3 py-2">Failures</th>
                <th className="px-3 py-2">Avg latency</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Enabled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {adapters.map((a) => {
                const h = a.health;
                const breakerOpen = h?.breakerOpenUntil != null && h.breakerOpenUntil > Date.now();
                return (
                  <tr key={a.name} className={cn(!h?.enabled && 'opacity-50')}>
                    <td className="px-3 py-2 font-medium">
                      {a.name}
                      {breakerOpen ? (
                        <Badge variant="violet" className="ml-2">
                          breaker open
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-zinc-400">{a.tags.join(', ')}</td>
                    <td className="px-3 py-2 text-zinc-400">{(a.languages ?? []).join(', ') || '—'}</td>
                    <td className="px-3 py-2 text-zinc-400">{a.reliability}</td>
                    <td className="px-3 py-2 text-zinc-400">{h?.requests ?? 0}</td>
                    <td className="px-3 py-2 text-zinc-400">{h?.failures ?? 0}</td>
                    <td className="px-3 py-2 text-zinc-400">
                      {h && h.avgLatencyMs > 0 ? `${Math.round(h.avgLatencyMs)} ms` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={h?.priority ?? 50}
                        aria-label={`Priority for ${a.name}`}
                        className="h-7 w-20 bg-black/40 text-xs"
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v >= 0 && v <= 100 && v !== h?.priority) {
                            void patch(a.name, { priority: v });
                          }
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Button
                        variant={h?.enabled ? 'neon' : 'outline'}
                        size="sm"
                        disabled={saving === a.name}
                        onClick={() => void patch(a.name, { enabled: !h?.enabled })}
                        aria-label={`${h?.enabled ? 'Disable' : 'Enable'} ${a.name}`}
                      >
                        {h?.enabled ? 'On' : 'Off'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500">
        Sources with repeated failures are skipped automatically by the circuit breaker until they recover.
      </p>
    </div>
  );
}