-- 07: Google 에서 가져온 일정의 "Google Calendar 에서 열기" 주소 (이벤트의 htmlLink).
-- gcal-sync 가 채운다. 이미 가져온 일정은 다음 동기화(5분 안)에 채워진다.
-- 이 파일을 먼저 실행하고 나서 gcal-sync 함수를 다시 올린다 (반대 순서면 동기화가 없는 열에 쓰다 실패한다).

alter table public.items add column if not exists external_url text;

alter table public.items drop constraint if exists items_external_url_check;
alter table public.items add constraint items_external_url_check
  check (external_url is null or (char_length(external_url) <= 2048 and external_url like 'https://%'));
