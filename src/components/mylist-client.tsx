'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Bookmark, Plus } from 'lucide-react';
import { api } from '@/lib/client';
import { MediaCard, type CardHit } from '@/components/media-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface WatchlistItem {
  tmdbId: number;
  mediaType: 'movie' | 'series' | 'anime';
  title?: string;
  poster?: string;
  addedAt?: number;
}

export function MyListClient() {
  const [items, setItems] = useState<WatchlistItem[] | null>(null);

  const load = useCallback(() => {
    api<{ items: WatchlistItem[] }>('/api/mylist')
      .then((r) => setItems(r.items ?? []))
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(item: WatchlistItem) {
    setItems((prev) => (prev ? prev.filter((i) => i.tmdbId !== item.tmdbId) : prev));
    try {
      await api(`/api/mylist?tmdbId=${item.tmdbId}`, { method: 'DELETE' });
      toast.success(`Removed ${item.title ?? item.tmdbId} from your list`);
    } catch {
      toast.error('Failed to remove');
      load();
    }
  }

  const list = items ?? [];
  const hits: CardHit[] = list.map((i) => ({
    id: `${i.mediaType === 'movie' ? 'movie' : 'tv'}-${i.tmdbId}`,
    title: i.title ?? `#${i.tmdbId}`,
    mediaType: i.mediaType,
    poster: i.poster ?? null,
    tmdbId: i.tmdbId,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <Bookmark className="h-6 w-6 text-cyan-400" aria-hidden />
        <h1 className="text-2xl font-bold">My List</h1>
      </div>

      {items === null ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="aspect-video w-full rounded-xl" />
          ))}
        </div>
      ) : hits.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-white/10 py-20 text-center">
          <Plus className="h-10 w-10 text-zinc-600" aria-hidden />
          <p className="text-zinc-400">Your list is empty.</p>
          <Link href="/">
            <Button variant="neon">Browse titles</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {hits.map((h, idx) => (
            <div key={h.id} className="relative group">
              <MediaCard hit={h} className="w-full" />
              <button
                type="button"
                aria-label={`Remove ${list[idx]?.title ?? h.title} from My List`}
                onClick={() => void remove(list[idx]!)}
                className="absolute right-2 top-2 z-10 rounded-full bg-black/70 p-1.5 text-zinc-300 opacity-0 transition-opacity hover:text-rose-400 focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Bookmark className="h-4 w-4 fill-current" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}