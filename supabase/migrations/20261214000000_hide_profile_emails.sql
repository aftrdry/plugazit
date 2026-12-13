-- Hide members' email addresses.
-- profiles was readable by anyone (anon key), email column included, because "find my email" and the
-- sign-up duplicate check read it from the browser. Now:
--   * anon / authenticated can read every profiles column except email;
--   * "find my email" calls find_email_hint(), which returns only the masked address (ab****@gmail.com);
--   * the sign-up duplicate check relies on Supabase Auth itself (signUp returns no identities for a
--     taken address), so the browser never needs to read emails.
-- handle_new_user() (security definer) still writes email; service_role is unaffected.

revoke select on public.profiles from anon, authenticated;
grant select (id, nickname, main_daw, favorite_genres, created_at, updated_at)
  on public.profiles to anon, authenticated;

create or replace function public.find_email_hint(p_nickname text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(split_part(p.email, '@', 1), 2)
         || repeat('*', greatest(2, length(split_part(p.email, '@', 1)) - 2))
         || '@' || split_part(p.email, '@', 2)
  from public.profiles p
  where p.nickname = trim(p_nickname)
    and p.email is not null
  limit 1
$$;

revoke all on function public.find_email_hint(text) from public;
grant execute on function public.find_email_hint(text) to anon, authenticated;
