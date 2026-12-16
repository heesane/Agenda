# 나날 남은 일

아직 안 끝난 일만 둔다. 끝나면 이 파일에서 지우고 [HISTORY.md](HISTORY.md) 끝에 날짜와 함께 한 줄로 옮긴다.
2026-12-15 까지 한 일과 결정(세션 쿠키 방식, 데모 모드, 로컬 Supabase 왕복 절차 등)은 HISTORY.md 에 있다.
`[ ]` 아직 · `[~]` 일부 완료

마지막 갱신: 2026-12-15

## 코드

- [ ] 회고 질문("이번 주 운동 몇 번 했어?") — M4
- [ ] CI 구멍 메우기: `ci.yml` db job 이 `db/10` 과 `chat-session-assert.sql`·`account-deletion-assert.sql` 을 안 돌린다. `check:functions` 와 CI functions job 에 `delete-account` 가 없다(`deno.lock` 도 없음)
- [ ] `planner`·`gcal-sync` cron 이 모든 사용자를 한 번에 차례로 돈다. 사용자가 늘기 전에 묶음 단위로 나누기
- [ ] README 갱신: 가입이 열린 것, `db/00`~`10`, 함수 여섯 개(`delete-account` 포함), 「알려진 한계」의 확인 상태
- [ ] sloplint --render 로 랜딩 다시 검사 (2026-12-03 스킬 설치 때 남긴 일)

- [ ] 나리 더 붙이기: 습관 연속 기록 7일마다 `done`, AI 제안 카드가 올 때 `surprised`, 첫 온보딩 화면, 알림 문구를 나리 말투로 (`send-push`·`planner`)
- [ ] 영어 이름 정하기. 정하면 Tauri `productName`(지금 "Agenda", 설치 파일·mac 앱 이름이 됨)과 릴리스 파일 이름 테스트(`tests/app.test.ts`)를 같이 바꾼다

- [ ] 데스크톱 나리(데스크톱 펫): 데스크톱 앱 설치 후 설정에서 켜면 나리가 바탕화면 위에 떠 있고, 누르면 빠른 추가가 열려 새 일정을 넣는다. 설정 켜기·끄기, 위치 기억, 투명 창(Tauri 2 always-on-top) 필요 (2026-12-15 Ted 요청)
- [ ] 업데이트 내역 창: 앱을 열었을 때 새 버전이 있거나 막 업데이트됐으면 바뀐 내용을 모달로 보여 준다. 릴리스 노트 출처(GitHub Release 본문)와 "이 버전은 봤음" 기억 로직 (2026-12-15 Ted 요청)
- [ ] 없는 주소를 로그인으로 보내지 말고 진짜 404 로 (SEO). proxy 가 앱 경로 목록을 알아야 해서 따로 한다

## 검토 중

- [ ] BYOK 커넥터(Notion·Slack·Calendar 등 도구를 사용자 AI 키로 호출, MCP 형태). 정할 것: Claude 만 받을지 여러 AI 제공자를 받을지, 첫 커넥터. 분석은 Claude Doc 「Agenda 저장소 심층 분석」(2026-12-15)

## Ted 손이 필요한 것

- [ ] 저장소 이름 변경(2026-12-15 `heesane/Agenda` → `heesane/Nanal`) 뒤처리: Vercel Git 연결이 새 이름으로 이어졌는지 이 PR 의 프리뷰 배포로 확인, Claude Remote Control·프로젝트 설정의 폴더(`~/Agenda` → `~/Nanal`)·저장소 다시 지정. 옛 주소는 GitHub 가 넘겨주니 설치된 앱 업데이트는 그대로 된다. `Agenda` 이름으로 새 저장소를 만들면 그 넘겨주기가 끊기니 만들지 않는다

- [ ] Google Calendar 운영 연결: Cloud OAuth 클라이언트 → Supabase Google 제공자·Manual linking·Redirect URL → secrets `GOOGLE_CLIENT_ID/SECRET` → `db/06`·`db/07` → `gcal-sync` 배포. 그 뒤 실제 Google 읽기·수정 왕복 확인
- [ ] Windows 에서 `pnpm tauri dev`
- [ ] 도메인 nanal.me 로 옮기기 (2026-12-15 구입, 코드는 PR 14 에서 바꿈). **Ted 손**, 이 순서로:
  1. Vercel → 프로젝트 → Domains: `nanal.me` 추가해 Production 으로, `www.nanal.me` 는 `nanal.me` 로 308 리다이렉트. DNS 는 apex `A @ 76.76.21.21`, `www` CNAME `cname.vercel-dns.com`. `agenda-one-tau-42.vercel.app` 은 리다이렉트 걸지 말고 그대로 둔다(설치된 데스크톱 앱이 이 주소를 띄우고, 리다이렉트되면 nanal.me 에 플러그인 권한이 없는 옛 앱은 알림·업데이트가 끊긴다). 환경 변수 `NEXT_PUBLIC_SITE_URL` 을 넣어 뒀다면 `https://nanal.me` 로
  2. Supabase secrets `ALLOWED_ORIGINS` 에 `https://nanal.me` 더하기(예전 주소는 남김) → Edge Functions 다시 배포할 필요는 없다(환경 변수만 읽음)
  3. Supabase → Auth → URL Configuration: Site URL `https://nanal.me`, Redirect URLs 에 `https://nanal.me/**` 더하기(예전 주소는 남김). 메일 템플릿 두 개(`supabase/templates/*.html`)를 다시 붙여 넣기
  4. Google Cloud → OAuth 동의 화면: 승인된 도메인에 `nanal.me`, 홈페이지 `https://nanal.me`, 개인정보처리방침 `https://nanal.me/privacy`. 승인된 도메인은 Search Console 소유 확인이 먼저다. 리디렉션 URI 는 Supabase 콜백이라 그대로
  5. ~~데스크톱 새 버전 릴리스~~ v0.0.5 로 냄(2026-12-15). 대부분 업데이트한 뒤에 예전 주소를 리다이렉트할지 정한다
  6. Search Console 에 `nanal.me` 속성 추가(도메인 속성, DNS TXT) 후 사이트맵 제출. 네이버 서치어드바이저 등록(HTML 태그 값을 알려 주면 `layout.tsx` 의 `verification.other["naver-site-verification"]` 에 넣는다) 후 사이트맵 제출
- [~] 운영 대시보드 반영 확인. 기록에 완료 확인이 없는 것만 적었다:
  - [ ] 회원가입: 가입 켜기·Confirm email·비밀번호 최소 8자·Site URL·Redirect URL(`https://<도메인>/**`)·Confirm signup 템플릿·커스텀 SMTP
  - [ ] 비밀번호 재설정 메일 템플릿(`supabase/templates/recovery.html`, 제목 "나날 비밀번호 재설정")
- [ ] 이름 바꾸기(나날) 운영 반영: Supabase 대시보드 Auth 메일 제목·본문 두 개(`supabase/templates/*.html`, 제목 "나날 가입 확인"·"나날 비밀번호 재설정")를 붙여 넣기 → `supabase functions deploy send-push`(알림 제목) → Google Cloud OAuth 동의 화면 앱 이름·로고를 나날로(로고는 `assets/logo/png/nari-icon-512.png`, 홈페이지 이름과 맞춰야 검수에 걸리지 않는다) → 데스크톱 새 버전 릴리스(창 제목·트레이·아이콘). 원하면 GitHub 저장소 이름·Vercel 프로젝트 이름·도메인도 (바꾸면 `src/lib/site.ts`·`src-tauri`·메일 템플릿의 주소를 같이 고친다)
  - [ ] Allow anonymous sign-ins (게스트 참가)
  - [ ] `gcal-sync`·`delete-account` 함수 재배포 (2026-12-03 앱 화면 손보기 이후)
  - [ ] `chat`·`planner` 함수 재배포 (2026-12-15 프롬프트에서 "Ted" 뺌)
