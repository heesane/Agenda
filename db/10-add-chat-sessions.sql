-- 10: 채팅 대화(세션). 메시지를 대화별로 묶고, AI 는 그 대화 안의 최근 메시지만 맥락으로 쓴다.
-- 이미 있던 메시지는 사람마다 "이전 대화" 하나로 묶는다. 다시 실행해도 안전하다.
-- 앱(채팅 화면)과 chat 함수보다 먼저 실행한다.

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '새 대화' check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chat_sessions_user_updated_idx on public.chat_sessions (user_id, updated_at desc);

alter table public.messages add column if not exists session_id uuid references public.chat_sessions (id) on delete cascade;
create index if not exists messages_session_created_idx on public.messages (session_id, created_at);

-- RLS: 자기 대화만 (03 과 같은 규칙)
alter table public.chat_sessions enable row level security;
drop policy if exists "own rows" on public.chat_sessions;
create policy "own rows" on public.chat_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 메시지를 남의 대화에 붙이지 못하게 한다 (session_id 는 내 대화이거나 비어 있어야)
drop policy if exists "own session" on public.messages;
create policy "own session" on public.messages as restrictive for all to authenticated
  using (session_id is null or exists (select 1 from public.chat_sessions s where s.id = session_id and s.user_id = (select auth.uid())))
  with check (session_id is null or exists (select 1 from public.chat_sessions s where s.id = session_id and s.user_id = (select auth.uid())));

-- 메시지가 들어오면 그 대화를 맨 위로 (목록은 updated_at 순)
create or replace function public.touch_chat_session()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.session_id is not null then
    update public.chat_sessions set updated_at = now() where id = new.session_id;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_touch_session on public.messages;
create trigger messages_touch_session after insert on public.messages
  for each row execute function public.touch_chat_session();

-- 이미 있던 메시지: 사람마다 "이전 대화" 하나로 묶는다
with grouped as (
  select user_id, min(created_at) as first_at, max(created_at) as last_at
  from public.messages
  where session_id is null
  group by user_id
),
created as (
  insert into public.chat_sessions (user_id, title, created_at, updated_at)
  select user_id, '이전 대화', first_at, last_at from grouped
  returning id, user_id
)
update public.messages m
set session_id = c.id
from created c
where m.user_id = c.user_id and m.session_id is null;

insert into public.schema_history (filename) values ('10-add-chat-sessions.sql')
on conflict (filename) do update set applied_at = now();
