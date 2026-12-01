-- 05: pg_cron 예약 작업.
-- 매 분 send-push, 30분마다 planner 를 부른다.
-- 실행 전에 Vault 에 두 값을 넣어 둔다 (db/README.md 참고):
--   project_url  = https://<ref>.supabase.co
--   cron_secret  = Edge Functions 시크릿 CRON_SECRET 과 같은 임의 문자열

select cron.unschedule(jobid) from cron.job where jobname in ('agenda-send-push', 'agenda-planner');

select cron.schedule(
  'agenda-send-push',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  ) where exists (select 1 from public.reminders where status = 'pending' and fire_at <= now());
  $$
);

select cron.schedule(
  'agenda-planner',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/planner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- 오래된 알림 정리 (매일 04:00 KST = 19:00 UTC)
select cron.unschedule(jobid) from cron.job where jobname = 'agenda-cleanup';
select cron.schedule(
  'agenda-cleanup',
  '0 19 * * *',
  $$ delete from public.reminders where status <> 'pending' and fire_at < now() - interval '30 days'; $$
);

insert into public.schema_history (filename) values ('05-schedule-cron-jobs.sql')
on conflict (filename) do update set applied_at = now();
