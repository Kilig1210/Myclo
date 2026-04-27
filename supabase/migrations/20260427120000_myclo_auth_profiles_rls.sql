-- MyClo: profiles, wardrobe, chat tables, RLS, storage policies
-- Run via Supabase CLI or paste into SQL Editor (Dashboard).

-- Extensions
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  bio text,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- wardrobe_items
-- ---------------------------------------------------------------------------
create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null,
  season text not null,
  color text not null,
  image_url text,
  created_at timestamptz not null default now()
);

alter table public.wardrobe_items enable row level security;

drop policy if exists "wardrobe_select_own" on public.wardrobe_items;
create policy "wardrobe_select_own"
  on public.wardrobe_items for select
  using (auth.uid() = user_id);

drop policy if exists "wardrobe_insert_own" on public.wardrobe_items;
create policy "wardrobe_insert_own"
  on public.wardrobe_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "wardrobe_update_own" on public.wardrobe_items;
create policy "wardrobe_update_own"
  on public.wardrobe_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "wardrobe_delete_own" on public.wardrobe_items;
create policy "wardrobe_delete_own"
  on public.wardrobe_items for delete
  using (auth.uid() = user_id);

create index if not exists wardrobe_items_user_id_idx on public.wardrobe_items (user_id);

-- ---------------------------------------------------------------------------
-- chat_sessions / chat_messages (BFF uses text session ids like session_*)
-- ---------------------------------------------------------------------------
create table if not exists public.chat_sessions (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  scene text,
  updated_at timestamptz not null default now()
);

alter table public.chat_sessions enable row level security;

drop policy if exists "chat_sessions_select_own" on public.chat_sessions;
create policy "chat_sessions_select_own"
  on public.chat_sessions for select
  using (auth.uid() = user_id);

-- Inserts/updates from PostgREST clients (optional); BFF uses service role and bypasses RLS.
drop policy if exists "chat_sessions_insert_own" on public.chat_sessions;
create policy "chat_sessions_insert_own"
  on public.chat_sessions for insert
  with check (auth.uid() = user_id);

drop policy if exists "chat_sessions_update_own" on public.chat_sessions;
create policy "chat_sessions_update_own"
  on public.chat_sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists chat_sessions_user_id_idx on public.chat_sessions (user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.chat_sessions (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.chat_messages enable row level security;

-- Users can read messages only for their sessions
drop policy if exists "chat_messages_select_own" on public.chat_messages;
create policy "chat_messages_select_own"
  on public.chat_messages for select
  using (
    exists (
      select 1 from public.chat_sessions s
      where s.id = session_id and s.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Storage: bucket wardrobe-images (create bucket in Dashboard if missing)
-- Policies assume objects stored as: {auth.uid()}/...
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('wardrobe-images', 'wardrobe-images', true)
on conflict (id) do nothing;

drop policy if exists "wardrobe_images_select_public" on storage.objects;
create policy "wardrobe_images_select_public"
  on storage.objects for select
  using (bucket_id = 'wardrobe-images');

drop policy if exists "wardrobe_images_insert_own_prefix" on storage.objects;
create policy "wardrobe_images_insert_own_prefix"
  on storage.objects for insert
  with check (
    bucket_id = 'wardrobe-images'
    and auth.role() = 'authenticated'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "wardrobe_images_update_own_prefix" on storage.objects;
create policy "wardrobe_images_update_own_prefix"
  on storage.objects for update
  using (
    bucket_id = 'wardrobe-images'
    and auth.role() = 'authenticated'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "wardrobe_images_delete_own_prefix" on storage.objects;
create policy "wardrobe_images_delete_own_prefix"
  on storage.objects for delete
  using (
    bucket_id = 'wardrobe-images'
    and auth.role() = 'authenticated'
    and split_part(name, '/', 1) = auth.uid()::text
  );
