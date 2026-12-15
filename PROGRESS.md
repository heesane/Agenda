# Agenda 남은 일

아직 안 끝난 일만 둔다. 끝나면 이 파일에서 지우고 [HISTORY.md](HISTORY.md) 끝에 날짜와 함께 한 줄로 옮긴다.
2026-12-15 까지 한 일과 결정(세션 쿠키 방식, 데모 모드, 로컬 Supabase 왕복 절차 등)은 HISTORY.md 에 있다.
`[ ]` 아직 · `[~]` 일부 완료

마지막 갱신: 2026-12-15

## 코드

- [ ] 회고 질문("이번 주 운동 몇 번 했어?") — M4
- [ ] 시스템 프롬프트·도구 설명에서 "Ted" 빼기. 가입이 열려(2026-12-09) 다른 사용자도 "Ted"로 불린다 (`supabase/functions/_shared/tools.ts`, `chat/index.ts` 의 tool_result 문구)
- [ ] CI 구멍 메우기: `ci.yml` db job 이 `db/10` 과 `chat-session-assert.sql`·`account-deletion-assert.sql` 을 안 돌린다. `check:functions` 와 CI functions job 에 `delete-account` 가 없다(`deno.lock` 도 없음)
- [ ] `planner`·`gcal-sync` cron 이 모든 사용자를 한 번에 차례로 돈다. 사용자가 늘기 전에 묶음 단위로 나누기
- [ ] README 갱신: 가입이 열린 것, `db/00`~`10`, 함수 여섯 개(`delete-account` 포함), 「알려진 한계」의 확인 상태
- [ ] sloplint --render 로 랜딩 다시 검사 (2026-12-03 스킬 설치 때 남긴 일)

## 검토 중

- [ ] BYOK 커넥터(Notion·Slack·Calendar 등 도구를 사용자 AI 키로 호출, MCP 형태). 정할 것: Claude 만 받을지 여러 AI 제공자를 받을지, 첫 커넥터. 분석은 Claude Doc 「Agenda 저장소 심층 분석」(2026-12-15)

## Ted 손이 필요한 것

- [ ] Google Calendar 운영 연결: Cloud OAuth 클라이언트 → Supabase Google 제공자·Manual linking·Redirect URL → secrets `GOOGLE_CLIENT_ID/SECRET` → `db/06`·`db/07` → `gcal-sync` 배포. 그 뒤 실제 Google 읽기·수정 왕복 확인
- [ ] Windows 에서 `pnpm tauri dev`
- [~] 운영 대시보드 반영 확인. 기록에 완료 확인이 없는 것만 적었다:
  - [ ] 회원가입: 가입 켜기·Confirm email·비밀번호 최소 8자·Site URL·Redirect URL(`https://<도메인>/**`)·Confirm signup 템플릿·커스텀 SMTP
  - [ ] 비밀번호 재설정 메일 템플릿(`supabase/templates/recovery.html`, 제목 "Agenda 비밀번호 재설정")
  - [ ] Allow anonymous sign-ins (게스트 참가)
  - [ ] `gcal-sync`·`delete-account` 함수 재배포 (2026-12-03 앱 화면 손보기 이후)
