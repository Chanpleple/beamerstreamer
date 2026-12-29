-- ============================================================================
-- BeamerStreamer — initial cloud schema
-- Run in the Supabase SQL editor, or via `supabase db push`.
-- Creates all user-data tables, Row Level Security policies, the signup
-- trigger and the public "avatars" storage bucket.
-- ============================================================================

-- ── profiles ────────────────────────────────────────────────────────────────
-- One row per auth user. id = auth.users.id (single profile per account for
-- now; profile_id columns elsewhere keep multi-profile possible later).
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text unique,
  display_name text,
  avatar_url   text,
  language     text not null default 'en',
  theme        text not null default 'dark',
  privacy      text not null default 'private' check (privacy in ('private', 'public')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id); -- also prevents reassigning ownership

-- ── watch_progress ──────────────────────────────────────────────────────────
create table if not exists public.watch_progress (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  profile_id       uuid references public.profiles (id) on delete cascade,
  tmdb_id          integer not null,
  media_type       text not null check (media_type in ('movie', 'series', 'anime')),
  episode_id       text,
  season_number    integer not null default 1,
  episode_number   integer not null default 1,
  position_seconds numeric not null default 0 check (position_seconds >= 0),
  duration_seconds numeric not null default 0 check (duration_seconds >= 0),
  completed        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- One progress record per user+media+episode.
create unique index if not exists watch_progress_unique
  on public.watch_progress (
    user_id, tmdb_id, media_type, coalesce(episode_id, '')
  );
create index if not exists watch_progress_user_updated
  on public.watch_progress (user_id, updated_at desc);

alter table public.watch_progress enable row level security;

drop policy if exists "watch_progress_select_own" on public.watch_progress;
create policy "watch_progress_select_own" on public.watch_progress
  for select using (auth.uid() = user_id);

drop policy if exists "watch_progress_insert_own" on public.watch_progress;
create policy "watch_progress_insert_own" on public.watch_progress
  for insert with check (auth.uid() = user_id);

drop policy if exists "watch_progress_update_own" on public.watch_progress;
create policy "watch_progress_update_own" on public.watch_progress
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "watch_progress_delete_own" on public.watch_progress;
create policy "watch_progress_delete_own" on public.watch_progress
  for delete using (auth.uid() = user_id);

-- ── watch_history ───────────────────────────────────────────────────────────
create table if not exists public.watch_history (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  media_id    integer not null,
  media_type  text not null check (media_type in ('movie', 'series', 'anime')),
  episode_id  text,
  watched_at  timestamptz not null default now()
);

create index if not exists watch_history_user_watched
  on public.watch_history (user_id, watched_at desc);

alter table public.watch_history enable row level security;

drop policy if exists "watch_history_select_own" on public.watch_history;
create policy "watch_history_select_own" on public.watch_history
  for select using (auth.uid() = user_id);

drop policy if exists "watch_history_insert_own" on public.watch_history;
create policy "watch_history_insert_own" on public.watch_history
  for insert with check (auth.uid() = user_id);

drop policy if exists "watch_history_delete_own" on public.watch_history;
create policy "watch_history_delete_own" on public.watch_history
  for delete using (auth.uid() = user_id);

-- ── watchlist ───────────────────────────────────────────────────────────────
create table if not exists public.watchlist (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  media_id    integer not null,
  media_type  text not null check (media_type in ('movie', 'series', 'anime')),
  title       text,
  poster      text,
  added_at    timestamptz not null default now(),
  unique (user_id, media_id, media_type)
);

alter table public.watchlist enable row level security;

drop policy if exists "watchlist_select_own" on public.watchlist;
create policy "watchlist_select_own" on public.watchlist
  for select using (auth.uid() = user_id);

drop policy if exists "watchlist_insert_own" on public.watchlist;
create policy "watchlist_insert_own" on public.watchlist
  for insert with check (auth.uid() = user_id);

drop policy if exists "watchlist_update_own" on public.watchlist;
create policy "watchlist_update_own" on public.watchlist
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "watchlist_delete_own" on public.watchlist;
create policy "watchlist_delete_own" on public.watchlist
  for delete using (auth.uid() = user_id);

-- ── favorites ───────────────────────────────────────────────────────────────
create table if not exists public.favorites (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  media_id    integer not null,
  media_type  text not null check (media_type in ('movie', 'series', 'anime')),
  title       text,
  poster      text,
  added_at    timestamptz not null default now(),
  unique (user_id, media_id, media_type)
);

alter table public.favorites enable row level security;

drop policy if exists "favorites_select_own" on public.favorites;
create policy "favorites_select_own" on public.favorites
  for select using (auth.uid() = user_id);

drop policy if exists "favorites_insert_own" on public.favorites;
create policy "favorites_insert_own" on public.favorites
  for insert with check (auth.uid() = user_id);

drop policy if exists "favorites_delete_own" on public.favorites;
create policy "favorites_delete_own" on public.favorites
  for delete using (auth.uid() = user_id);

-- ── user_ratings ────────────────────────────────────────────────────────────
create table if not exists public.user_ratings (
  user_id    uuid not null references auth.users (id) on delete cascade,
  tmdb_id    integer not null,
  rating     integer not null check (rating between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, tmdb_id)
);

alter table public.user_ratings enable row level security;

drop policy if exists "user_ratings_all_own" on public.user_ratings;
create policy "user_ratings_all_own" on public.user_ratings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── user_settings ───────────────────────────────────────────────────────────
create table if not exists public.user_settings (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  profile_id          uuid references public.profiles (id) on delete cascade,
  language            text not null default 'en',
  theme               text not null default 'dark',
  autoplay            boolean not null default true,
  autoplay_next       boolean not null default true,
  subtitle_prefs      jsonb not null default '{}'::jsonb,
  playback_prefs      jsonb not null default '{}'::jsonb,
  updated_at          timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── devices ─────────────────────────────────────────────────────────────────
-- Approximate device tracking (user-agent derived, NOT a fingerprint).
create table if not exists public.devices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  device_name text not null,
  device_type text not null default 'other'
              check (device_type in ('desktop', 'mobile', 'tablet', 'tv', 'other')),
  last_active timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  unique (user_id, device_name)
);

alter table public.devices enable row level security;

drop policy if exists "devices_select_own" on public.devices;
create policy "devices_select_own" on public.devices
  for select using (auth.uid() = user_id);

drop policy if exists "devices_insert_own" on public.devices;
create policy "devices_insert_own" on public.devices
  for insert with check (auth.uid() = user_id);

drop policy if exists "devices_update_own" on public.devices;
create policy "devices_update_own" on public.devices
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "devices_delete_own" on public.devices;
create policy "devices_delete_own" on public.devices
  for delete using (auth.uid() = user_id);

-- ── collections ─────────────────────────────────────────────────────────────
create table if not exists public.collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  name        text not null,
  description text,
  items       jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.collections enable row level security;

drop policy if exists "collections_all_own" on public.collections;
create policy "collections_all_own" on public.collections
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── mfa_recovery_codes ──────────────────────────────────────────────────────
-- Hashed recovery codes for TOTP MFA (never stored in plaintext).
create table if not exists public.mfa_recovery_codes (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at   timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, code_hash)
);

alter table public.mfa_recovery_codes enable row level security;

-- Only readable/writable by the owner; verification happens server-side with
-- the cookie-scoped client, so auth.uid() = user_id is sufficient.
drop policy if exists "mfa_recovery_all_own" on public.mfa_recovery_codes;
create policy "mfa_recovery_all_own" on public.mfa_recovery_codes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── signup trigger: auto-create the profile row ─────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'username', ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at fresh on editable tables.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists watch_progress_touch on public.watch_progress;
create trigger watch_progress_touch before update on public.watch_progress
  for each row execute function public.touch_updated_at();

-- ── storage: public avatars bucket ──────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- Each user may only write inside a folder named after their own uid.
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_owner_upload" on storage.objects;
create policy "avatars_owner_upload" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_owner_update" on storage.objects;
create policy "avatars_owner_update" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_owner_delete" on storage.objects;
create policy "avatars_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );