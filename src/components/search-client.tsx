'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search as SearchIcon, SlidersHorizontal, Loader2 } from 'lucide-react';
import { api } from '@/lib/client';
import type { SearchHit } from '@/lib/sources/types';
import { MediaCard, type CardHit } from '@/components/media-card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface SearchResponse {
  hits: SearchHit[];
}

const TYPE_CHIPS = [
  { id: undefined, label: 'Everything' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
] as const;

const YEAR_CHIPS = ['Any year', '2020s', '2010s', '2000s', '1990s'] as const;

function inDecade(year: number | undefined, chip: string): boolean {
  if (chip === 'Any year' || !year) return true;
  const start = Number(chip.slice(0, 4));
  return year >= start && year < start + 10;
}

/** Subsequence fuzzy match — cheap and dependency-free. */
function fuzzyScore(query: string, title: string): number {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const t = title.toLowerCase();
  if (!q) return 0;
  if (t.includes(q)) return 2;
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length ? 1 : -1;
}

export function SearchClient({ initialQuery = '' }: { initialQuery?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState<(typeof TYPE_CHIPS)[number]['id']>(undefined);
  const [yearChip, setYearChip] = useState<(typeof YEAR_CHIPS)[number]>('Any year');
  const [everything, setEverything] = useState(true);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);

  // Focus handler for global "/" shortcut
  useEffect(() => {
    const focus = () => inputRef.current?.focus();
    const el = document.getElementById('search-input');
    el?.addEventListener('bs-focus', focus);
    return () => el?.removeEventListener('bs-focus', focus);
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('q', query.trim());
      if (type && !everything) qs.set('type', type);
      const d = await api<SearchResponse>(`/api/search?${qs.toString()}`);
      setHits(d.hits);
      setCursor(0);
    } catch (e) {
      setError((e as Error).message);
      setHits([]);
    } finally {
      setLoading(false);
    }
  }, [query, type, everything]);

  // Debounced auto-search
  useEffect(() => {
    const t = setTimeout(() => void runSearch(), 300);
    return () => clearTimeout(t);
  }, [runSearch]);

  const filtered = useMemo(() => {
    let list = hits;
    if (yearChip !== 'Any year') list = list.filter((h) => inDecade(h.year, yearChip));
    if (query.trim()) {
      list = list
        .map((h) => ({ h, s: fuzzyScore(query, h.title) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => b.s - a.s)
        .map((x) => x.h);
    }
    return list;
  }, [hits, query, yearChip]);

  const cards: CardHit[] = filtered.map((h) => ({
    id: h.id,
    title: h.title,
    year: h.year,
    mediaType: h.mediaType,
    poster: h.poster,
    tmdbId: h.tmdbId,
  }));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, cards.length - 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = cards[cursor];
      if (hit) router.push(`/title/${encodeURIComponent(hit.id)}`);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16">
      <h1 className="mb-4 text-2xl font-bold text-zinc-100">Search</h1>

      {/* Search input */}
      <div id="search-input" className="relative mb-4">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search everything… (arrows to navigate, Enter to open)"
          aria-label="Search titles"
          className="glass w-full rounded-xl py-3 pl-11 pr-4 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
          autoFocus={Boolean(initialQuery)}
        />
      </div>

      {/* Filter chips */}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        {TYPE_CHIPS.map((chip) => (
          <button
            key={chip.label}
            onClick={() => setType(chip.id)}
            aria-pressed={type === chip.id}
            className={cn(
              'rounded-full border px-3 py-1 text-sm transition-colors',
              type === chip.id
                ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200'
                : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200',
            )}
          >
            {chip.label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-white/10" aria-hidden />
        {YEAR_CHIPS.map((chip) => (
          <button
            key={chip}
            onClick={() => setYearChip(chip)}
            aria-pressed={yearChip === chip}
            className={cn(
              'rounded-full border px-3 py-1 text-sm transition-colors',
              yearChip === chip
                ? 'border-violet-400/60 bg-violet-400/15 text-violet-200'
                : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200',
            )}
          >
            {chip}
          </button>
        ))}
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={everything}
            onChange={(e) => setEverything(e.target.checked)}
            className="h-4 w-4 accent-cyan-400"
          />
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Everything
        </label>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
          Search failed: {error}
        </p>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-[102px] w-full" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <div className="glass mt-10 flex flex-col items-center gap-2 rounded-xl p-10 text-center">
          {query ? <Loader2 className="hidden" aria-hidden /> : null}
          <p className="text-lg font-semibold text-zinc-200">No results</p>
          <p className="text-sm text-zinc-400">
            {query.trim()
              ? `Nothing matched “${query.trim()}”. Try different keywords or clear filters.`
              : 'Start typing to search every connected source.'}
          </p>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-zinc-500">
            {cards.length} result{cards.length === 1 ? '' : 's'}
            {cursor >= 0 && cards.length > 0 ? ` — press Enter to open #${cursor + 1}` : ''}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {cards.map((c, i) => (
              <div
                key={c.id}
                className={cn('rounded-lg transition-shadow', i === cursor && 'ring-2 ring-cyan-400/70')}
                onMouseEnter={() => setCursor(i)}
              >
                <MediaCard hit={c} className="w-full" />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}