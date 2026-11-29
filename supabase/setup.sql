-- Player One: party (multi-user) backend.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Only PUBLIC progress is stored here (level, polygon charge, streak, rank/XP).
-- Objectives, journal and hours never leave each person's device.

create table if not exists public.parties (
  code        text primary key check (code ~ '^[A-Z]{4}-[0-9]{4}$'),
  name        text not null check (char_length(name) between 1 and 40),
  created_by  uuid not null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id               uuid primary key default auth.uid() references auth.users on delete cascade,
  username         text not null check (char_length(username) between 1 and 24),
  party_code       text references public.parties(code) on delete set null,
  level            int  not null default 1   check (level between 1 and 100000),
  levels_completed int  not null default 0   check (levels_completed >= 0),
  sides            int  not null default 6   check (sides between 3 and 8),
  charge_per_side  int  not null default 3   check (charge_per_side between 1 and 10),
  charges          int[] not null default '{}',
  streak           int  not null default 0   check (streak >= 0),
  best_streak      int  not null default 0   check (best_streak >= 0),
  last_active      date,
  rank             int  not null default 1,
  rank_title       text not null default 'Initiate',
  xp               int  not null default 0,
  updated_at       timestamptz not null default now()
);

alter table public.parties  enable row level security;
alter table public.profiles enable row level security;

-- The caller's party code (security definer avoids recursive RLS on profiles).
create or replace function public.my_party() returns text
language sql stable security definer set search_path = public as $$
  select party_code from public.profiles where id = auth.uid()
$$;

drop policy if exists "read self and party" on public.profiles;
drop policy if exists "insert own profile"  on public.profiles;
drop policy if exists "update own profile"  on public.profiles;
drop policy if exists "delete own profile"  on public.profiles;
drop policy if exists "create party"        on public.parties;
drop policy if exists "read own party"      on public.parties;

-- You can read your own row and rows of people in the same party. Nobody else.
create policy "read self and party" on public.profiles for select to authenticated
  using (id = auth.uid() or (party_code is not null and party_code = public.my_party()));
-- You can only ever write your own row.
create policy "insert own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "delete own profile" on public.profiles for delete to authenticated using (id = auth.uid());

create policy "create party"   on public.parties for insert to authenticated with check (created_by = auth.uid());
create policy "read own party" on public.parties for select to authenticated
  using (code = public.my_party() or created_by = auth.uid());

-- Live leaderboard updates.
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;
