-- 10 채팅 대화 검사: 남의 대화를 못 보고, 남의 대화에 메시지를 못 붙이고, 이미 있던 메시지는 "이전 대화"로 묶인다.
\set ON_ERROR_STOP 1
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1') on conflict do nothing;

-- 대화 없이 쌓여 있던 메시지 → 다시 실행하면 사람마다 "이전 대화" 하나로 묶인다
insert into public.messages (user_id, role, content) values
  ('00000000-0000-0000-0000-0000000000a1', 'user', '예전 질문'),
  ('00000000-0000-0000-0000-0000000000a1', 'assistant', '예전 답');
\ir ../10-add-chat-sessions.sql
do $$
begin
  if exists (select 1 from public.messages where session_id is null) then raise exception 'old messages left without session'; end if;
  if (select count(*) from public.chat_sessions where user_id = '00000000-0000-0000-0000-0000000000a1' and title = '이전 대화') <> 1 then
    raise exception 'expected one 이전 대화 session';
  end if;
end;
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into public.chat_sessions (id, title) values ('33333333-3333-3333-3333-333333333333', 'A 대화');
insert into public.messages (role, content, session_id) values ('user', '안녕', '33333333-3333-3333-3333-333333333333');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
do $$
begin
  if (select count(*) from public.chat_sessions) <> 0 then raise exception 'B sees A sessions'; end if;
  begin
    insert into public.messages (role, content, session_id) values ('user', '끼어들기', '33333333-3333-3333-3333-333333333333');
    raise exception 'B attached message to A session';
  exception when insufficient_privilege then null;
  end;
  update public.chat_sessions set title = 'hack' where id = '33333333-3333-3333-3333-333333333333';
end;
$$;
insert into public.chat_sessions (title) values ('B 대화');

reset role;
do $$
begin
  if (select title from public.chat_sessions where id = '33333333-3333-3333-3333-333333333333') <> 'A 대화' then raise exception 'B renamed A session'; end if;
end;
$$;
\echo chat session RLS OK
rollback;
