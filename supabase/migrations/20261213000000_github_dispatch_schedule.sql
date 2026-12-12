-- Reliable schedule for the GitHub Actions workflows.
-- GitHub's own cron dropped or delayed the Instagram post and the deal sync (by up to 17 hours, 12/10-12/12).
-- pg_cron here starts them through GitHub's workflow_dispatch API instead; the GitHub schedules stay as a
-- backup. Duplicates are harmless: the post workflow posts once per KST day (once_per_day=true) and the
-- sync workflow never runs twice at once (concurrency group).
--
-- Needs one Vault secret named github_dispatch_token: a fine-grained GitHub token for aftrdry/plugazit only,
-- permission "Actions: Read and write". Without it the jobs log a notice and do nothing.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions; -- its functions live in schema net

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.dispatch_github_workflow(workflow_file text, workflow_inputs jsonb default '{}'::jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  request_id bigint;
begin
  select decrypted_secret into token
  from vault.decrypted_secrets
  where name = 'github_dispatch_token'
  limit 1;

  if token is null or token = '' then
    raise notice 'github_dispatch_token is not in Vault; % not started', workflow_file;
    return null;
  end if;

  select net.http_post(
    url := 'https://api.github.com/repos/aftrdry/plugazit/actions/workflows/' || workflow_file || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', workflow_inputs),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'plugazit-scheduler',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 10000
  ) into request_id;

  return request_id;
end;
$$;

revoke all on function private.dispatch_github_workflow(text, jsonb) from public, anon, authenticated;

-- Replace earlier versions of these jobs if the migration runs again.
do $$
begin
  perform cron.unschedule(jobname) from cron.job
  where jobname in ('plugazit-social-post-2107', 'plugazit-social-post-2207', 'plugazit-sync-deals');
end;
$$;

-- pg_cron uses UTC. 12:07 UTC = 21:07 KST; 13:07 UTC = 22:07 KST (second try if the first did not post).
select cron.schedule('plugazit-social-post-2107', '7 12 * * *',
  $$select private.dispatch_github_workflow('social-post.yml', '{"once_per_day":"true"}'::jsonb)$$);
select cron.schedule('plugazit-social-post-2207', '7 13 * * *',
  $$select private.dispatch_github_workflow('social-post.yml', '{"once_per_day":"true"}'::jsonb)$$);

-- Every 6 hours, 17 minutes past (GitHub's own cron is on the hour).
select cron.schedule('plugazit-sync-deals', '17 */6 * * *',
  $$select private.dispatch_github_workflow('sync-deals.yml')$$);
