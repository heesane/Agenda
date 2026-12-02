-- 09: 회원 탈퇴. 앱의 설정 → 계정 → 탈퇴하기 에서 delete-account 함수가 부른다.
-- 계정(auth.users) 행을 지우면 01·02·08 의 on delete cascade 로 내 데이터가 같이 지워진다:
--  - 내 항목·습관 규칙·체크·채팅·설정·알림·기기(웹 푸시 구독)
--  - 내가 만든 여행(공유 일정)과 그 안의 세부 일정·멤버·공유 링크·잠금. 친구들도 더는 못 본다 (탈퇴 전에 화면에서 경고)
--  - 내가 멤버였던 여행의 멤버 행·잠금·잘못된 링크 시도 기록
-- cascade 로는 안 되는 두 가지를 이 파일이 맡는다:
--  1) Vault 에 둔 Claude 키·Google 갱신 토큰. user_settings 행만 지워지고 vault.secrets 행은 남으므로 먼저 지운다
--  2) 남의 여행에 내가 넣은 세부 일정. items.user_id 가 나라서 그대로 두면 친구 여행에서 사라진다.
--     그 여행을 만든 사람 것으로 넘긴다 (작성자 이름은 남기지 않는다)

-- 탈퇴 전에 경고할 공유 일정: 내가 만든 여행 중 아직 남아 있는 다른 멤버가 있는 것
create or replace function public.owned_shared_trips()
returns table (id uuid, title text, member_count integer)
language sql
security definer
set search_path = ''
stable
as $$
  select p.id, p.title, count(m.user_id)::integer
  from public.items p
  join public.event_members m on m.event_id = p.id and m.removed_at is null and m.user_id <> p.user_id
  where p.user_id = (select auth.uid()) and p.parent_id is null
  group by p.id, p.title, p.starts_at
  order by p.starts_at nulls last;
$$;
revoke all on function public.owned_shared_trips() from public, anon;
grant execute on function public.owned_shared_trips() to authenticated;

-- auth.users 를 지우기 직전에 부른다. 지우는 일 자체는 Edge Function 이 auth.admin.deleteUser 로 한다
create or replace function public.prepare_account_deletion(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anthropic uuid;
  v_google uuid;
begin
  select anthropic_secret_id, google_secret_id into v_anthropic, v_google from public.user_settings where user_id = p_user_id;
  if v_anthropic is not null then delete from vault.secrets where id = v_anthropic; end if;
  if v_google is not null then delete from vault.secrets where id = v_google; end if;
  update public.user_settings set anthropic_secret_id = null, key_last4 = null, google_secret_id = null where user_id = p_user_id;

  -- 남의 여행에 넣은 세부 일정은 여행을 만든 사람에게 넘긴다. 내 알림은 아래 user_id cascade 로 지워진다
  delete from public.reminders r using public.items c, public.items p
  where r.item_id = c.id and c.parent_id = p.id and c.user_id = p_user_id and p.user_id <> p_user_id;
  update public.items c set user_id = p.user_id
  from public.items p
  where c.parent_id = p.id and c.user_id = p_user_id and p.user_id <> p_user_id;
end;
$$;
revoke all on function public.prepare_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.prepare_account_deletion(uuid) to service_role;

insert into public.schema_history (filename) values ('09-add-account-deletion.sql')
on conflict (filename) do update set applied_at = now();
