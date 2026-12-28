import { WatchClient } from '@/components/watch-client';

export const metadata = { title: 'Watch — BeamerStreamer' };

export default async function WatchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === 'string' ? sp[k] : undefined);
  return (
    <WatchClient
      initial={{
        id: get('id') ?? '',
        tmdbId: get('tmdbId'),
        mediaType: get('mediaType') ?? 'movie',
        episodeId: get('episodeId') ?? null,
        season: get('season'),
        episode: get('episode'),
        title: get('title') ?? 'BeamerStreamer',
        year: get('year'),
        imdbId: get('imdbId'),
      }}
    />
  );
}