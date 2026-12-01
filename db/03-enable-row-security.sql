-- 03: 행 수준 보안. 모든 테이블은 자기 user_id 행만 읽고 쓴다.

do $$
declare
  t text;
begin
  foreach t in array array['items', 'habit_rules', 'checkins', 'reminders', 'devices', 'messages', 'user_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
  end loop;
end;
$$;

-- 키 id 와 planner 해시는 클라이언트가 바꾸지 못하게 한다 (save-key / planner 함수만 바꾼다).
-- 테이블 단위 권한이 있으면 열 단위 revoke 가 듣지 않으므로 트리거로 막는다.
-- security definer 가 아니어야 current_user 가 호출한 역할(authenticated)로 보인다.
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
    else
      new.anthropic_secret_id := old.anthropic_secret_id;
      new.key_last4 := old.key_last4;
      new.planner_input_hash := old.planner_input_hash;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists user_settings_protect on public.user_settings;
create trigger user_settings_protect before insert or update on public.user_settings
  for each row execute function public.protect_settings_columns();

-- 다른 사람의 항목에 습관 규칙·체크·알림을 붙이지 못하게 한다
create or replace function public.assert_item_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.item_id is not null and not exists (
    select 1 from public.items i where i.id = new.item_id and i.user_id = new.user_id
  ) then
    raise exception 'item does not belong to user';
  end if;
  return new;
end;
$$;

drop trigger if exists habit_rules_owner on public.habit_rules;
create trigger habit_rules_owner before insert or update on public.habit_rules
  for each row execute function public.assert_item_owner();
drop trigger if exists checkins_owner on public.checkins;
create trigger checkins_owner before insert or update on public.checkins
  for each row execute function public.assert_item_owner();
drop trigger if exists reminders_owner on public.reminders;
create trigger reminders_owner before insert or update on public.reminders
  for each row execute function public.assert_item_owner();

insert into public.schema_history (filename) values ('03-enable-row-security.sql')
on conflict (filename) do update set applied_at = now();
