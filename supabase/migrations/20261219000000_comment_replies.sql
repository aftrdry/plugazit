-- One level of comment replies.
-- Adds a nullable parent_id to comments; existing comments are unchanged (parent_id stays null).
-- Deleting a comment deletes its replies.
alter table public.comments
  add column if not exists parent_id bigint references public.comments (id) on delete cascade;

create index if not exists comments_parent_id_idx on public.comments (parent_id) where parent_id is not null;
create index if not exists comments_post_id_idx on public.comments (post_id);

-- A reply must point at a top-level comment on the same post.
create or replace function public.comments_check_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_post bigint;
  parent_parent bigint;
begin
  if new.parent_id is null then
    return new;
  end if;
  select c.post_id, c.parent_id into parent_post, parent_parent
    from public.comments c where c.id = new.parent_id;
  if not found or parent_post is distinct from new.post_id or parent_parent is not null then
    raise exception 'invalid parent comment';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_check_parent on public.comments;
create trigger comments_check_parent
  before insert or update of parent_id on public.comments
  for each row execute function public.comments_check_parent();
