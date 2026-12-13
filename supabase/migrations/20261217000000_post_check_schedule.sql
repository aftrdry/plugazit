-- More pg_cron starts for GitHub workflows whose own cron GitHub dropped or delayed
-- (uses private.dispatch_github_workflow from 20261213000000_github_dispatch_schedule.sql).
--  * 23:37 KST: Instagram Post Check, which fails (and GitHub e-mails the owner) when no post went out tonight.
--  * 10:21 KST: Instagram Insights (GitHub's 10:17 KST schedule did not fire on 12/13).
do $$
begin
  perform cron.unschedule(jobname) from cron.job
  where jobname in ('plugazit-social-post-check', 'plugazit-instagram-insights');
end;
$$;

select cron.schedule('plugazit-social-post-check', '37 14 * * *',
  $$select private.dispatch_github_workflow('social-post-check.yml')$$);
select cron.schedule('plugazit-instagram-insights', '21 1 * * *',
  $$select private.dispatch_github_workflow('instagram-insights.yml')$$);
