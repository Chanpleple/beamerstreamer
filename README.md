# BeamerStreamer

Self-hostable, free, ad-free streaming aggregator. BeamerStreamer does **not** host video — it searches a registry of sources, resolves playable stream URLs server-side (no CORS pain), and plays them in a custom embedded player.

- **Stack:** Next.js 15 (App Router) · TypeScript · Tailwind · shadcn/ui · Drizzle/Postgres · hls.js · dash.js
- **Zero cost:** no API keys required — ships with a bundled demo catalog. Add a free TMDB key for real metadata.
- **Works with or without a database:** in-memory fallbacks everywhere.

## Quick start (no keys, no DB)

```bash
npm install
npm run dev
# open http://localhost:3000
```

## With Postgres + TMDB (recommended)

```bash
cp .env.example .env.local   # fill in DATABASE_URL and TMDB_API_KEY
npm run db:migrate           # applies drizzle/ migrations
npm run db:seed              # seeds source priorities
npm run dev
```

## Docker (one command)

```bash
docker compose up --build
# app on http://localhost:3000 with Postgres attached
```

## Accounts + cloud sync with Supabase (optional)

Anonymous browsing works with zero configuration. To enable real accounts,
2FA and cross-device continue-watching sync:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run `supabase/migrations/20261228000000_init.sql`
   (creates all tables, indexes and Row Level Security policies).
3. Create a **public storage bucket** named `avatars` (Storage → New bucket).
4. In **Authentication → URL Configuration**, add:
   - Site URL: your app URL (e.g. `http://localhost:3000`)
   - Redirect URL: `<your-origin>/api/auth/callback`
5. Copy into `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   SUPABASE_STORAGE_BUCKET=avatars
   ```
6. Restart the app. The `/account` page shows whether Supabase is configured.

Notes:
- Without Supabase env vars the app falls back to a local file-backed account
  store — fine for a single server, but progress won't sync across devices.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only and is never sent to the browser.
- **GitHub Pages limitation:** this app uses Next.js server routes (API, auth
  callbacks, SSR). GitHub Pages can only host static output, so deploy to a
  Node host (VPS, Docker, Render, Railway, etc.) for accounts to work.

## Architecture

```
src/lib/sources/     one adapter file per source (self-contained)
  registry.ts        loads adapters, tags by type/lang/reliability
  health.ts          circuit breaker + retry budget per source
src/lib/resolver.ts  fan-out → dedupe by TMDB ID → rank → fallback
src/lib/db/          Drizzle schema + aggressive metadata cache
src/app/api/         search, streams, episodes, subtitles, mylist,
                     progress, ratings, live, admin, torrent proxy
src/components/      player (engine + custom controls), watch client,
                     nav, media cards, skeletons
```

### Source adapter interface

Every source implements `SourceAdapter` in a single file:

```ts
export const mySource: SourceAdapter = {
  name: 'myhost',
  tags: ['movie', 'series'],
  languages: ['en'],
  reliability: 0.8,
  async getStreams(mediaId) { /* return ResolvedStream[] */ },
};
```

Then add one line to `src/lib/sources/index.ts`. See **Adding a new source** below.

### Sources included

| Category | Sources |
|---|---|
| Embeds | Vidsrc, VidLink, Vidfast, EmbedSU, MultiEmbed, 2Embed, SuperEmbed |
| Torrent | Torrentio, YTS, 1337x, EZTV (+ WebTorrent magnet streaming via `/api/stream/torrent`) |
| Anime | AnimeKai, Gogoanime, Aniwatch |
| Live | IPTV M3U import + public channel packs |
| Subtitles | OpenSubtitles-style endpoints |
| Metadata | TMDB (primary), AniList (anime), demo fallback catalog |

## Features

- Resolver pipeline: parallel fan-out, dedupe by TMDB ID, rank by resolution/bitrate/reliability, auto-fallback on dead links, HEAD-probe pre-flight
- Per-source health dashboard (`/admin`) with uptime, latency, fail rate, auto-disable, manual toggles
- Custom player: quality/audio/subtitle menus, ±10s, speed, PiP, keyboard shortcuts, resume position, next-episode autoplay countdown
- Watchlist, continue-watching, ratings, history — anonymous (localStorage id) or Better Auth accounts
- Instant fuzzy search with keyboard nav (`/` to focus, arrows, Enter), filter chips
- PWA: installable, offline shell via service worker
- Dark-first UI (#0A0A0B / neon cyan #22D3EE / violet), glassmorphism, reduced-motion support

## Adding a new source

1. Create `src/lib/sources/myhost.ts`:

```ts
import type { SourceAdapter, ResolvedStream } from './types';

export const myhost: SourceAdapter = {
  name: 'myhost',
  tags: ['movie', 'series'],
  languages: ['en'],
  reliability: 0.7,
  async getStreams(mediaId, opts) {
    const url = `https://myhost.example/embed/${opts.imdbId ?? mediaId}`;
    const res = await fetch(url, { headers: { Referer: 'https://myhost.example' } });
    if (!res.ok) throw new Error(`myhost ${res.status}`);
    const s: ResolvedStream = {
      id: `myhost:${mediaId}`, source: 'myhost', kind: 'embed',
      url, quality: 'unknown', reliability: 0.7,
    };
    return [s];
  },
};
```

2. Register it in `src/lib/sources/index.ts`.
3. Done — it appears in `/admin`, participates in resolution, and shows reliability badges.

## Environment variables

See `.env.example`. Everything is optional:

- `DATABASE_URL` — Postgres for cache/watchlist/health persistence
- `TMDB_API_KEY` — real metadata + posters
- `ANILIST_CLIENT_ID` / `ANILIST_CLIENT_SECRET` — anime metadata

## Scripts

`npm run dev` · `npm run build` · `npm run start` · `npm run db:generate` · `npm run db:migrate` · `npm run db:seed` · `npm run db:studio`

## License

MIT