-- Remove tables nothing uses (checked 2026-12-13: 0 rows each, no reference in the site, scripts or functions).
--   plugins          - early design; deals.plugin_id was never filled (0 of 279 deals)
--   users            - duplicate of profiles
--   wishlist_alerts  - wishlist lives in the browser (and profiles); this table was never written
drop table if exists public.wishlist_alerts;
alter table public.deals drop column if exists plugin_id;
drop table if exists public.plugins;
drop table if exists public.users;
