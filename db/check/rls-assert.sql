-- RLS·권한 검사. 기대와 다르면 예외를 던져 psql 이 실패한다 (CI·scripts/db-check.sh 에서 사용).
\set ON_ERROR_STOP 1
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1') on conflict do nothing;

-- 사용자 A 로 데이터 만들기
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into public.items (id, kind, title) values ('22222222-2222-2222-2222-222222222222', 'habit', 'A 습관');
insert into public.habit_rules (item_id, rrule, times) values ('22222222-2222-2222-2222-222222222222', 'FREQ=DAILY', '{08:00}');
insert into public.user_settings (key_last4) values ('hack');

do $$
begin
  if (select key_last4 from public.user_settings) is not null then raise exception 'client set key_last4'; end if;
  begin
    insert into public.items (kind, title) values ('event', 'no start');
    raise exception 'event without start accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.get_user_anthropic_key('00000000-0000-0000-0000-0000000000a1');
    raise exception 'authenticated called key function';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- 사용자 B 는 A 의 행을 못 보고 못 건드린다
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
do $$
begin
  if (select count(*) from public.items) <> 0 then raise exception 'B sees A items'; end if;
  begin
    insert into public.checkins (item_id, date) values ('22222222-2222-2222-2222-222222222222', current_date);
    raise exception 'B attached checkin to A item';
  exception when raise_exception then
    if sqlerrm <> 'item does not belong to user' then raise; end if;
  end;
  begin
    insert into public.items (user_id, kind, title) values ('00000000-0000-0000-0000-0000000000a1', 'task', 'spoof');
    raise exception 'B inserted row as A';
  exception when insufficient_privilege then null;
  end;
  update public.items set title = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
end;
$$;
reset role;
do $$
begin
  if (select title from public.items where id = '22222222-2222-2222-2222-222222222222') <> 'A 습관' then raise exception 'B updated A item'; end if;
end;
$$;

-- service_role 은 키를 저장·조회·삭제할 수 있다
set role service_role;
select public.set_user_anthropic_key('00000000-0000-0000-0000-0000000000a1', 'sk-ant-test-0000000000000000wxyz');
do $$
begin
  if public.get_user_anthropic_key('00000000-0000-0000-0000-0000000000a1') <> 'sk-ant-test-0000000000000000wxyz' then raise exception 'key roundtrip failed'; end if;
end;
$$;
select public.delete_user_anthropic_key('00000000-0000-0000-0000-0000000000a1');
reset role;
do $$
begin
  if (select count(*) from vault.secrets) <> 0 then raise exception 'vault secret not deleted'; end if;
  if (select key_last4 from public.user_settings where user_id = '00000000-0000-0000-0000-0000000000a1') is not null then raise exception 'last4 not cleared'; end if;
end;
$$;

-- 알림 집기: 같은 행을 두 번 집지 않는다
insert into public.reminders (user_id, item_id, kind, body, fire_at)
values ('00000000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222222', 'fixed', 'due', now() - interval '1 minute');
set role service_role;
do $$
declare n int;
begin
  select count(*) into n from public.claim_due_reminders(10);
  if n <> 1 then raise exception 'claim returned %', n; end if;
end;
$$;
reset role;
\echo RLS assert OK
