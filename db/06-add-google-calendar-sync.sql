-- 06: Google Calendar 자동 읽기 (5분마다).
-- Google refresh token 은 Vault 에만 둔다. user_settings 에는 Vault 행 id 와 상태만 남긴다.
-- 실행 전에 Edge Functions 시크릿 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 을 넣고 gcal-sync 함수를 올린다.

alter table public.user_settings add column if not exists google_secret_id uuid;
alter table public.user_settings add column if not exists google_synced_at timestamptz;
alter table public.user_settings add column if not exists google_error text;

-- 클라이언트(authenticated)는 키·토큰·상태 열을 못 바꾼다. 03 의 함수를 Google 열까지 넓힌다.
create or replace function public.protect_settings_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.anthropic_secret_id := null;
      new.key_last4 := null;
      new.planner_input_hash := null;
      new.google_secret_id := null;
      new.google_synced_at := null;
      new.google_error := null;
    else
      new.anthropic_secret_id := old.anthropic_secret_id;
      new.key_last4 := old.key_last4;
      new.planner_input_hash := old.planner_input_hash;
      new.google_secret_id := old.google_secret_id;
      new.google_synced_at := old.google_synced_at;
      new.google_error := old.google_error;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.set_user_google_token(p_user_id uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select google_secret_id into v_secret_id from public.user_settings where user_id = p_user_id;
  if v_secret_id is null then
    v_secret_id := vault.create_secret(p_token, 'google_refresh_' || p_user_id::text, 'Agenda user Google refresh token');
  else
    perform vault.update_secret(v_secret_id, p_token);
  end if;
  insert into public.user_settings (user_id, google_secret_id, google_error)
  values (p_user_id, v_secret_id, null)
  on conflict (user_id) do update set google_secret_id = excluded.google_secret_id, google_error = null;
end;
$$;

create or replace function public.get_user_google_token(p_user_id uuid)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select ds.decrypted_secret
  from public.user_settings us
  join vault.decrypted_secrets ds on ds.id = us.google_secret_id
  where us.user_id = p_user_id;
$$;

-- p_error 가 있으면 왜 끊겼는지 남긴다 (권한 취소 등). 가져온 일정은 지우지 않는다.
create or replace function public.delete_user_google_token(p_user_id uuid, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select google_secret_id into v_secret_id from public.user_settings where user_id = p_user_id;
  if v_secret_id is not null then
    delete from vault.secrets where id = v_secret_id;
  end if;
  update public.user_settings set google_secret_id = null, google_error = p_error where user_id = p_user_id;
end;
$$;

revoke all on function public.set_user_google_token(uuid, text) from public, anon, authenticated;
revoke all on function public.get_user_google_token(uuid) from public, anon, authenticated;
revoke all on function public.delete_user_google_token(uuid, text) from public, anon, authenticated;
grant execute on function public.set_user_google_token(uuid, text) to service_role;
grant execute on function public.get_user_google_token(uuid) to service_role;
grant execute on function public.delete_user_google_token(uuid, text) to service_role;

-- 5분마다 gcal-sync. 연결한 사용자가 없으면 부르지 않는다.
select cron.unschedule(jobid) from cron.job where jobname = 'agenda-gcal-sync';
select cron.schedule(
  'agenda-gcal-sync',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/gcal-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) where exists (select 1 from public.user_settings where google_secret_id is not null);
  $$
);

insert into public.schema_history (filename) values ('06-add-google-calendar-sync.sql')
on conflict (filename) do update set applied_at = now();
