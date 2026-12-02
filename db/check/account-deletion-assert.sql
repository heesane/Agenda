-- 09 회원 탈퇴 검사. 기대와 다르면 예외로 실패한다. 한 트랜잭션 안에서 돌고 끝에 되돌린다.
-- 로컬 Supabase: docker exec -i supabase_db_agenda psql -U postgres < db/check/account-deletion-assert.sql
-- 사람: A 탈퇴하는 사람(제주 여행 주인, B 의 부산 여행 멤버), B 친구(제주 여행 editor, 부산 여행 주인)
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000de1a1', 'a@delete.test'),
  ('00000000-0000-0000-0000-0000000de1b1', 'b@delete.test')
on conflict do nothing;

create temporary table t (k text primary key, v text);
grant all on t to authenticated;

-- A: 제주 여행과 세부 일정, 개인 할 일. 공유한다
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000de1a1', true);
insert into public.items (id, kind, title, starts_at, ends_at, all_day) values
  ('de000000-0000-0000-0000-0000000000a1', 'event', '제주 여행', '2027-01-05 00:00+09', '2027-01-07 23:59+09', true);
insert into public.items (id, kind, title) values ('de000000-0000-0000-0000-0000000000a2', 'task', 'A 할 일');
insert into public.items (id, parent_id, kind, title, starts_at, ends_at) values
  ('de000000-0000-0000-0000-0000000000a3', 'de000000-0000-0000-0000-0000000000a1', 'event', '렌터카', '2027-01-05 11:00+09', '2027-01-05 12:00+09');
insert into t values ('jeju', public.share_trip('de000000-0000-0000-0000-0000000000a1'));

-- 공유했지만 아직 아무도 안 들어왔으면 경고 대상이 아니다
do $$ begin
  if (select count(*) from public.owned_shared_trips()) <> 0 then raise exception 'trip without members listed'; end if;
end $$;

-- B: 제주 여행에 들어와 세부 일정 추가, 자기 부산 여행을 공유
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000de1b1', true);
select public.join_trip((select v from t where k = 'jeju'));
insert into public.items (id, parent_id, kind, title, starts_at, ends_at) values
  ('de000000-0000-0000-0000-0000000000b3', 'de000000-0000-0000-0000-0000000000a1', 'event', 'B 가 넣은 맛집', '2027-01-06 12:00+09', '2027-01-06 13:00+09');
insert into public.items (id, kind, title, starts_at, ends_at, all_day) values
  ('de000000-0000-0000-0000-0000000000b1', 'event', '부산 여행', '2027-02-01 00:00+09', '2027-02-03 23:59+09', true);
insert into t values ('busan', public.share_trip('de000000-0000-0000-0000-0000000000b1'));

-- A: 부산 여행에 들어와 세부 일정 추가
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000de1a1', true);
select public.join_trip((select v from t where k = 'busan'));
insert into public.items (id, parent_id, kind, title, starts_at, ends_at) values
  ('de000000-0000-0000-0000-0000000000a4', 'de000000-0000-0000-0000-0000000000b1', 'event', 'A 가 넣은 해운대', '2027-02-02 10:00+09', '2027-02-02 12:00+09');

-- 경고 목록: A 가 만든 제주 여행만, 나를 뺀 멤버 1명
do $$ begin
  if (select count(*) from public.owned_shared_trips()) <> 1 then raise exception 'owned_shared_trips count'; end if;
  if (select title from public.owned_shared_trips()) <> '제주 여행' then raise exception 'owned_shared_trips title'; end if;
  if (select member_count from public.owned_shared_trips()) <> 1 then raise exception 'owned_shared_trips member_count'; end if;
  begin
    perform public.prepare_account_deletion('00000000-0000-0000-0000-0000000de1a1');
    raise exception 'authenticated called prepare_account_deletion';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B 가 보는 경고 목록: 부산 여행
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000de1b1', true);
do $$ begin
  if (select title from public.owned_shared_trips()) <> '부산 여행' then raise exception 'B owned_shared_trips'; end if;
end $$;

-- A 의 Claude 키 (service 쪽에서)
reset role;
select public.set_user_anthropic_key('00000000-0000-0000-0000-0000000de1a1', 'sk-ant-test-delete-0000000000000000');
insert into t values ('secret', (select anthropic_secret_id::text from public.user_settings where user_id = '00000000-0000-0000-0000-0000000de1a1'));

-- 탈퇴: delete-account 함수가 하는 순서 그대로
select public.prepare_account_deletion('00000000-0000-0000-0000-0000000de1a1');
delete from auth.users where id = '00000000-0000-0000-0000-0000000de1a1';

do $$ begin
  if exists (select 1 from public.items where user_id = '00000000-0000-0000-0000-0000000de1a1') then raise exception 'A items left'; end if;
  if exists (select 1 from public.items where id in ('de000000-0000-0000-0000-0000000000a1', 'de000000-0000-0000-0000-0000000000a3', 'de000000-0000-0000-0000-0000000000b3'))
    then raise exception 'jeju trip or its children left'; end if;
  if exists (select 1 from public.event_members where event_id = 'de000000-0000-0000-0000-0000000000a1') then raise exception 'jeju members left'; end if;
  if exists (select 1 from public.event_shares where event_id = 'de000000-0000-0000-0000-0000000000a1') then raise exception 'jeju share left'; end if;
  if (select user_id from public.items where id = 'de000000-0000-0000-0000-0000000000a4') <> '00000000-0000-0000-0000-0000000de1b1'
    then raise exception 'A child in busan not handed to B'; end if;
  if not exists (select 1 from public.items where id = 'de000000-0000-0000-0000-0000000000b1') then raise exception 'busan trip gone'; end if;
  if exists (select 1 from public.event_members where user_id = '00000000-0000-0000-0000-0000000de1a1') then raise exception 'A membership left'; end if;
  if exists (select 1 from vault.secrets where id = (select v::uuid from t where k = 'secret')) then raise exception 'vault secret left'; end if;
  if exists (select 1 from public.user_settings where user_id = '00000000-0000-0000-0000-0000000de1a1') then raise exception 'settings left'; end if;
end $$;

-- B 는 넘겨받은 세부 일정을 그대로 본다
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000de1b1', true);
do $$ begin
  if (select count(*) from public.items where parent_id = 'de000000-0000-0000-0000-0000000000b1') <> 1 then raise exception 'B lost busan child'; end if;
end $$;
reset role;

select 'account deletion: ok' as result;
rollback;
