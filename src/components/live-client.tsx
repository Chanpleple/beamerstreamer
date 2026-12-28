'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { toast } from 'sonner';
import { Loader2, Play, Radio, Upload, X } from 'lucide-react';
import { api } from '@/lib/client';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

interface LocalPack {
  name: string;
  category: string;
  url: string;
}

interface LocalChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  group?: string;
  language?: string;
}

function LivePlayer({ channel }: { channel: LocalChannel }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let hls: Hls | null = null;
    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(channel.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls?.startLoad();
          else toast.error(`Failed to load ${channel.name}`);
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = channel.url;
      video.play().catch(() => {});
    }
    return () => {
      hls?.destroy();
    };
  }, [channel.url, channel.name]);

  return (
    <video ref={videoRef} controls playsInline className="aspect-video w-full rounded-xl border border-white/10 bg-black" aria-label={channel.name} />
  );
}

export function LiveClient() {
  const [packs, setPacks] = useState<LocalPack[] | null>(null);
  const [packsError, setPacksError] = useState(false);
  const [channels, setChannels] = useState<LocalChannel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [selected, setSelected] = useState<LocalChannel | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState('');

  const loadPack = useCallback(async (url: string) => {
    setLoadingChannels(true);
    setChannelError(null);
    setSelected(null);
    try {
      const res = await api<{ channels: LocalChannel[] }>(`/api/live?url=${encodeURIComponent(url)}`);
      setChannels(res.channels ?? []);
      if (!res.channels?.length) setChannelError('This pack returned no channels.');
    } catch (e) {
      setChannels([]);
      setChannelError(e instanceof Error ? e.message : 'Failed to load playlist');
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<{ packs: LocalPack[] }>('/api/live')
      .then((r) => {
        if (!cancelled) setPacks(r.packs ?? []);
      })
      .catch(() => {
        if (!cancelled) setPacksError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function importPlaylist() {
    const url = importUrl.trim();
    if (!url) return;
    setImporting(true);
    try {
      const res = await api<{ channels: LocalChannel[] }>('/api/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      setChannels(res.channels ?? []);
      setSelected(null);
      setFilter('');
      toast.success(`Imported ${res.channels?.length ?? 0} channels`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  const visible = channels.filter((c) =>
    filter ? c.name.toLowerCase().includes(filter.toLowerCase()) || (c.group ?? '').toLowerCase().includes(filter.toLowerCase()) : true,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <Radio className="h-6 w-6 text-cyan-400" aria-hidden />
        <h1 className="text-2xl font-bold">Live TV</h1>
        <Badge variant="neon">IPTV</Badge>
      </div>

      {/* M3U import */}
      <div className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
        <label htmlFor="m3u-url" className="mb-2 block text-sm font-medium text-zinc-300">
          Import an M3U playlist
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="m3u-url"
            placeholder="https://example.com/playlist.m3u8"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void importPlaylist();
            }}
            className="bg-black/40"
          />
          <Button onClick={() => void importPlaylist()} disabled={importing || !importUrl.trim()}>
            {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Upload className="mr-2 h-4 w-4" aria-hidden />}
            Import
          </Button>
        </div>
      </div>

      {/* Packs */}
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Public channel packs</h2>
      {packs === null ? (
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : packsError ? (
        <p className="mb-8 text-sm text-zinc-500">Could not load channel packs.</p>
      ) : (
        <div className="mb-8 flex flex-wrap gap-2">
          {packs.map((p) => (
            <Button key={p.url} variant="outline" size="sm" onClick={() => void loadPack(p.url)}>
              {p.name}
            </Button>
          ))}
        </div>
      )}

      {/* Channels */}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          {selected ? (
            <div className="mb-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-200">{selected.name}</span>
                <Button variant="ghost" size="sm" onClick={() => setSelected(null)} aria-label="Close channel">
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              <LivePlayer channel={selected} />
            </div>
          ) : (
            <div className="mb-4 flex aspect-video items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/5 text-sm text-zinc-500">
              Pick a channel to start watching
            </div>
          )}
        </div>
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Input
              placeholder="Filter channels…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-8 bg-black/40 text-sm"
              aria-label="Filter channels"
            />
            <span className="shrink-0 text-xs text-zinc-500">{visible.length}</span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-white/10 bg-black/30">
            {loadingChannels ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full rounded-md" />
                ))}
              </div>
            ) : channelError ? (
              <p className="p-4 text-sm text-rose-400">{channelError}</p>
            ) : visible.length === 0 ? (
              <p className="p-4 text-sm text-zinc-500">No channels. Load a pack or import a playlist.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {visible.slice(0, 500).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(c)}
                      className={cn(
                        'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-white/5',
                        selected?.id === c.id && 'bg-cyan-400/10 text-cyan-300',
                      )}
                    >
                      <Play className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
                      <span className="truncate">{c.name}</span>
                      {c.group ? <span className="ml-auto shrink-0 text-[10px] text-zinc-500">{c.group}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}