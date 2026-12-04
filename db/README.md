# db/ — 스키마 스크립트

Supabase SQL Editor(또는 `psql -f`)에서 **번호 순서대로** 실행한다. 모든 스크립트는 다시 실행해도 안전하고,
마지막 줄에서 `schema_history` 에 자기 파일명을 남긴다. 어디까지 실행했는지는 이렇게 본다.

```sql
select * from schema_history order by filename;
```

| 파일 | 하는 일 |
| --- | --- |
| `00-enable-extensions.sql` | pgcrypto·pg_cron·pg_net·vault 확장을 켜고 `schema_history` 를 만든다 |
| `01-create-core-tables.sql` | `items`·`habit_rules`·`checkins`·`messages`·`user_settings` 와 updated_at 트리거 |
| `02-create-reminder-tables.sql` | `reminders`(알림 큐)·`devices`(웹 푸시 구독), Realtime 게시에 추가 |
| `03-enable-row-security.sql` | 일곱 테이블 RLS(`user_id = auth.uid()`), 키 열 보호 트리거, 남의 항목에 붙이기 금지 |
| `04-create-vault-functions.sql` | 사용자 Claude 키 저장·조회·삭제(Vault), 보낼 알림 집기 `claim_due_reminders` — 전부 service_role 전용 |
| `05-schedule-cron-jobs.sql` | pg_cron: 매 분 `send-push`, 30분마다 `planner`, 매일 오래된 알림 정리 |
| `06-add-google-calendar-sync.sql` | Google refresh token 을 Vault 에 두는 함수, `user_settings` 의 Google 상태 열(클라이언트는 못 바꿈), 5분마다 `gcal-sync` |
| `07-add-google-event-link.sql` | `items.external_url`: Google 일정을 Google Calendar 에서 여는 주소. 실행한 뒤 `gcal-sync` 를 다시 올린다 |
| `08-add-shared-trips.sql` | 공유 일정: `items.parent_id`·`version`, `event_members`·`event_shares`·`event_locks`·`share_join_attempts`, items RLS 를 "내 것 + 내가 멤버인 공유 일정"으로 바꿈, 공유·참가·멤버·잠금 RPC. 앱보다 먼저 실행한다 |
| `09-add-account-deletion.sql` | 회원 탈퇴: 탈퇴 전 경고용 `owned_shared_trips()`, `delete-account` 함수가 부르는 `prepare_account_deletion`(Vault 의 Claude 키·Google 토큰 삭제, 남의 여행에 넣은 세부 일정은 여행 주인에게 넘기기). 나머지는 `auth.users` cascade |
| `10-add-chat-sessions.sql` | 채팅 대화(세션): `chat_sessions`(제목, 최근순), `messages.session_id`, 남의 대화에 메시지 붙이기 금지, 메시지가 오면 대화를 맨 위로. 이미 있던 메시지는 사람마다 "이전 대화" 하나로 묶는다. 앱·`chat` 함수보다 먼저 실행한다 |

## 규칙

- 이미 실행한 파일은 고치지 않는다. 바꿀 게 있으면 다음 번호로 새 파일을 만든다 (예: `06-add-reminder-attempts.sql`).
- 파일명은 `NN-동사-대상.sql`.
- 비밀값(service_role 키, Claude 키)은 스크립트에 넣지 않는다.

## 05 를 실행하기 전에 Vault 에 넣을 값

SQL Editor 에서 자리표시를 실제 값으로 바꿔 한 번만 실행한다. 이 명령은 파일로 저장하지 않는다.

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret('<임의의 긴 문자열>', 'cron_secret');
```

`cron_secret` 은 Edge Functions 시크릿 `CRON_SECRET` 과 같은 값이어야 한다.

```bash
supabase secrets set CRON_SECRET=<같은 문자열>
```

## 로컬에서 문법·권한만 확인하기

Supabase 없이 Homebrew Postgres 로 01~04·07~08 을 임시 클러스터에 두 번 적용하고 RLS 검사를 돌린다.
`auth`·`vault` 는 `check/supabase-stubs.sql` 의 가짜 스키마로 대신한다.

```bash
./scripts/db-check.sh
```

`check/account-deletion-assert.sql` 은 09 탈퇴(공유 일정 삭제·넘기기·Vault 정리)를 로컬 Supabase 에서 같은 방식으로 확인한다.

`check/trip-rls-assert.sql` 은 08 공유 일정 권한을 사용자 넷(만든 사람·editor·viewer·남)으로 확인한다. 로컬 Supabase 에서도 그대로 돈다
(`docker exec -i supabase_db_agenda psql -U postgres < db/check/trip-rls-assert.sql`, 한 트랜잭션이라 끝에 되돌린다).

검사 내용(`check/rls-assert.sql`, 기대와 다르면 예외로 실패): 다른 사용자 행이 안 보이는지, 남의 항목에 체크를 못 붙이는지,
클라이언트가 `key_last4` 를 못 바꾸는지, authenticated 가 키 함수를 못 부르는지, 키 삭제 시 Vault 행도 지워지는지.
