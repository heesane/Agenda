-- 01: 항목·습관 규칙·체크·채팅·사용자 설정
-- 모든 시각은 timestamptz 로 저장하고 표시할 때만 Asia/Seoul 로 바꾼다.

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('event', 'task', 'habit')),
  title text not null check (char_length(title) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  starts_at timestamptz,
  ends_at timestamptz,
  due_at timestamptz,
  all_day boolean not null default false,
  timezone text not null default 'Asia/Seoul' check (char_length(timezone) <= 64),
  source text not null default 'manual' check (source in ('chat', 'manual', 'gcal')),
  external_id text check (external_id is null or char_length(external_id) <= 255),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_event_has_start check (kind <> 'event' or starts_at is not null),
  constraint items_end_after_start check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index if not exists items_user_kind_idx on public.items (user_id, kind);
create index if not exists items_user_starts_idx on public.items (user_id, starts_at) where kind = 'event';
create unique index if not exists items_user_external_idx on public.items (user_id, source, external_id) where external_id is not null;

create table if not exists public.habit_rules (
  item_id uuid primary key references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rrule text not null check (rrule ~ '^(RRULE:)?FREQ=(DAILY|WEEKLY|MONTHLY)(;[A-Z]+=[A-Z0-9,]+)*$' and char_length(rrule) <= 200),
  times time[] not null check (cardinality(times) between 1 and 6),
  start_date date not null default (now() at time zone 'Asia/Seoul')::date,
  end_date date,
  constraint habit_rules_dates check (end_date is null or end_date >= start_date)
);

create table if not exists public.checkins (
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  done_at timestamptz not null default now(),
  primary key (item_id, date)
);
create index if not exists checkins_user_date_idx on public.checkins (user_id, date);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 8000),
  tool_calls jsonb,
  created_at timestamptz not null default now()
);
create index if not exists messages_user_created_idx on public.messages (user_id, created_at desc);

create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  anthropic_secret_id uuid,
  key_last4 text check (key_last4 is null or char_length(key_last4) = 4),
  chat_model text not null default 'claude-sonnet-5-5' check (char_length(chat_model) <= 64),
  planner_model text not null default 'claude-haiku-5-5' check (char_length(planner_model) <= 64),
  ai_enabled boolean not null default true,
  quiet_from time not null default '23:00',
  quiet_to time not null default '07:00',
  planner_input_hash text,
  updated_at timestamptz not null default now()
);

-- updated_at 자동 갱신
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();
drop trigger if exists user_settings_touch on public.user_settings;
create trigger user_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

insert into public.schema_history (filename) values ('01-create-core-tables.sql')
on conflict (filename) do update set applied_at = now();
