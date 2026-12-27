-- Member music genres (회원 음악 장르).
-- profiles.favorite_genres (text[], default '{}') already exists and was unused; the site now fills it from
-- the sign-up form and My Page (genre ids from genre-profile.js, several at once, changeable any time).
--   * only short slug ids, at most 60 of them, can be stored;
--   * sign-up: handle_new_user() copies the picked ids from the sign-up metadata;
--   * other people can no longer read a member's genres (they were readable with the public key, like
--     nickname); the member reads their own with get_my_favorite_genres();
--   * admins see per-genre counts with admin_genre_stats() (site Admin page, or the Supabase SQL editor).
-- No existing row changes: all 4 profiles have an empty list, which passes the check.

-- ---------------------------------------------------------------- values
alter table public.profiles drop constraint if exists profiles_favorite_genres_check;
alter table public.profiles add constraint profiles_favorite_genres_check check (
  favorite_genres is null
  or (cardinality(favorite_genres) <= 60
      and array_to_string(favorite_genres, ',') ~ '^([a-z0-9-]{1,24}(,|$))*$')
);

-- ---------------------------------------------------------------- sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
DECLARE
  raw_nick TEXT;
  genres TEXT[];
BEGIN
  raw_nick := NEW.raw_user_meta_data->>'nickname';
  IF raw_nick IS NULL OR trim(raw_nick) = '' THEN
    raw_nick := split_part(NEW.email, '@', 1);
  END IF;

  -- Picked genres: keep well-formed ids only (unknown ones are dropped by the site), first 60, no repeats.
  SELECT coalesce(array_agg(g ORDER BY first_pos), '{}')
    INTO genres
    FROM (
      SELECT g, min(pos) AS first_pos
        FROM jsonb_array_elements_text(
               CASE WHEN jsonb_typeof(NEW.raw_user_meta_data->'favorite_genres') = 'array'
                    THEN NEW.raw_user_meta_data->'favorite_genres' ELSE '[]'::jsonb END
             ) WITH ORDINALITY AS t(g, pos)
       WHERE g ~ '^[a-z0-9-]{1,24}$'
       GROUP BY g
       ORDER BY min(pos)
       LIMIT 60
    ) picked;

  INSERT INTO public.profiles (id, email, nickname, favorite_genres)
  VALUES (NEW.id, NEW.email, raw_nick, genres)
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email, updated_at = NOW();

  RETURN NEW;
END;
$function$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------- reading
revoke select on public.profiles from anon, authenticated;
grant select (id, nickname, main_daw, created_at, updated_at)
  on public.profiles to anon, authenticated;

create or replace function public.get_my_favorite_genres()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p.favorite_genres, '{}')
  from public.profiles p
  where p.id = (select auth.uid())
$$;

revoke all on function public.get_my_favorite_genres() from public, anon;
grant execute on function public.get_my_favorite_genres() to authenticated;

-- ---------------------------------------------------------------- statistics (admins)
-- One row per genre: members who picked it. The '_total' row carries all members and those with any genre.
create or replace function public.admin_genre_stats()
returns table (genre text, members bigint, with_genres bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_plugazit_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return query
    select '_total'::text,
           count(*)::bigint,
           count(*) filter (where cardinality(coalesce(p.favorite_genres, '{}')) > 0)::bigint
      from public.profiles p
    union all
    select g.genre, count(*)::bigint, null::bigint
      from public.profiles p, unnest(p.favorite_genres) as g(genre)
     group by g.genre
    order by 2 desc, 1;
end;
$$;

revoke all on function public.admin_genre_stats() from public, anon;
grant execute on function public.admin_genre_stats() to authenticated;
