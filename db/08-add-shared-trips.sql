-- 08: 여행처럼 여러 날에 걸친 종일 일정(부모)을 친구와 공유하고, 그 안의 세부 일정(자식)을 같이 보고 고친다.
--  - items.parent_id: 세부 일정이 속한 여행. 자식의 날짜는 부모 기간 안이어야 한다 (트리거)
--  - items.version: 고칠 때마다 1씩 오른다. 저장할 때 연 버전과 같을 때만 저장해서 덮어쓰기를 막는다
--  - event_members: 여행 멤버 (owner·editor·viewer). 링크로 들어오면 editor
--  - event_shares: 공유 링크 코드 (일정 id 와 별개인 랜덤 문자열). 다시 만들면 예전 코드는 revoked
--  - event_locks: 세부 일정 편집 잠금 (30초, 편집 중 연장). 얻기·연장·풀기는 RPC 로만
--  - share_join_attempts: 잘못된 코드 시도 횟수 제한용 (클라이언트는 못 본다)
-- 멤버는 그 여행(부모와 자식)만 본다. 소유자의 다른 일정과 Google 일정은 공유할 수 없고 보이지 않는다.
-- 알림·planner·gcal-sync·chat 은 service_role 로 user_id 를 직접 걸어 읽으므로 각자 자기 일정 기준 그대로다.

-- ── 열 ─────────────────────────────────────────────────────────────────────
alter table public.items add column if not exists parent_id uuid references public.items (id) on delete cascade;
alter table public.items add column if not exists version integer not null default 1;
create index if not exists items_parent_idx on public.items (parent_id) where parent_id is not null;

-- ── 테이블 ──────────────────────────────────────────────────────────────────
create table if not exists public.event_members (
  event_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  -- 멤버 목록·"수정 중" 표시에 쓰는 이름 (참가할 때 계정 이름이나 메일 앞부분으로 채운다)
  display_name text not null default '' check (char_length(display_name) <= 80),
  joined_at timestamptz not null default now(),
  -- 내보낸 멤버. 행을 남겨서 같은 링크로 다시 들어오지 못하게 한다
  removed_at timestamptz,
  primary key (event_id, user_id)
);
create index if not exists event_members_user_idx on public.event_members (user_id) where removed_at is null;

create table if not exists public.event_shares (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.items (id) on delete cascade,
  code text not null unique check (char_length(code) >= 10 and code ~ '^[A-Za-z0-9_-]+$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists event_shares_one_active on public.event_shares (event_id) where revoked_at is null;

create table if not exists public.event_locks (
  event_id uuid primary key references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null default '',
  expires_at timestamptz not null
);

create table if not exists public.share_join_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists share_join_attempts_user_idx on public.share_join_attempts (user_id, attempted_at);

-- ── 도우미: 내 역할 ─────────────────────────────────────────────────────────
-- RLS 안에서 event_members 를 다시 RLS 로 읽으면 재귀가 되므로 security definer 로 읽는다
create or replace function public.trip_role(trip uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.event_members m
  where m.event_id = trip and m.user_id = (select auth.uid()) and m.removed_at is null
$$;
revoke all on function public.trip_role(uuid) from public;
grant execute on function public.trip_role(uuid) to authenticated, service_role;

-- 여행을 볼 수 있는지: 여행 작성자 또는 멤버
create or replace function public.can_read_trip(trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.items p where p.id = trip and p.user_id = (select auth.uid()))
      or public.trip_role(trip) is not null
$$;
revoke all on function public.can_read_trip(uuid) from public;
grant execute on function public.can_read_trip(uuid) to authenticated, service_role;

-- 세부 일정을 쓸 수 있는지: 여행 작성자(아직 공유 전이어도) 또는 owner·editor 멤버
create or replace function public.can_write_trip(trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.items p where p.id = trip and p.user_id = (select auth.uid()))
      or coalesce(public.trip_role(trip) in ('owner', 'editor'), false)
$$;
revoke all on function public.can_write_trip(uuid) from public;
grant execute on function public.can_write_trip(uuid) to authenticated, service_role;

/** 이 항목을 고칠 수 있는지: 여행 밖이면 내 것, 세부 일정이면 owner·editor, 여행(부모)이면 owner(=작성자) */
create or replace function public.can_edit_item(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when i.parent_id is null then i.user_id = (select auth.uid())
    else public.can_write_trip(i.parent_id)
  end
  from public.items i where i.id = target
$$;
revoke all on function public.can_edit_item(uuid) from public;
grant execute on function public.can_edit_item(uuid) to authenticated, service_role;

-- ── items RLS: 내 것 + 내가 멤버인 여행 ─────────────────────────────────────
drop policy if exists "own rows" on public.items;
drop policy if exists "items select" on public.items;
drop policy if exists "items insert" on public.items;
drop policy if exists "items update" on public.items;
drop policy if exists "items delete" on public.items;
create policy "items select" on public.items for select to authenticated
  -- 세부 일정은 작성자여도 그 여행 멤버일 때만 보인다 (내보내지면 자기가 쓴 세부 일정도 안 보인다)
  using (
    (parent_id is null and (user_id = (select auth.uid()) or public.trip_role(id) is not null))
    or (parent_id is not null and public.can_read_trip(parent_id))
  );
create policy "items insert" on public.items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (parent_id is null or public.can_write_trip(parent_id))
  );
create policy "items update" on public.items for update to authenticated
  using ((parent_id is null and user_id = (select auth.uid())) or public.can_write_trip(parent_id))
  with check ((parent_id is null and user_id = (select auth.uid())) or public.can_write_trip(parent_id));
create policy "items delete" on public.items for delete to authenticated
  using ((parent_id is null and user_id = (select auth.uid())) or public.can_write_trip(parent_id));

-- ── items 트리거: 버전, 작성자 고정, 여행 규칙 ─────────────────────────────
create or replace function public.bump_item_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  -- 클라이언트는 작성자를 바꾸지 못한다 (남의 세부 일정을 고쳐도 작성자는 그대로)
  if current_user in ('authenticated', 'anon') then
    new.user_id := old.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists items_version on public.items;
create trigger items_version before update on public.items
  for each row execute function public.bump_item_version();

-- 세부 일정: 부모는 여러 날도 되는 종일 일정이고, 자식은 일정이며 부모 기간 안에 있다. 여행 안에 여행은 없다.
-- 여행(부모)을 고칠 때: 세부 일정이 있으면 종일 일정으로 남아야 하고 기간이 세부 일정을 다 담아야 한다.
create or replace function public.check_trip_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.items;
begin
  if new.parent_id is not null then
    select * into p from public.items where id = new.parent_id;
    if p.id is null then raise exception 'trip not found'; end if;
    if p.parent_id is not null or p.kind <> 'event' or not p.all_day or p.source = 'gcal' then
      raise exception 'parent is not a trip';
    end if;
    if new.kind <> 'event' or new.source = 'gcal' then raise exception 'trip child must be an event'; end if;
    if new.starts_at < p.starts_at or coalesce(new.ends_at, new.starts_at) > coalesce(p.ends_at, p.starts_at + interval '1 day' - interval '1 minute') then
      raise exception 'child outside trip range' using errcode = 'check_violation';
    end if;
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.items c where c.parent_id = new.id) then
    if new.kind <> 'event' or not new.all_day or new.parent_id is not null then
      raise exception 'trip with children must stay an all-day event';
    end if;
    if exists (
      select 1 from public.items c
      where c.parent_id = new.id
        and (c.starts_at < new.starts_at or coalesce(c.ends_at, c.starts_at) > coalesce(new.ends_at, new.starts_at + interval '1 day' - interval '1 minute'))
    ) then
      raise exception 'trip range must cover its children' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists items_trip_rules on public.items;
create trigger items_trip_rules before insert or update on public.items
  for each row execute function public.check_trip_rules();

-- 남이 내 세부 일정의 시각을 바꾸면, 옛 시각으로 잡힌 내 알림을 지운다 (알림은 각자 자기 일정 기준)
create or replace function public.drop_stale_child_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_id is not null and (select auth.uid()) is distinct from new.user_id
     and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at) then
    delete from public.reminders where item_id = new.id and status = 'pending';
  end if;
  return null;
end;
$$;
drop trigger if exists items_child_reminders on public.items;
create trigger items_child_reminders after update on public.items
  for each row execute function public.drop_stale_child_reminders();

-- ── 멤버·공유·잠금 RLS: 읽기만, 쓰기는 아래 RPC ─────────────────────────────
alter table public.event_members enable row level security;
alter table public.event_shares enable row level security;
alter table public.event_locks enable row level security;
alter table public.share_join_attempts enable row level security;

drop policy if exists "members of trip" on public.event_members;
create policy "members of trip" on public.event_members for select to authenticated
  using (public.trip_role(event_id) is not null);
drop policy if exists "owner sees shares" on public.event_shares;
create policy "owner sees shares" on public.event_shares for select to authenticated
  using (public.trip_role(event_id) = 'owner');
drop policy if exists "members see locks" on public.event_locks;
create policy "members see locks" on public.event_locks for select to authenticated
  using (exists (select 1 from public.items i where i.id = event_id and public.can_read_trip(coalesce(i.parent_id, i.id))));
-- share_join_attempts: 정책 없음 = 클라이언트는 못 읽고 못 쓴다

revoke insert, update, delete on public.event_members, public.event_shares, public.event_locks from authenticated, anon;
revoke all on public.share_join_attempts from authenticated, anon;

-- ── RPC ────────────────────────────────────────────────────────────────────
-- 이름: 계정 메타데이터의 name, 없으면 메일 @ 앞
create or replace function public.member_display_name(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(coalesce(nullif(u.raw_user_meta_data ->> 'name', ''), split_part(u.email, '@', 1), ''), 80)
  from auth.users u where u.id = uid
$$;
revoke all on function public.member_display_name(uuid) from public;

-- 공유 링크 만들기·다시 만들기. 여행 작성자만. rotate = true 면 예전 링크를 무효로 하고 새로 만든다
create or replace function public.share_trip(trip uuid, rotate boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  p public.items;
  current_code text;
  new_code text;
begin
  select * into p from public.items where id = trip;
  if p.id is null or p.user_id is distinct from uid then raise exception 'not_owner' using errcode = '42501'; end if;
  if p.parent_id is not null or p.kind <> 'event' or not p.all_day or p.source = 'gcal' then
    raise exception 'not_shareable' using errcode = '22023';
  end if;
  insert into public.event_members (event_id, user_id, role, display_name)
  values (trip, uid, 'owner', coalesce(public.member_display_name(uid), ''))
  on conflict (event_id, user_id) do update set role = 'owner', removed_at = null;

  select code into current_code from public.event_shares where event_id = trip and revoked_at is null;
  if current_code is not null and not rotate then return current_code; end if;
  update public.event_shares set revoked_at = now() where event_id = trip and revoked_at is null;
  -- URL-safe 22자 랜덤 (gen_random_uuid 의 122비트. pgcrypto 스키마 위치와 상관없이 쓰려고 코어 함수만 쓴다)
  new_code := translate(rtrim(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '='), '+/', '-_');
  insert into public.event_shares (event_id, code, created_by) values (trip, new_code, uid);
  return new_code;
end;
$$;

-- 링크로 참가. 잘못되거나 무효가 된 코드면 null. 잘못된 코드는 10분에 10번까지. 참가하면 editor (이미 멤버면 역할 그대로). 내보낸 사람은 못 들어온다
create or replace function public.join_trip(share_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  s public.event_shares;
  m public.event_members;
begin
  if uid is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  if (select count(*) from public.share_join_attempts where user_id = uid and attempted_at > now() - interval '10 minutes') >= 10 then
    raise exception 'too_many_attempts' using errcode = '54000';
  end if;
  select * into s from public.event_shares where code = share_code and revoked_at is null;
  if s.id is null then
    -- 예외를 던지면 이 기록도 되돌려지므로, 기록하고 null 을 돌려준다 (클라이언트는 null = 잘못된 링크)
    insert into public.share_join_attempts (user_id) values (uid);
    return null;
  end if;
  select * into m from public.event_members where event_id = s.event_id and user_id = uid;
  if m.removed_at is not null then raise exception 'removed' using errcode = '42501'; end if;
  if m.user_id is null then
    insert into public.event_members (event_id, user_id, role, display_name)
    values (s.event_id, uid, 'editor', coalesce(public.member_display_name(uid), ''));
  end if;
  return s.event_id;
end;
$$;

-- 멤버 역할 바꾸기 (editor ↔ viewer) · 내보내기. 여행 작성자만, 자기 자신은 못 바꾼다
create or replace function public.set_trip_member(trip uuid, member uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.trip_role(trip) is distinct from 'owner' then raise exception 'not_owner' using errcode = '42501'; end if;
  if member = (select auth.uid()) then raise exception 'cannot_change_self' using errcode = '22023'; end if;
  if new_role = 'removed' then
    update public.event_members set removed_at = now() where event_id = trip and user_id = member and role <> 'owner';
    delete from public.reminders r using public.items i where r.item_id = i.id and i.parent_id = trip and r.user_id = member and r.status = 'pending';
    delete from public.event_locks l using public.items i where l.event_id = i.id and i.parent_id = trip and l.user_id = member;
  elsif new_role in ('editor', 'viewer') then
    update public.event_members set role = new_role where event_id = trip and user_id = member and role <> 'owner' and removed_at is null;
  else
    raise exception 'bad_role' using errcode = '22023';
  end if;
end;
$$;

-- 여행에서 나가기 (owner 는 못 나간다)
create or replace function public.leave_trip(trip uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reminders r using public.items i
  where r.item_id = i.id and i.parent_id = trip and r.user_id = (select auth.uid()) and r.status = 'pending';
  delete from public.event_members where event_id = trip and user_id = (select auth.uid()) and role <> 'owner';
end;
$$;

-- 편집 잠금 얻기·연장. 잠금이 없거나 만료됐거나 내 것일 때만 내 것으로 (한 문장이라 원자적).
-- 돌려주는 값: 지금 잠금을 가진 사람과 만료 시각. user_id 가 나면 얻은 것
create or replace function public.acquire_item_lock(target uuid, ttl_seconds integer default 30)
returns table (user_id uuid, display_name text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  uid uuid := (select auth.uid());
  trip uuid;
begin
  if not coalesce(public.can_edit_item(target), false) then raise exception 'not_editor' using errcode = '42501'; end if;
  select coalesce(i.parent_id, i.id) into trip from public.items i where i.id = target;
  insert into public.event_locks as l (event_id, user_id, display_name, expires_at)
  values (
    target, uid,
    coalesce((select m.display_name from public.event_members m where m.event_id = trip and m.user_id = uid), public.member_display_name(uid), ''),
    now() + make_interval(secs => least(greatest(ttl_seconds, 5), 120))
  )
  on conflict (event_id) do update
    set user_id = excluded.user_id, display_name = excluded.display_name, expires_at = excluded.expires_at
    where l.expires_at < now() or l.user_id = excluded.user_id;
  return query select l.user_id, l.display_name, l.expires_at from public.event_locks l where l.event_id = target;
end;
$$;

create or replace function public.release_item_lock(target uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.event_locks where event_id = target and user_id = (select auth.uid())
$$;

revoke all on function public.share_trip(uuid, boolean), public.join_trip(text), public.set_trip_member(uuid, uuid, text),
  public.leave_trip(uuid), public.acquire_item_lock(uuid, integer), public.release_item_lock(uuid) from public;
grant execute on function public.share_trip(uuid, boolean), public.join_trip(text), public.set_trip_member(uuid, uuid, text),
  public.leave_trip(uuid), public.acquire_item_lock(uuid, integer), public.release_item_lock(uuid) to authenticated;

-- 하루 지난 참가 시도 기록과 만료된 잠금은 정리해도 된다 (05 의 정리 작업과 같은 때 지워도 되고, 남아 있어도 동작에는 상관없다)

-- ── Realtime: 멤버·잠금 바뀜도 받는다 (items 는 02 에서 이미 추가) ─────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.event_members; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.event_locks; exception when duplicate_object then null; end;
  end if;
end;
$$;

insert into public.schema_history (filename) values ('08-add-shared-trips.sql')
on conflict (filename) do update set applied_at = now();
