'use client';

import Link from 'next/link';
import { Play, Star } from 'lucide-react';
import { cn, seededRandom } from '@/lib/utils';

export interface CardHit {
  id: string;
  title: string;
  year?: number;
  mediaType: 'movie' | 'series' | 'anime' | string;
  poster?: string | null;
  tmdbId?: number;
  rating?: number;
}

const GRADIENTS = [
  'from-cyan-500/40 via-slate-900 to-violet-600/40',
  'from-violet-600/40 via-slate-900 to-cyan-500/30',
  'from-emerald-500/30 via-slate-900 to-cyan-500/40',
  'from-rose-500/30 via-slate-900 to-violet-500/40',
  'from-amber-500/30 via-slate-900 to-emerald-500/30',
];

/** Poster card with graceful gradient fallback when artwork is missing. */
export function MediaCard({ hit, className }: { hit: CardHit; className?: string }) {
  const seed = hit.tmdbId ?? hit.id.length * 977 + hit.title.length;
  const rnd = seededRandom(seed);
  const gradient = GRADIENTS[Math.floor(rnd() * GRADIENTS.length)];
  const initials = hit.title
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

  return (
    <Link
      href={`/title/${encodeURIComponent(hit.id)}`}
      className={cn('group relative block shrink-0 w-[160px] md:w-[196px]', className)}
      aria-label={hit.title}
    >
      <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-zinc-900 transition-transform duration-200 group-hover:scale-[1.04] group-hover:border-cyan-400/40">
        {hit.poster ? (
          // External poster CDN — next/image domains unknown per-source.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hit.poster}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : null}
        {!hit.poster && (
          <div className={cn('absolute inset-0 flex items-center justify-center bg-gradient-to-br', gradient)}>
            <span className="text-3xl font-black text-white/30">{initials}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-400/90 text-black shadow-lg shadow-cyan-400/30">
            <Play className="h-5 w-5 fill-current" aria-hidden />
          </span>
        </div>
        {typeof hit.rating === 'number' && hit.rating > 0 && (
          <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
            <Star className="h-3 w-3 fill-current" aria-hidden /> {hit.rating.toFixed(1)}
          </span>
        )}
      </div>
      <p className="mt-1.5 line-clamp-1 text-sm font-medium text-zinc-200">{hit.title}</p>
      <p className="text-xs text-zinc-500">
        {hit.year ?? ''} {hit.mediaType ? `· ${hit.mediaType}` : ''}
      </p>
    </Link>
  );
}