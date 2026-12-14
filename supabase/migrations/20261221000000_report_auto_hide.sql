-- Auto-hide a post or comment once 3 different signed-in users have reported it.
-- Hidden rows stay readable by their author and admins only; an admin can restore them,
-- which also clears that target's reports. Existing rows are unchanged (hidden_at stays null).

alter table public.posts add column if not exists hidden_at timestamptz;
alter table public.comments add column if not exists hidden_at timestamptz;

create index if not exists reports_target_idx on public.reports (target_type, target_id);

-- Only the moderation functions below may set or clear hidden_at.
create or replace function public.protect_hidden_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('plugazit.moderation', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.hidden_at := null;
  else
    new.hidden_at := old.hidden_at;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_protect_hidden_at on public.posts;
create trigger posts_protect_hidden_at
  before insert or update on public.posts
  for each row execute function public.protect_hidden_at();

drop trigger if exists comments_protect_hidden_at on public.comments;
create trigger comments_protect_hidden_at
  before insert or update on public.comments
  for each row execute function public.protect_hidden_at();

-- After each report: hide the target when 3 or more different users have reported it.
create or replace function public.reports_auto_hide()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reporters int;
begin
  if new.target_id !~ '^[0-9]+$' then
    return new;
  end if;
  select count(distinct r.reporter_id) into reporters
    from public.reports r
   where r.target_type = new.target_type and r.target_id = new.target_id;
  if reporters >= 3 then
    perform set_config('plugazit.moderation', 'on', true);
    if new.target_type = 'post' then
      update public.posts set hidden_at = now() where id = new.target_id::bigint and hidden_at is null;
    elsif new.target_type = 'comment' then
      update public.comments set hidden_at = now() where id = new.target_id::bigint and hidden_at is null;
    end if;
    perform set_config('plugazit.moderation', 'off', true);
  end if;
  return new;
end;
$$;
revoke all on function public.reports_auto_hide() from public, anon, authenticated;

drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide
  after insert on public.reports
  for each row execute function public.reports_auto_hide();

-- Admin: show a hidden post or comment again and clear its reports.
create or replace function public.restore_reported_target(p_type text, p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_plugazit_admin() then
    raise exception 'admins only';
  end if;
  perform set_config('plugazit.moderation', 'on', true);
  if p_type = 'post' then
    update public.posts set hidden_at = null where id = p_id;
  elsif p_type = 'comment' then
    update public.comments set hidden_at = null where id = p_id;
  else
    raise exception 'unknown target type';
  end if;
  perform set_config('plugazit.moderation', 'off', true);
  delete from public.reports where target_type = p_type and target_id = p_id::text;
end;
$$;
revoke all on function public.restore_reported_target(text, bigint) from public, anon;
grant execute on function public.restore_reported_target(text, bigint) to authenticated;

-- Hidden rows: only their author and admins can read them.
drop policy if exists "Anyone can read posts." on public.posts;
create policy "Anyone can read posts." on public.posts
  for select using (
    hidden_at is null
    or (select auth.uid()) = user_id
    or (select public.is_plugazit_admin())
  );

drop policy if exists "Anyone can read comments" on public.comments;
create policy "Anyone can read comments" on public.comments
  for select using (
    hidden_at is null
    or (select auth.uid()) = user_id
    or (select public.is_plugazit_admin())
  );
