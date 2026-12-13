-- Supabase performance advisor fixes. Same rules as before, only faster:
--   * auth.uid() / is_plugazit_admin() wrapped in (select ...) so Postgres evaluates them once per query,
--     not once per row (lint 0003 auth_rls_initplan);
--   * deals: the admin ALL policy is split into insert/update/delete, so reading deals checks one policy
--     instead of two (lint 0006 multiple_permissive_policies);
--   * indexes on the foreign keys used by community tables (lint 0001 unindexed_foreign_keys).

-- ---------------------------------------------------------------- profiles
drop policy if exists "Users can insert own profile." on public.profiles;
create policy "Users can insert own profile." on public.profiles
  for insert with check ((select auth.uid()) = id);

drop policy if exists "Users can update own profile." on public.profiles;
create policy "Users can update own profile." on public.profiles
  for update using ((select auth.uid()) = id);

-- ---------------------------------------------------------------- posts
drop policy if exists "Authenticated users can insert posts." on public.posts;
create policy "Authenticated users can insert posts." on public.posts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users and admins can update posts" on public.posts;
create policy "Users and admins can update posts" on public.posts
  for update to authenticated
  using ((select auth.uid()) = user_id or (select public.is_plugazit_admin()))
  with check ((select auth.uid()) = user_id or (select public.is_plugazit_admin()));

drop policy if exists "Users and admins can delete posts" on public.posts;
create policy "Users and admins can delete posts" on public.posts
  for delete to authenticated
  using ((select auth.uid()) = user_id or (select public.is_plugazit_admin()));

-- ---------------------------------------------------------------- comments
drop policy if exists "Authenticated users can insert comments" on public.comments;
create policy "Authenticated users can insert comments" on public.comments
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users and admins can delete comments" on public.comments;
create policy "Users and admins can delete comments" on public.comments
  for delete to authenticated
  using ((select auth.uid()) = user_id or (select public.is_plugazit_admin()));

-- ---------------------------------------------------------------- post_likes
drop policy if exists "Users can like as themselves" on public.post_likes;
create policy "Users can like as themselves" on public.post_likes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own likes" on public.post_likes;
create policy "Users can remove their own likes" on public.post_likes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- reports / inquiries
drop policy if exists "Signed-in users can report as themselves" on public.reports;
create policy "Signed-in users can report as themselves" on public.reports
  for insert to authenticated
  with check ((select auth.uid()) = reporter_id);

drop policy if exists "Anyone can send an inquiry" on public.inquiries;
create policy "Anyone can send an inquiry" on public.inquiries
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- ---------------------------------------------------------------- deals
drop policy if exists "Admins can manage deals" on public.deals;
drop policy if exists "Admins can insert deals" on public.deals;
drop policy if exists "Admins can update deals" on public.deals;
drop policy if exists "Admins can delete deals" on public.deals;
create policy "Admins can insert deals" on public.deals
  for insert to authenticated
  with check ((select public.is_plugazit_admin()));
create policy "Admins can update deals" on public.deals
  for update to authenticated
  using ((select public.is_plugazit_admin()))
  with check ((select public.is_plugazit_admin()));
create policy "Admins can delete deals" on public.deals
  for delete to authenticated
  using ((select public.is_plugazit_admin()));

-- ---------------------------------------------------------------- foreign key indexes
create index if not exists comments_user_id_idx on public.comments (user_id);
create index if not exists posts_user_id_idx on public.posts (user_id);
create index if not exists post_likes_user_id_idx on public.post_likes (user_id);
create index if not exists reports_reporter_id_idx on public.reports (reporter_id);
create index if not exists inquiries_user_id_idx on public.inquiries (user_id);
