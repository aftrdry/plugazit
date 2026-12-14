-- Keep a post's plugin tag and its author's DAW badge after reload.
-- Until now both lived only in the writer's browser session and vanished on refresh.
-- Adds two nullable columns; existing rows are unchanged (both stay null).
alter table public.posts add column if not exists plugin_tag text;
alter table public.posts add column if not exists author_daw text;

alter table public.posts drop constraint if exists posts_plugin_tag_length;
alter table public.posts add constraint posts_plugin_tag_length check (plugin_tag is null or char_length(plugin_tag) <= 50);
alter table public.posts drop constraint if exists posts_author_daw_length;
alter table public.posts add constraint posts_author_daw_length check (author_daw is null or char_length(author_daw) <= 40);

-- Deal popup looks up posts by exact plugin tag.
create index if not exists posts_plugin_tag_idx on public.posts (plugin_tag) where plugin_tag is not null;
