'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import type { EpisodeRef, ResolvedStream, StreamSub, TitleDetails } from '@/lib/sources/types';
import { attachStream, streamSrc, type EngineHandle } from '@/components/player/engine';
import { PlayerControls } from '@/components/player/controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface WatchInitial {
  id: string;
  tmdbId?: string;
  mediaType: string;
  episodeId: string | null;
  season?: string;
  episode?: string;
  title: string;
  year?: string;
  imdbId?: string;
}

export function WatchClient({ initial }: { initial: WatchInitial }) {
  const router = useRouter();
  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeRef[]>([]);
  const [streams, setStreams] = useState<ResolvedStream[]>([]);
  const [active, setActive] = useState<ResolvedStream | null>(null);
  const [resolving, setResolving] = useState(true);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [subs, setSubs] = useState<StreamSub[]>([]);
  const [subUrl, setSubUrl] = useState<string | null>(null);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<EngineHandle | null>(null);
  const resumeApplied = useRef(false);
  const isSeries = initial.mediaType === 'series' || initial.mediaType === 'anime';

  // Title details (404-tolerant)
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await api<{ details: TitleDetails }>(`/api/title/${encodeURIComponent(initial.id)}`);
        if (live) setDetails(r.details);
      } catch { /* optional */ }
    })();
    return () => { live = false; };
  }, [initial.id]);

  // Episode list for series
  useEffect(() => {
    if (!isSeries) return;
    let live = true;
    void (async () => {
      try {
        const r = await api<{ episodes: EpisodeRef[] }>(`/api/episodes?id=${encodeURIComponent(initial.id)}`);
        if (live) setEpisodes(r.episodes);
      } catch { /* optional */ }
    })();
    return () => { live = false; };
  }, [initial.id, isSeries]);

  // Resolve streams from all enabled sources
  const resolve = useCallback(async () => {
    setResolving(true);
    setResolveError(null);
    setStreams([]);
    setActive(null);
    try {
      const body: Record<string, unknown> = {
        mediaId: initial.id,
        mediaType: initial.mediaType,
        episodeId: initial.episodeId ?? undefined,
        season: initial.season ? Number(initial.season) : undefined,
        episode: initial.episode ? Number(initial.episode) : undefined,
        title: initial.title,
        year: initial.year ? Number(initial.year) : undefined,
        imdbId: initial.imdbId,
      };
      if (initial.tmdbId) body.tmdbId = Number(initial.tmdbId);
      const r = await api<{ streams: ResolvedStream[]; error?: string }>('/api/streams', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStreams(r.streams);
      setActive(r.streams[0] ?? null);
      if (!r.streams.length && r.error) setResolveError(r.error);
    } catch (e) {
      setResolveError(e instanceof Error ? e.message : 'Resolve failed');
    } finally {
      setResolving(false);
    }
  }, [initial]);

  useEffect(() => { void resolve(); }, [resolve]);

  // Extra subtitles for the active stream
  useEffect(() => {
    if (!active) { setSubs([]); setSubUrl(null); return; }
    let live = true;
    const own = active.subtitles ?? [];
    setSubs(own);
    setSubUrl(own[0]?.url ?? null);
    void (async () => {
      try {
        const r = await api<{ subtitles: StreamSub[] }>(`/api/subtitles?id=${encodeURIComponent(initial.id)}`);
        if (!live) return;
        const merged = [...own];
        for (const s of r.subtitles) if (!merged.some((m) => m.url === s.url)) merged.push(s);
        setSubs(merged);
      } catch { /* optional */ }
    })();
    return () => { live = false; };
  }, [active, initial.id]);

  // Attach playback engine whenever the active stream changes
  useEffect(() => {
    const v = videoRef.current;
    engineRef.current?.destroy();
    engineRef.current = null;
    if (!v || !active || active.kind === 'embed') return;
    engineRef.current = attachStream(v, active);
    return () => { engineRef.current?.destroy(); engineRef.current = null; };
  }, [active]);

  // Resume position from progress API
  useEffect(() => {
    if (!initial.tmdbId) return;
    let live = true;
    void (async () => {
      try {
        const r = await api<{ items: { tmdbId: number; positionSec: number; durationSec: number; episodeId?: string | null }[] }>('/api/progress');
        if (!live) return;
        const match = r.items.find((i) => String(i.tmdbId) === initial.tmdbId && (!initial.episodeId || i.episodeId === initial.episodeId));
        if (match && match.positionSec > 15 && match.positionSec < match.durationSec - 30) setResumeAt(match.positionSec);
      } catch { /* optional */ }
    })();
    return () => { live = false; };
  }, [initial.tmdbId, initial.episodeId]);

  const onLoadedMetadata = () => {
    if (resumeAt !== null && !resumeApplied.current && videoRef.current) {
      resumeApplied.current = true;
      videoRef.current.currentTime = resumeAt;
    }
  };

  // Save progress every 10s + on pause / hide / navigate-away / ended
  // (pagehide + visibilitychange are more reliable than beforeunload on mobile)
  useEffect(() => {
    const save = () => {
      const v = videoRef.current;
      if (!v || !initial.tmdbId || !Number.isFinite(v.duration) || v.duration === 0) return;
      if (v.currentTime < 5) return;
      void api('/api/progress', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tmdbId: Number(initial.tmdbId),
          positionSec: v.currentTime,
          durationSec: v.duration,
          mediaType: initial.mediaType === 'series' || initial.mediaType === 'anime' ? initial.mediaType : 'movie',
          episodeId: initial.episodeId ?? null,
          season: initial.season ? Number(initial.season) : null,
          episode: initial.episode ? Number(initial.episode) : null,
          clientUpdatedAt: Date.now(),
        }),
      }).catch(() => {});
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') save(); };
    const v = videoRef.current;
    const t = window.setInterval(save, 10_000);
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    document.addEventListener('visibilitychange', onVisibility);
    v?.addEventListener('pause', save);
    v?.addEventListener('ended', save);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', save);
      document.removeEventListener('visibilitychange', onVisibility);
      v?.removeEventListener('pause', save);
      v?.removeEventListener('ended', save);
      save();
    };
  }, [initial, active]);

  // Next-episode autoplay countdown
  const nextEp = (() => {
    if (!isSeries || !episodes.length) return null;
    const s = initial.season ? Number(initial.season) : null;
    const e = initial.episode ? Number(initial.episode) : null;
    if (s === null || e === null) return null;
    return episodes.find((x) => x.season === s && x.episode === e + 1)
      ?? episodes.find((x) => x.season === (s + 1) && x.episode === 1)
      ?? null;
  })();

  const onEnded = useCallback(() => {
    if (!nextEp) return;
    setCountdown(5);
  }, [nextEp]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const q = new URLSearchParams({ id: nextEp!.id, mediaType: initial.mediaType, episodeId: nextEp!.id, season: String(nextEp!.season), episode: String(nextEp!.episode), title: initial.title });
      router.push(`/watch?${q.toString()}`);
      return;
    }
    const t = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown, nextEp, initial, router]);

  const poster = details?.backdrop ?? details?.poster ?? null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Link href={`/title/${encodeURIComponent(initial.id)}`} className="text-sm text-zinc-400 hover:text-[#22D3EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]">← Back to details</Link>
      <h1 className="mt-2 text-2xl font-bold">{initial.title}{initial.year ? ` (${initial.year})` : ''}</h1>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black group">
            {active?.kind === 'embed' ? (
              <iframe src={active.url} title={initial.title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen className="h-full w-full" />
            ) : (
              <>
                <video
                  ref={videoRef}
                  className="h-full w-full"
                  controls={false}
                  playsInline
                  poster={poster ?? undefined}
                  onLoadedMetadata={onLoadedMetadata}
                  onEnded={onEnded}
                >
                  {subUrl && <track kind="subtitles" src={subUrl} srcLang={(subs.find((s) => s.url === subUrl)?.lang ?? 'en').slice(0, 2)} default />}
                </video>
                {!resolving && active && (
                  <PlayerControls
                    videoRef={videoRef}
                    streams={streams}
                    activeId={active.id}
                    onSelectStream={setActive}
                    subtitles={subs}
                    activeSubUrl={subUrl}
                    onSelectSub={setSubUrl}
                  />
                )}
                {resolving && (
                  <div className="absolute inset-0 grid place-items-center">
                    <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#22D3EE] border-t-transparent" role="status" aria-label="Resolving streams" />
                  </div>
                )}
                {!resolving && !active && (
                  <div className="absolute inset-0 grid place-items-center bg-black/60 p-6 text-center">
                    <div>
                      <p className="text-lg font-semibold text-zinc-200">No streams found</p>
                      <p className="mt-1 text-sm text-zinc-400">{resolveError ?? 'No enabled source returned a playable stream for this title.'}</p>
                      <Button variant="neon" className="mt-4" onClick={() => void resolve()}>Retry</Button>
                    </div>
                  </div>
                )}
                {resumeAt !== null && !resumeApplied.current && active && (
                  <button
                    type="button"
                    className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-2 text-sm backdrop-blur hover:border-[#22D3EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
                    onClick={() => { if (videoRef.current) { videoRef.current.currentTime = resumeAt; resumeApplied.current = true; setResumeAt(null); } }}
                  >
                    ▶ Resume from {Math.floor(resumeAt / 60)}m
                  </button>
                )}
                {countdown !== null && nextEp && (
                  <div className="absolute inset-x-0 top-0 flex items-center justify-end gap-3 bg-gradient-to-b from-black/80 to-transparent p-4">
                    <span className="text-sm text-zinc-200">Next: S{nextEp.season}E{nextEp.episode} in {countdown}s</span>
                    <Button variant="violet" size="sm" onClick={() => { const q = new URLSearchParams({ id: nextEp.id, mediaType: initial.mediaType, episodeId: nextEp.id, season: String(nextEp.season), episode: String(nextEp.episode), title: initial.title }); router.push(`/watch?${q.toString()}`); }}>Play now</Button>
                    <Button variant="ghost" size="sm" onClick={() => setCountdown(null)}>Cancel</Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Source picker */}
          <section aria-label="Available streams" className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">Sources</h2>
            {resolving ? (
              <div className="mt-3 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : streams.length === 0 ? (
              <p className="mt-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-zinc-400">Nothing playable was found. Try again later or check the <Link href="/admin" className="text-[#22D3EE] hover:underline">source dashboard</Link>.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {streams.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setActive(s)}
                      className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]',
                        s.id === active?.id ? 'border-[#22D3EE]/60 bg-[#22D3EE]/10' : 'border-white/10 bg-white/5 hover:border-white/25')}
                    >
                      <Badge variant="neon">{s.quality}</Badge>
                      <span className="min-w-0 flex-1 truncate text-sm">{s.source} · {s.kind}</span>
                      {s.seeders !== undefined && <span className="text-xs text-emerald-400">⬆ {s.seeders}</span>}
                      {s.sizeBytes !== undefined && <span className="text-xs text-zinc-500">{(s.sizeBytes / 1e9).toFixed(1)} GB</span>}
                      {typeof s.reliability === 'number' && <Badge variant="outline">{Math.round(s.reliability * 100)}%</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Episodes sidebar */}
        {isSeries && (
          <aside aria-label="Episodes">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">Episodes</h2>
            {episodes.length === 0 ? (
              <p className="mt-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-zinc-400">No episode list available for this title.</p>
            ) : (
              <ul className="mt-3 max-h-[70vh] space-y-1 overflow-auto pr-1">
                {episodes.map((ep) => {
                  const current = String(ep.id) === String(initial.episodeId);
                  const href = `/watch?${new URLSearchParams({ id: initial.id, mediaType: initial.mediaType, episodeId: ep.id, season: String(ep.season), episode: String(ep.episode), title: initial.title }).toString()}`;
                  return (
                    <li key={ep.id}>
                      <Link href={href} className={cn('block rounded-lg px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]', current ? 'bg-[#22D3EE]/15 text-[#22D3EE]' : 'text-zinc-300 hover:bg-white/10')}>
                        S{ep.season}E{ep.episode}{ep.title ? ` — ${ep.title}` : ''}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}