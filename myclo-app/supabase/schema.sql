create extension if not exists "pgcrypto";

create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null check (category in ('top', 'bottom', 'dress', 'outerwear', 'accessory')),
  season text not null check (season in ('spring', 'summer', 'autumn', 'winter', 'all')),
  color text not null,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_sessions (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  scene text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.chat_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.wardrobe_items enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

create policy "wardrobe_select_own"
  on public.wardrobe_items
  for select
  using (auth.uid() = user_id);

create policy "wardrobe_insert_own"
  on public.wardrobe_items
  for insert
  with check (auth.uid() = user_id);

create policy "wardrobe_update_own"
  on public.wardrobe_items
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "wardrobe_delete_own"
  on public.wardrobe_items
  for delete
  using (auth.uid() = user_id);

create policy "chat_sessions_select_own"
  on public.chat_sessions
  for select
  using (auth.uid() = user_id);

create policy "chat_sessions_insert_own"
  on public.chat_sessions
  for insert
  with check (auth.uid() = user_id);

create policy "chat_sessions_update_own"
  on public.chat_sessions
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "chat_messages_select_own_session"
  on public.chat_messages
  for select
  using (
    exists (
      select 1
      from public.chat_sessions s
      where s.id = chat_messages.session_id and s.user_id = auth.uid()
    )
  );

create policy "chat_messages_insert_own_session"
  on public.chat_messages
  for insert
  with check (
    exists (
      select 1
      from public.chat_sessions s
      where s.id = chat_messages.session_id and s.user_id = auth.uid()
    )
  );

insert into storage.buckets (id, name, public)
values ('wardrobe-images', 'wardrobe-images', true)
on conflict (id) do nothing;

create policy "wardrobe_storage_select"
  on storage.objects
  for select
  using (bucket_id = 'wardrobe-images');

create policy "wardrobe_storage_insert"
  on storage.objects
  for insert
  with check (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "wardrobe_storage_update"
  on storage.objects
  for update
  using (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "wardrobe_storage_delete"
  on storage.objects
  for delete
  using (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
