-- 회원 탈퇴: 커뮤니티 글과 댓글은 남기고 작성자 정보만 지운다.
-- Before: deleting auth.users cascaded into posts and comments, so a member's posts vanished with them.
-- After: posts.user_id and comments.user_id are set to null, and delete_my_account() first replaces the
-- author nickname with the fixed marker '탈퇴한 회원' and clears the DAW badge. The browser shows that
-- marker (translated) for rows with no user_id. Nobody but an admin can edit or delete those rows any more,
-- because the RLS policies require auth.uid() = user_id.
--
-- Still deleted with the account (cascade): profiles (email, nickname, DAW, genres), post_likes (the likes
-- they gave; likes_count on posts is lowered by post_likes_sync_count), reports they filed.
-- Deleted by the function: inquiries they sent while signed in (reply email included).
-- Kept: their posts and comments (anonymized), the files those posts embed in community-media.

alter table public.posts drop constraint if exists posts_user_id_fkey;
alter table public.posts
  add constraint posts_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

alter table public.comments drop constraint if exists comments_user_id_fkey;
alter table public.comments
  add constraint comments_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

-- Nobody may take the marker as their own nickname.
alter table public.profiles drop constraint if exists profiles_nickname_not_withdrawn;
alter table public.profiles
  add constraint profiles_nickname_not_withdrawn check (btrim(nickname) <> '탈퇴한 회원');

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  update public.posts set author_nickname = '탈퇴한 회원', author_daw = null where user_id = uid;
  update public.comments set author_nickname = '탈퇴한 회원', author_daw = null where user_id = uid;
  delete from public.inquiries where user_id = uid;

  -- profiles, post_likes and reports cascade; posts.user_id and comments.user_id become null.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
