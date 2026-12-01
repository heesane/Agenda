-- 04: 사용자 Claude 키를 Vault 에 넣고 꺼내는 함수.
-- 세 함수 모두 service_role(Edge Functions)만 부를 수 있다. 키는 클라이언트로 내려가지 않는다.

create or replace function public.set_user_anthropic_key(p_user_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select anthropic_secret_id into v_secret_id from public.user_settings where user_id = p_user_id;
  if v_secret_id is null then
    v_secret_id := vault.create_secret(p_key, 'anthropic_key_' || p_user_id::text, 'Agenda user Claude key');
  else
    perform vault.update_secret(v_secret_id, p_key);
  end if;
  insert into public.user_settings (user_id, anthropic_secret_id, key_last4)
  values (p_user_id, v_secret_id, right(p_key, 4))
  on conflict (user_id) do update set anthropic_secret_id = excluded.anthropic_secret_id, key_last4 = excluded.key_last4;
end;
$$;

create or replace function public.get_user_anthropic_key(p_user_id uuid)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select ds.decrypted_secret
  from public.user_settings us
  join vault.decrypted_secrets ds on ds.id = us.anthropic_secret_id
  where us.user_id = p_user_id;
$$;

create or replace function public.delete_user_anthropic_key(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select anthropic_secret_id into v_secret_id from public.user_settings where user_id = p_user_id;
  if v_secret_id is not null then
    delete from vault.secrets where id = v_secret_id;
  end if;
  update public.user_settings set anthropic_secret_id = null, key_last4 = null where user_id = p_user_id;
end;
$$;

revoke all on function public.set_user_anthropic_key(uuid, text) from public, anon, authenticated;
revoke all on function public.get_user_anthropic_key(uuid) from public, anon, authenticated;
revoke all on function public.delete_user_anthropic_key(uuid) from public, anon, authenticated;
grant execute on function public.set_user_anthropic_key(uuid, text) to service_role;
grant execute on function public.get_user_anthropic_key(uuid) to service_role;
grant execute on function public.delete_user_anthropic_key(uuid) to service_role;

-- 보낼 알림을 집어 가는 함수. 동시에 두 번 돌아도 같은 행을 두 번 보내지 않는다.
create or replace function public.claim_due_reminders(p_limit int default 100)
returns setof public.reminders
language sql
security definer
set search_path = ''
as $$
  update public.reminders r
  set attempts = r.attempts + 1
  where r.id in (
    select id from public.reminders
    where status = 'pending' and fire_at <= now() and attempts < 3
    order by fire_at
    limit p_limit
    for update skip locked
  )
  returning r.*;
$$;
revoke all on function public.claim_due_reminders(int) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(int) to service_role;

insert into public.schema_history (filename) values ('04-create-vault-functions.sql')
on conflict (filename) do update set applied_at = now();
