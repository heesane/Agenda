-- 02: 알림 큐와 기기(웹 푸시 구독)

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('fixed', 'prep')),
  body text not null check (char_length(body) between 1 and 200),
  created_by text not null default 'user' check (created_by in ('user', 'ai')),
  fire_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'dismissed')),
  sent_at timestamptz,
  attempts smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);
-- pg_cron 이 매 분 찾는 조건
create index if not exists reminders_due_idx on public.reminders (fire_at) where status = 'pending';
create index if not exists reminders_user_fire_idx on public.reminders (user_id, fire_at);
-- 같은 항목·시각·종류 알림은 한 번만 (planner 가 30분마다 습관 알림을 채워도 중복되지 않게)
create unique index if not exists reminders_item_fire_kind_idx on public.reminders (item_id, fire_at, kind);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null check (platform in ('web', 'windows', 'mac')),
  push_endpoint text check (push_endpoint is null or (push_endpoint like 'https://%' and char_length(push_endpoint) <= 1000)),
  p256dh text check (p256dh is null or char_length(p256dh) <= 200),
  auth text check (auth is null or char_length(auth) <= 100),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
-- NULL 은 서로 다른 값으로 치므로 엔드포인트 없는 데스크톱 기기는 여러 개여도 된다
create unique index if not exists devices_endpoint_idx on public.devices (push_endpoint);

-- Realtime: 데스크톱 앱이 알림 큐와 항목 변경을 구독한다
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.reminders; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.items; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.checkins; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.habit_rules; exception when duplicate_object then null; end;
  end if;
end;
$$;

insert into public.schema_history (filename) values ('02-create-reminder-tables.sql')
on conflict (filename) do update set applied_at = now();
