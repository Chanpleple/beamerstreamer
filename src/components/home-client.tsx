'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Play, Info, Star, Sparkles } from 'lucide-react';
import { api } from '@/lib/client';
import type { SearchHit } from '@/lib/sources/types';
import { MediaCard, type CardHit } from '@/components/media-card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface TrendingResponse {
  hits: SearchHit[];
}

function toCard(h: SearchHit): CardHit {
  return {
    id: h.id,
    title: h.title,
    year: h.year,
    mediaType: h.mediaType,
    poster: h.poster,
    tmdbId: h.tmdbId,
  };
}

type RowAccent = 'cyan' | 'violet' | 'amber' | 'rose';

const ROW_ACCENTS: Record<RowAccent, { bar: string; text: string }> = {
  cyan: { bar: 'bg-cyan-400', text: 'text-cyan-300/80' },
  violet: { bar: 'bg-violet-400', text: 'text-violet-300/80' },
  amber: { bar: 'bg-amber-400', text: 'text-amber-300/80' },
  rose: { bar: 'bg-rose-400', text: 'text-rose-300/80' },
};

function Row({
  title,
  subtitle,
  accent,
  hits,
  loading,
  layout = 'rail',
}: {
  title: string;
  subtitle?: string;
  accent: RowAccent;
  hits: CardHit[];
  loading: boolean;
  layout?: 'rail' | 'grid';
}) {
  const a = ROW_ACCENTS[accent];
  return (
    <section aria-label={title} className="mb-10">
      <div className="mb-3 flex items-center gap-3 px-1">
        <span className={cn('h-6 w-1 rounded-full', a.bar)} aria-hidden />
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-100">{title}</h2>
          {subtitle ? <p className={cn('text-xs', a.text)}>{subtitle}</p> : null}
        </div>
      </div>
      {layout === 'grid' ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
          {loading
            ? Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[2/3] w-full" />
              ))
            : hits.map((h) => <MediaCard key={h.id} hit={h} className="w-full" />)}
        </div>
      ) : (
        <div className="rail flex gap-3 overflow-x-auto pb-2">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[2/3] w-[140px] shrink-0 md:w-[164px]" />
              ))
            : hits.map((h) => <MediaCard key={h.id} hit={h} />)}
        </div>
      )}
      {!loading && hits.length === 0 && (
        <p className="px-1 text-sm text-zinc-500">Nothing here yet — add a TMDB key or check back soon.</p>
      )}
    </section>
  );
}

/** Hero billboard: auto-rotating backdrop of trending titles. */
function Hero({ hits }: { hits: CardHit[] }) {
  const [index, setIndex] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    if (reduced || hits.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % hits.length), 8000);
    return () => clearInterval(t);
  }, [hits.length, reduced]);

  const hero = hits[index];
  if (!hero) {
    return <Skeleton className="mb-10 h-[420px] w-full rounded-2xl" />;
  }

  return (
    <div className="relative mb-10 overflow-hidden rounded-2xl border border-white/10">
      <div className="neon-glow absolute inset-0 bg-gradient-to-br from-cyan-500/20 via-zinc-950 to-violet-600/20" />
      <div className="relative flex min-h-[380px] flex-col justify-end gap-3 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent p-6 md:min-h-[460px] md:p-10">
        <div className="flex items-center gap-2">
          <Badge variant="neon">
            <Sparkles className="mr-1 h-3 w-3" aria-hidden /> Trending #{index + 1}
          </Badge>
          {hero.year ? <span className="text-sm text-zinc-400">{hero.year}</span> : null}
        </div>
        <h1 className="max-w-2xl text-3xl font-black tracking-tight text-white md:text-5xl">
          {hero.title}
        </h1>
        <p className="max-w-xl text-sm text-zinc-400">
          Streaming from every connected source. Pick the best link automatically or choose a
          provider on the title page.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/watch?id=${encodeURIComponent(hero.id)}`}
            className={buttonVariants({ className: 'bg-cyan-400 text-black hover:bg-cyan-300' })}
          >
            <Play className="mr-1 h-4 w-4 fill-current" aria-hidden /> Play best
          </Link>
          <Link
            href={`/title/${encodeURIComponent(hero.id)}`}
            className={buttonVariants({ variant: 'outline', className: 'border-white/20 bg-white/5 backdrop-blur' })}
          >
            <Info className="mr-1 h-4 w-4" aria-hidden /> Details
          </Link>
        </div>
        {hits.length > 1 && (
          <div className="mt-2 flex gap-1.5" role="tablist" aria-label="Billboard slides">
            {hits.map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === index}
                aria-label={`Slide ${i + 1}`}
                onClick={() => setIndex(i)}
                className={
                  i === index
                    ? 'h-1.5 w-6 rounded-full bg-cyan-400 transition-all'
                    : 'h-1.5 w-3 rounded-full bg-white/25 transition-all hover:bg-white/50'
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function HomeClient() {
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<TrendingResponse>('/api/trending')
      .then((d) => setHits(d.hits))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const cards = hits.map(toCard);
  const movieCards = cards.filter((c) => c.mediaType === 'movie');
  const seriesCards = cards.filter((c) => c.mediaType === 'series');
  const animeCards = hits
    .filter((h) => h.mediaType === 'anime' || h.genres?.includes('Animation'))
    .map(toCard);

  return (
    <div className="mx-auto max-w-[1400px] px-4">
      <Hero hits={cards} />
      {error && (
        <p className="mb-6 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
          Could not load trending sources: {error}
        </p>
      )}
      <Row
        title="Trending now"
        subtitle="What everyone is watching this week"
        accent="cyan"
        hits={cards}
        loading={loading}
      />
      <Row
        title="Movies"
        subtitle="Feature films & blockbusters"
        accent="violet"
        hits={movieCards}
        loading={loading}
        layout="grid"
      />
      <Row
        title="Series"
        subtitle="Binge-worthy shows"
        accent="amber"
        hits={seriesCards}
        loading={loading}
      />
      {(loading || animeCards.length > 0) && (
        <Row
          title="Anime"
          subtitle="Japanese animation, subbed & dubbed"
          accent="rose"
          hits={animeCards}
          loading={loading}
        />
      )}
      <div className="glass mt-4 mb-10 flex items-center justify-between rounded-xl p-5">
        <div>
          <p className="flex items-center gap-2 font-semibold text-zinc-100">
            <Star className="h-4 w-4 text-amber-300" aria-hidden /> Can’t find something?
          </p>
          <p className="text-sm text-zinc-400">
            Search every connected source at once — or browse live TV channels.
          </p>
        </div>
        <Link href="/search" className="inline-flex items-center gap-1 text-sm font-medium text-cyan-300 hover:text-cyan-200">
          Search <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}