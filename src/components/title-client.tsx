'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Play, Star, Bookmark, BookmarkCheck, Loader2, Calendar, Layers } from 'lucide-react';
import { api } from '@/lib/client';
import type { EpisodeRef, ResolvedStream, TitleDetails } from '@/lib/sources/types';
import { cn, qualityLabel } from '@/lib/utils';
import { MediaCard, type CardHit } from '@/components/media-card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

interface TitleResponse {
  details: TitleDetails | null;
}
interface EpisodesResponse {
  episodes: EpisodeRef[];
}
interface StreamsResponse {
  streams: ResolvedStream[];
}
interface MyListResponse {
  items: { tmdbId: number }[];
}

const RELIABILITY_COLORS = ['bg-rose-400/20 text-rose-200', 'bg-amber-400/20 text-amber-200', 'bg-cyan-400/20 text-cyan-200'];

function reliabilityBadge(score?: number) {
  if (score == null) return null;
  const cls = RELIABILITY_COLORS[Math.min(2, Math.floor((score / 100) * 3))];
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', cls)} title="Source reliability score">
      {Math.round(score)}% reliable
    </span>
  );
}

export function TitleClient({ id }: { id: string }) {
  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeRef[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [episodeId, setEpisodeId] = useState<string | null>(null);
  const [streams, setStreams] = useState<ResolvedStream[]>([]);
  const [resolving, setResolving] = useState(false);
  const [inList, setInList] = useState(false);
  const [similar, setSimilar] = useState<CardHit[]>([]);

  // Load details
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    api<TitleResponse>(`/api/title/${encodeURIComponent(id)}`)
      .then(async (d) => {
        if (!alive) return;
        setDetails(d.details);
        if (d.details?.mediaType === 'anime' || d.details?.mediaType === 'series') {
          const s = d.details.seasons?.[0]?.season ?? 1;
          setSeason(s);
        }
        if (d.details?.tmdbId) {
          try {
            const ml = await api<MyListResponse>('/api/mylist');
            if (alive) setInList(ml.items.some((i) => i.tmdbId === d.details!.tmdbId));
          } catch {
            /* ignore */
          }
          try {
            const s = await api<{ hits: { id: string; title: string; year?: number; mediaType: string; poster?: string | null }[] }>(
              `/api/search?q=${encodeURIComponent(d.details.title)}`,
            );
            if (alive) {
              setSimilar(
                s.hits
                  .filter((h) => h.id !== id)
                  .slice(0, 10)
                  .map((h) => ({ id: h.id, title: h.title, year: h.year, mediaType: h.mediaType, poster: h.poster })),
              );
            }
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {
        if (alive) setNotFound(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  // Load episodes when season changes
  useEffect(() => {
    if (!details) return;
    if (details.mediaType === 'anime') {
      let alive = true;
      api<EpisodesResponse>(`/api/episodes?id=${encodeURIComponent(id)}`)
        .then((d) => alive && setEpisodes(d.episodes))
        .catch(() => alive && setEpisodes([]));
      return () => {
        alive = false;
      };
    }
    if (details.mediaType === 'series' && season != null) {
      let alive = true;
      setEpisodes([]);
      // Keyless catalogs (tvmaze-*) have no TMDB id — the tvmaze adapter
      // returns the full episode list for the raw id instead.
      const epId = details.tmdbId
        ? `tv-${details.tmdbId}-s${season}`
        : id.startsWith('tvmaze-')
          ? `${id}-s${season}`
          : `tv-${id}-s${season}`;
      api<EpisodesResponse>(`/api/episodes?id=${encodeURIComponent(epId)}`)
        .then((d) => alive && setEpisodes(d.episodes))
        .catch(() => alive && setEpisodes([]));
      return () => {
        alive = false;
      };
    }
    setEpisodes([]);
    return undefined;
  }, [details, season, id]);

  const resolve = useCallback(
    async (epId: string | null) => {
      if (!details) return;
      setResolving(true);
      setStreams([]);
      try {
        const body: Record<string, unknown> = {
          mediaId: id,
          tmdbId: details.tmdbId ?? undefined,
          mediaType: details.mediaType,
          episodeId: epId ?? undefined,
          title: details.title,
          year: details.year ?? undefined,
          imdbId: (details as { imdbId?: string }).imdbId ?? undefined,
        };
        const d = await api<StreamsResponse>('/api/streams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        setStreams(d.streams);
      } catch {
        setStreams([]);
      } finally {
        setResolving(false);
      }
    },
    [details, id],
  );

  useEffect(() => {
    if (details && details.mediaType === 'movie') void resolve(null);
  }, [details, resolve]);

  const toggleList = async () => {
    if (!details?.tmdbId) return;
    if (inList) {
      await api(`/api/mylist?tmdbId=${details.tmdbId}`, { method: 'DELETE' }).catch(() => {});
      setInList(false);
    } else {
      await api('/api/mylist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tmdbId: details.tmdbId, mediaType: details.mediaType, title: details.title, poster: details.poster }),
      }).catch(() => {});
      setInList(true);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 pt-6">
        <Skeleton className="mb-6 h-[380px] w-full rounded-2xl" />
        <Skeleton className="mb-3 h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (notFound || !details) {
    return (
      <div className="glass mx-auto mt-16 max-w-lg rounded-xl p-8 text-center">
        <p className="text-lg font-semibold text-zinc-200">Title not found</p>
        <p className="mt-1 text-sm text-zinc-400">No metadata source recognized this id.</p>
        <Link href="/search" className={cn(buttonVariants({ variant: 'outline', className: 'mt-4' }))}>
          Back to search
        </Link>
      </div>
    );
  }

  const isSeries = details.mediaType === 'series' || details.mediaType === 'anime';
  const seasons = details.seasons ?? [];
  const playHref = () => {
    const sp = new URLSearchParams({ id, mediaType: details.mediaType });
    if (details.tmdbId) sp.set('tmdbId', String(details.tmdbId));
    if (details.year) sp.set('year', String(details.year));
    sp.set('title', details.title);
    if (episodeId) sp.set('episodeId', episodeId);
    const ep = episodes.find((e) => e.id === episodeId);
    if (ep) {
      if (season != null) sp.set('season', String(season));
      sp.set('episode', String(ep.episode));
    }
    return `/watch?${sp.toString()}`;
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-16">
      {/* Backdrop header */}
      <div className="relative mb-6 overflow-hidden rounded-2xl border border-white/10">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/15 via-zinc-950 to-violet-600/15" aria-hidden />
        <div className="relative flex flex-col gap-6 p-6 md:flex-row md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {details.poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={details.poster}
              alt=""
              className="h-56 w-auto shrink-0 rounded-lg border border-white/10 object-cover"
              onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
            />
          ) : (
            <div className="flex h-56 w-40 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/30 to-violet-600/30 text-4xl font-black text-white/40">
              {details.title.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-white md:text-4xl">{details.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-zinc-400">
              {details.year ? (
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" aria-hidden /> {details.year}
                </span>
              ) : null}
              {details.rating ? (
                <span className="flex items-center gap-1 text-amber-300">
                  <Star className="h-4 w-4 fill-current" aria-hidden /> {details.rating.toFixed(1)}
                </span>
              ) : null}
              <Badge>{details.mediaType}</Badge>
            </div>
            {details.synopsis ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-300">{details.synopsis}</p> : null}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href={playHref()} className={cn(buttonVariants({ size: 'lg', className: 'bg-cyan-400 text-black hover:bg-cyan-300' }))}>
                <Play className="h-4 w-4 fill-current" aria-hidden /> Play best
              </Link>
              {details.tmdbId ? (
                <button
                  onClick={toggleList}
                  aria-pressed={inList}
                  className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'border-white/20')}
                >
                  {inList ? <BookmarkCheck className="h-4 w-4 text-cyan-300" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
                  {inList ? 'In My List' : 'My List'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Seasons + episodes */}
      {isSeries && (
        <section aria-label="Episodes" className="mb-8">
          {seasons.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Seasons">
              {seasons.map((s) => (
                <button
                  key={s.season}
                  role="tab"
                  aria-selected={season === s.season}
                  onClick={() => {
                    setSeason(s.season);
                    setEpisodeId(null);
                  }}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm',
                    season === s.season
                      ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  <Layers className="mr-1 inline h-3.5 w-3.5" aria-hidden /> Season {s.season}
                </button>
              ))}
            </div>
          )}
          {episodes.length === 0 ? (
            <div className="glass rounded-xl p-5 text-sm text-zinc-400">
              No episode list available from connected sources for this title.
            </div>
          ) : (
            <ol className="grid gap-2 sm:grid-cols-2">
              {episodes.map((ep) => (
                <li key={ep.id}>
                  <button
                    onClick={() => {
                      setEpisodeId(ep.id);
                      void resolve(ep.id);
                    }}
                    aria-pressed={episodeId === ep.id}
                    className={cn(
                      'glass flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:border-cyan-400/40',
                      episodeId === ep.id && 'border-cyan-400/60 ring-1 ring-cyan-400/50',
                    )}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-sm font-semibold text-zinc-300">
                      {ep.episode}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-zinc-100">{ep.title || `Episode ${ep.episode}`}</span>
                      {ep.aired ? <span className="text-xs text-zinc-500">{ep.aired}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* Source picker */}
      <section aria-label="Available streams">
        <h2 className="mb-3 text-lg font-semibold text-zinc-100">Sources</h2>
        {resolving ? (
          <div className="glass flex items-center gap-3 rounded-xl p-5 text-sm text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-300" aria-hidden />
            Searching all sources for the best stream…
          </div>
        ) : streams.length === 0 ? (
          <div className="glass rounded-xl p-5 text-sm text-zinc-400">
            No streams found. {isSeries && !episodeId ? 'Pick an episode above to search for streams.' : 'Try another source from the admin page or pick a different title.'}
          </div>
        ) : (
          <ul className="grid gap-2">
            {streams.map((s, i) => (
              <li key={s.id} className="glass flex flex-wrap items-center gap-3 rounded-lg p-3">
                <Badge variant={i === 0 ? 'neon' : undefined}>{i === 0 ? 'BEST' : qualityLabel(s.quality)}</Badge>
                <span className="text-sm font-medium text-zinc-100">{s.source}</span>
                <Badge variant="violet">{s.kind}</Badge>
                {s.quality ? <span className="text-xs text-zinc-400">{qualityLabel(s.quality)}</span> : null}
                {s.seeders != null ? <span className="text-xs text-emerald-300">{s.seeders} seeds</span> : null}
                {reliabilityBadge(s.reliability)}
                <span className="ml-auto">
                  <Link href={playHref()} className={cn(buttonVariants({ size: 'sm', variant: 'ghost' }), 'text-cyan-300')}>
                    <Play className="h-3.5 w-3.5" aria-hidden /> Play
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Similar */}
      {similar.length > 0 && (
        <section aria-label="Similar titles" className="mt-10">
          <h2 className="mb-3 text-lg font-semibold text-zinc-100">Similar titles</h2>
          <div className="rail flex gap-3 overflow-x-auto pb-2">
            {similar.map((h) => (
              <MediaCard key={h.id} hit={h} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}