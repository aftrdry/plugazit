-- Real account deletion.
-- "회원 탈퇴" used to delete posts and the profile from the browser, but profiles has no DELETE policy, so
-- the profile and the login account stayed. delete_my_account() deletes the signed-in user's auth.users row;
-- every table that points at it cascades (profiles, posts, comments, post_likes, reports) or is set to null
-- (inquiries.user_id).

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
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
