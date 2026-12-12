-- Anonymous usage events from the site, and daily Instagram insights, so traffic can be analysed
-- from the database (Vercel Web Analytics has no API to read from).
--
-- site_events: no cookies, no IP address, no account id. "session" is a random id kept in the tab's
-- sessionStorage only (gone when the tab closes), so one visit's events can be grouped. Anyone may
-- insert (the site uses the public key); nobody but the service role / admins may read.

create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in ('page_view', 'deal_open', 'store_click', 'category_view')),
  deal_id bigint,
  category text check (char_length(category) <= 40),
  store text check (char_length(store) <= 80),
  source text check (char_length(source) <= 80),
  device text check (device in ('mobile', 'desktop')),
  locale text check (char_length(locale) <= 8),
  session text check (char_length(session) <= 16)
);

create index if not exists site_events_created_at_idx on public.site_events (created_at desc);
create index if not exists site_events_event_idx on public.site_events (event, created_at desc);

alter table public.site_events enable row level security;

drop policy if exists "Anyone can log a site event" on public.site_events;
create policy "Anyone can log a site event" on public.site_events
  for insert to anon, authenticated
  with check (true);

drop policy if exists "Admins can read site events" on public.site_events;
create policy "Admins can read site events" on public.site_events
  for select to authenticated
  using (public.is_plugazit_admin());

-- instagram_insights: written once a day by the "Instagram Insights" workflow (service role).
-- scope 'account' = the account's numbers that day (media_id ''), 'media' = one post's numbers.
create table if not exists public.instagram_insights (
  id bigint generated always as identity primary key,
  captured_on date not null,
  scope text not null check (scope in ('account', 'media')),
  media_id text not null default '',
  permalink text,
  media_type text,
  posted_at timestamptz,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (captured_on, scope, media_id)
);

alter table public.instagram_insights enable row level security;

drop policy if exists "Admins can read instagram insights" on public.instagram_insights;
create policy "Admins can read instagram insights" on public.instagram_insights
  for select to authenticated
  using (public.is_plugazit_admin());
