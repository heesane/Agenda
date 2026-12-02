-- 08 공유 여행 권한 검사. 기대와 다르면 예외로 실패한다. 한 트랜잭션 안에서 돌고 끝에 되돌린다.
-- 쓰는 곳: scripts/db-check.sh (임시 Postgres), 로컬 Supabase (docker exec ... psql < 이 파일)
-- 사람: A 여행 주인, B 링크로 들어온 editor, C viewer 로 바뀐 멤버, D 상관없는 사람
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000aaa1', 'a@trip.test'),
  ('00000000-0000-0000-0000-00000000bbb1', 'b@trip.test'),
  ('00000000-0000-0000-0000-00000000ccc1', 'c@trip.test'),
  ('00000000-0000-0000-0000-00000000ddd1', 'd@trip.test')
on conflict do nothing;

-- A 의 Google 일정 (gcal-sync 가 넣은 것처럼 service 쪽에서)
insert into public.items (id, user_id, kind, title, starts_at, ends_at, all_day, source, external_id)
values ('a0000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000aaa1', 'event', 'A 회사 회의',
        '2027-01-06 10:00+09', '2027-01-06 11:00+09', false, 'gcal', 'g-1');

create temporary table t (k text primary key, v text);
grant all on t to authenticated;

-- ── A: 여행·세부 일정·다른 일정 만들고 공유 ───────────────────────────────
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000aaa1', true);
insert into public.items (id, kind, title, starts_at, ends_at, all_day) values
  ('a0000000-0000-0000-0000-00000000001a', 'event', '제주 여행', '2027-01-05 00:00+09', '2027-01-10 23:59+09', true),
  ('a0000000-0000-0000-0000-00000000002a', 'event', 'A 개인 일정', '2027-01-06 19:00+09', '2027-01-06 20:00+09', false);
insert into public.items (id, parent_id, kind, title, starts_at, ends_at) values
  ('a0000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-00000000001a', 'event', '렌터카 받기', '2027-01-05 11:00+09', '2027-01-05 12:00+09');
insert into t values ('code', public.share_trip('a0000000-0000-0000-0000-00000000001a'));
do $$
begin
  if char_length((select v from t where k = 'code')) < 10 then raise exception 'share code too short'; end if;
  if public.share_trip('a0000000-0000-0000-0000-00000000001a') <> (select v from t where k = 'code') then raise exception 'share code changed without rotate'; end if;
  begin
    perform public.share_trip('a0000000-0000-0000-0000-00000000000f');
    raise exception 'shared a google event';
  exception when sqlstate '42501' then null; -- gcal 은 A 것이지만… 아래에서 not_shareable 로 막힌다
            when sqlstate '22023' then null;
  end;
  begin
    perform public.share_trip('a0000000-0000-0000-0000-00000000002a');
    raise exception 'shared a timed event';
  exception when sqlstate '22023' then null;
  end;
end;
$$;

-- ── D: 잘못된 코드는 10번까지, 여행은 안 보인다 ────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ddd1', true);
do $$
declare i int;
begin
  if (select count(*) from public.items) <> 0 then raise exception 'D sees items'; end if;
  if (select count(*) from public.event_members) <> 0 then raise exception 'D sees members'; end if;
  for i in 1..10 loop
    if public.join_trip('wrong-code-' || i) is not null then raise exception 'wrong code accepted'; end if;
  end loop;
  begin
    perform public.join_trip((select v from t where k = 'code'));
    raise exception 'no rate limit';
  exception when sqlstate '54000' then null;
  end;
end;
$$;

-- ── B: 링크로 참가 → editor. 여행만 보이고 A 의 다른 일정·Google 일정은 안 보인다 ──
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000bbb1', true);
do $$
begin
  if public.join_trip((select v from t where k = 'code')) <> 'a0000000-0000-0000-0000-00000000001a' then raise exception 'join returned wrong trip'; end if;
  if public.trip_role('a0000000-0000-0000-0000-00000000001a') <> 'editor' then raise exception 'joined member is not editor'; end if;
  if (select count(*) from public.items) <> 2 then raise exception 'B should see trip + 1 child, sees %', (select count(*) from public.items); end if;
  if exists (select 1 from public.items where id in ('a0000000-0000-0000-0000-00000000002a', 'a0000000-0000-0000-0000-00000000000f')) then
    raise exception 'B sees A other or google item';
  end if;
  if (select count(*) from public.event_shares) <> 0 then raise exception 'editor sees share codes'; end if;
  -- 세부 일정 추가: 기간 안은 되고 밖은 안 된다
  insert into public.items (id, parent_id, kind, title, starts_at, ends_at)
  values ('b0000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-00000000001a', 'event', '흑돼지', '2027-01-06 19:00+09', '2027-01-06 20:30+09');
  begin
    insert into public.items (parent_id, kind, title, starts_at) values ('a0000000-0000-0000-0000-00000000001a', 'event', '기간 밖', '2027-01-11 10:00+09');
    raise exception 'child outside range accepted';
  exception when check_violation then null;
  end;
  -- A 가 만든 세부 일정 고치기: 되고, 버전이 오르고, 작성자는 그대로
  update public.items set title = '렌터카 받기 (공항)', user_id = '00000000-0000-0000-0000-00000000bbb1' where id = 'a0000000-0000-0000-0000-0000000000c1';
  if (select version from public.items where id = 'a0000000-0000-0000-0000-0000000000c1') <> 2 then raise exception 'version not bumped'; end if;
  if (select user_id from public.items where id = 'a0000000-0000-0000-0000-0000000000c1') <> '00000000-0000-0000-0000-00000000aaa1' then raise exception 'author changed'; end if;
  -- 버전 확인 저장: 연 버전(1)과 다르면 0줄
  update public.items set title = '덮어쓰기' where id = 'a0000000-0000-0000-0000-0000000000c1' and version = 1;
  if found then raise exception 'stale version update applied'; end if;
  -- 여행(부모) 고치기·공유 관리는 안 된다
  update public.items set title = 'B가 바꾼 제목' where id = 'a0000000-0000-0000-0000-00000000001a';
  begin
    perform public.share_trip('a0000000-0000-0000-0000-00000000001a', true);
    raise exception 'editor rotated share';
  exception when sqlstate '42501' then null;
  end;
  begin
    perform public.set_trip_member('a0000000-0000-0000-0000-00000000001a', '00000000-0000-0000-0000-00000000aaa1', 'viewer');
    raise exception 'editor changed member';
  exception when sqlstate '42501' then null;
  end;
  -- 여행 밖 A 일정을 자식으로 끌어오거나 A 일정을 지우지 못한다
  delete from public.items where id = 'a0000000-0000-0000-0000-00000000002a';
  -- 잠금: B 가 얻는다
  if (select user_id from public.acquire_item_lock('a0000000-0000-0000-0000-0000000000c1')) <> '00000000-0000-0000-0000-00000000bbb1' then raise exception 'B did not get lock'; end if;
end;
$$;

-- ── C: 참가했다가 A 가 viewer 로 바꾼다 ──────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ccc1', true);
select public.join_trip((select v from t where k = 'code'));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000aaa1', true);
select public.set_trip_member('a0000000-0000-0000-0000-00000000001a', '00000000-0000-0000-0000-00000000ccc1', 'viewer');
do $$
begin
  -- A: 여행 제목은 그대로, A 일정도 그대로
  if (select title from public.items where id = 'a0000000-0000-0000-0000-00000000001a') <> '제주 여행' then raise exception 'editor changed trip title'; end if;
  if not exists (select 1 from public.items where id = 'a0000000-0000-0000-0000-00000000002a') then raise exception 'editor deleted owner item'; end if;
  -- A 는 B 가 잡은 잠금을 못 뺏는다
  if (select user_id from public.acquire_item_lock('a0000000-0000-0000-0000-0000000000c1')) <> '00000000-0000-0000-0000-00000000bbb1' then raise exception 'lock stolen'; end if;
  -- 세부 일정이 밖으로 나가게 여행 기간을 줄이지 못한다
  begin
    update public.items set ends_at = '2027-01-05 23:59+09' where id = 'a0000000-0000-0000-0000-00000000001a';
    raise exception 'trip shrunk past children';
  exception when check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ccc1', true);
do $$
begin
  if public.trip_role('a0000000-0000-0000-0000-00000000001a') <> 'viewer' then raise exception 'C not viewer'; end if;
  if (select count(*) from public.items) <> 3 then raise exception 'viewer should see trip + 2 children'; end if;
  begin
    insert into public.items (parent_id, kind, title, starts_at) values ('a0000000-0000-0000-0000-00000000001a', 'event', '뷰어 추가', '2027-01-07 10:00+09');
    raise exception 'viewer inserted child';
  exception when insufficient_privilege then null;
  end;
  update public.items set title = '뷰어 수정' where id = 'b0000000-0000-0000-0000-0000000000c2';
  if found then raise exception 'viewer updated child'; end if;
  delete from public.items where id = 'b0000000-0000-0000-0000-0000000000c2';
  if found then raise exception 'viewer deleted child'; end if;
  begin
    perform public.acquire_item_lock('b0000000-0000-0000-0000-0000000000c2');
    raise exception 'viewer locked';
  exception when sqlstate '42501' then null;
  end;
  if (select count(*) from public.event_locks) <> 1 then raise exception 'viewer should see the lock'; end if;
end;
$$;

-- ── 잠금 만료: 30초가 지나면 다른 사람이 얻는다 (시간을 앞당겨 흉내) ──────
reset role;
update public.event_locks set expires_at = now() - interval '1 second';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000aaa1', true);
do $$
begin
  if (select user_id from public.acquire_item_lock('a0000000-0000-0000-0000-0000000000c1')) <> '00000000-0000-0000-0000-00000000aaa1' then raise exception 'expired lock not taken'; end if;
  perform public.release_item_lock('a0000000-0000-0000-0000-0000000000c1');
  if exists (select 1 from public.event_locks) then raise exception 'lock not released'; end if;
  -- B 내보내기, 링크 다시 만들기
  perform public.set_trip_member('a0000000-0000-0000-0000-00000000001a', '00000000-0000-0000-0000-00000000bbb1', 'removed');
  insert into t values ('new', public.share_trip('a0000000-0000-0000-0000-00000000001a', true)) on conflict (k) do update set v = excluded.v;
  if (select v from t where k = 'new') = (select v from t where k = 'code') then raise exception 'rotate kept old code'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000bbb1', true);
do $$
begin
  if (select count(*) from public.items) <> 0 then raise exception 'removed member still sees trip (% rows)', (select count(*) from public.items); end if;
  begin
    perform public.join_trip((select v from t where k = 'new'));
    raise exception 'removed member rejoined';
  exception when sqlstate '42501' then null;
  end;
end;
$$;

-- 예전 코드는 무효인지 D 로 본다 (D 는 시도 제한에 걸려 있으니 시도 기록을 비우고 본다)
reset role;
delete from public.share_join_attempts where user_id = '00000000-0000-0000-0000-00000000ddd1';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ddd1', true);
do $$
begin
  if public.join_trip((select v from t where k = 'code')) is not null then raise exception 'revoked code accepted'; end if;
  if public.join_trip((select v from t where k = 'new')) <> 'a0000000-0000-0000-0000-00000000001a' then raise exception 'new code failed'; end if;
end;
$$;

reset role;
\echo trip RLS OK
rollback;
