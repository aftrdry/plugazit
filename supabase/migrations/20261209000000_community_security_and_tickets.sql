-- Community security fixes, report/inquiry tables, persistent post views and upvotes.
-- Admin list: keep in sync with ADMIN_EMAILS in app.js.

create or replace function public.is_plugazit_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(lower(auth.jwt() ->> 'email') = any (array['sharpmson774@gmail.com']), false)
$$;

-- ---------------------------------------------------------------- deals
drop policy if exists "Admins can delete deals" on public.deals;
drop policy if exists "Admins can insert deals" on public.deals;
drop policy if exists "Admins can manage deals" on public.deals;
create policy "Admins can manage deals" on public.deals
  for all to authenticated
  using (public.is_plugazit_admin())
  with check (public.is_plugazit_admin());

-- ---------------------------------------------------------------- posts
-- A post can only be written, or moved, under the author's own user id.
drop policy if exists "Authenticated users can insert posts." on public.posts;
create policy "Authenticated users can insert posts." on public.posts
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users and admins can update posts" on public.posts;
create policy "Users and admins can update posts" on public.posts
  for update to authenticated
  using (auth.uid() = user_id or public.is_plugazit_admin())
  with check (auth.uid() = user_id or public.is_plugazit_admin());

drop policy if exists "Users and admins can delete posts" on public.posts;
create policy "Users and admins can delete posts" on public.posts
  for delete to authenticated
  using (auth.uid() = user_id or public.is_plugazit_admin());

-- ---------------------------------------------------------------- comments
drop policy if exists "Users and admins can delete comments" on public.comments;
create policy "Users and admins can delete comments" on public.comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_plugazit_admin());

-- ---------------------------------------------------------------- views and upvotes
alter table public.posts add column if not exists views bigint not null default 0;
alter table public.posts add column if not exists likes_count bigint not null default 0;

-- Clients may not set the counters themselves; only the functions below change them.
create or replace function public.posts_protect_counters()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('plugazit.counter_update', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.views := 0;
    new.likes_count := 0;
  else
    new.views := old.views;
    new.likes_count := old.likes_count;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_protect_counters on public.posts;
create trigger posts_protect_counters
  before insert or update on public.posts
  for each row execute function public.posts_protect_counters();

create or replace function public.increment_post_view(p_post_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('plugazit.counter_update', 'on', true);
  update public.posts set views = views + 1 where id = p_post_id;
  perform set_config('plugazit.counter_update', 'off', true);
end;
$$;
revoke all on function public.increment_post_view(bigint) from public;
grant execute on function public.increment_post_view(bigint) to anon, authenticated;

create table if not exists public.post_likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_likes enable row level security;

drop policy if exists "Anyone can read post likes" on public.post_likes;
create policy "Anyone can read post likes" on public.post_likes
  for select using (true);
drop policy if exists "Users can like as themselves" on public.post_likes;
create policy "Users can like as themselves" on public.post_likes
  for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can remove their own likes" on public.post_likes;
create policy "Users can remove their own likes" on public.post_likes
  for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.post_likes_sync_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('plugazit.counter_update', 'on', true);
  if tg_op = 'INSERT' then
    update public.posts set likes_count = likes_count + 1 where id = new.post_id;
  else
    update public.posts set likes_count = greatest(likes_count - 1, 0) where id = old.post_id;
  end if;
  perform set_config('plugazit.counter_update', 'off', true);
  return null;
end;
$$;
revoke all on function public.post_likes_sync_count() from public, anon, authenticated;

drop trigger if exists post_likes_sync_count on public.post_likes;
create trigger post_likes_sync_count
  after insert or delete on public.post_likes
  for each row execute function public.post_likes_sync_count();

-- ---------------------------------------------------------------- reports
create table if not exists public.reports (
  id bigint generated by default as identity primary key,
  target_type text not null check (target_type in ('post', 'comment')),
  target_id text not null check (char_length(target_id) <= 64),
  post_id text check (char_length(post_id) <= 64),
  target_title text check (char_length(target_title) <= 300),
  reason text not null check (char_length(reason) <= 100),
  detail text check (char_length(detail) <= 2000),
  reporter_email text check (char_length(reporter_email) <= 320),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;

drop policy if exists "Signed-in users can report as themselves" on public.reports;
create policy "Signed-in users can report as themselves" on public.reports
  for insert to authenticated
  with check (auth.uid() = reporter_id);
drop policy if exists "Admins can read reports" on public.reports;
create policy "Admins can read reports" on public.reports
  for select to authenticated
  using (public.is_plugazit_admin());
drop policy if exists "Admins can delete reports" on public.reports;
create policy "Admins can delete reports" on public.reports
  for delete to authenticated
  using (public.is_plugazit_admin());

-- ---------------------------------------------------------------- inquiries
create table if not exists public.inquiries (
  id bigint generated by default as identity primary key,
  category text check (char_length(category) <= 100),
  reply_email text not null check (char_length(reply_email) between 3 and 320),
  title text not null check (char_length(title) between 1 and 300),
  content text not null check (char_length(content) between 1 and 5000),
  user_nickname text check (char_length(user_nickname) <= 100),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.inquiries enable row level security;

-- Guests may send an inquiry too; a signed-in sender can only attach their own user id.
drop policy if exists "Anyone can send an inquiry" on public.inquiries;
create policy "Anyone can send an inquiry" on public.inquiries
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
drop policy if exists "Admins can read inquiries" on public.inquiries;
create policy "Admins can read inquiries" on public.inquiries
  for select to authenticated
  using (public.is_plugazit_admin());
drop policy if exists "Admins can delete inquiries" on public.inquiries;
create policy "Admins can delete inquiries" on public.inquiries
  for delete to authenticated
  using (public.is_plugazit_admin());

-- ---------------------------------------------------------------- handle_new_user
-- Trigger-only function: pin its search_path and keep it off the public RPC API.
alter function public.handle_new_user() set search_path = '';
revoke execute on function public.handle_new_user() from public, anon, authenticated;
