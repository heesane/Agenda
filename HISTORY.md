# Agenda 진행 기록 (2026-12-01 ~ 2026-12-15)

킥오프 문서(「개인 AI 할 일·캘린더 앱 킥오프」, 2026-12-01)부터 2026-12-15 까지 한 일과 결정을 남긴 기록이다.
2026-12-15 에 PROGRESS.md 에서 옮겼고, 앞으로 남은 일은 [PROGRESS.md](PROGRESS.md) 에서 관리한다.
이 파일은 더 고치지 않는다. 아래 본문은 옮길 당시 그대로이고, 맨 끝에 그때 기록에서 빠져 있던 작업을 커밋 기준으로 더했다.
`[x]` 완료 · `[~]` 일부 완료 · `[ ]` 옮길 때 남아 있던 일(PROGRESS.md 로 넘김).

원래 마지막 갱신: 2026-12-10

## 0. 초기 설정

- [x] Next.js 16.4.6 (App Router, TypeScript, Tailwind v4, ESLint, `src/`) 생성
- [x] shadcn/ui 초기화 (base-nova, Base UI) + 기본 컴포넌트 추가
- [x] 의존성: supabase-js, @supabase/ssr, TanStack Query, zod, date-fns(-tz), rrule, react-markdown, rehype-sanitize
- [x] Pretendard 폰트 앱 내장 (next/font/local)
- [x] Supabase CLI — 시스템 설치 없이 `npx -y supabase@3.4.0` 으로 씀 (2026-12-01)
- [x] 두 번째 맥(집 맥북 말고)에서 로컬 환경 다시 만듦 (2026-12-02): Docker Desktop 대신 colima(`DOCKER_HOST=unix://$HOME/.colima/default/docker.sock`).
  함수 시크릿은 `supabase/functions/.env`, 로컬 테스트 계정은 `.env.dev-account` (둘 다 gitignore)
- [x] Docker Desktop 실행 후 `supabase start` (2026-12-01, studio·storage 등은 `-x` 로 뺌)
- [x] 2026-12-01 Ted 승인 후 MVP 전체를 커밋 하나로 `heesane/Agenda` main 에 푸시

## 결정 · 문서와 다르게 간 것

- 화면 내용은 브라우저에 붙은 뒤에 그린다(`ClientOnly`). 데이터·현재 시각이 전부 브라우저에서 정해지는 앱이라
  서버 프리렌더에는 내비게이션 셸과 뼈대만 넣는다. Next 16 cacheComponents 가 프리렌더 중 `new Date()` 를 막기 때문.
- Supabase 세션 쿠키는 HttpOnly (2026-12-02 바꿈). 데이터 접근을 전부 Route Handler 로 옮기지 않고 "토큰 중개"로 갔다:
  세션(refresh token 포함)은 서버만 읽는 HttpOnly 쿠키, 브라우저는 `/auth/session` 에서 짧은 access token 만 받아 메모리에 두고
  supabase-js `accessToken` 옵션으로 REST·RPC·함수·Realtime 을 그대로 부른다. XSS 가 나면 어느 쪽이든 같은 출처 요청은 할 수 있으니,
  막아야 할 핵심은 오래 사는 refresh token 이 JS 에 안 보이는 것이고 그건 둘 다 같다. 쿼리를 다 옮기는 건 일이 크고 Realtime 은 어차피 토큰이 필요하다.
- 문서의 "Vercel 에 Edge Functions" 대신 AI·푸시는 문서대로 Supabase Edge Functions 에 두었다. Next 쪽 서버 코드는 auth/callback 하나뿐.
- PWA 서비스 워커: Serwist 대신 `public/sw.js` 를 직접 작성 (푸시·알림 클릭·오프라인 안내만).
  `@serwist/turbopack` 은 Next 16 기본값인 `cacheComponents` 와 같이 쓰는 경로가 아직 따로 있어 MVP 에선 뺐다.
- 로컬 Supabase 왕복에서 찾아 고친 것 (2026-12-01):
  - `supabase/config.toml` 의 `[auth.email] enable_signup = false` 는 가입이 아니라 **이메일 로그인 자체**를 끈다.
    `enabled = true` 로 바꾸고, 가입 차단은 `[auth] enable_signup = false` 에만 맡긴다. 클라우드 대시보드에서도 Email 제공자는 켜 두고 "Allow new users to sign up" 만 끈다.
  - `web-push@4` 는 ESM 이라 default export 가 없다. `deno check` 는 통과했지만 Supabase edge-runtime 에서 send-push 가 부팅하지 못했다 → `import * as webpush`.
  - 로컬 CLI 의 Kong 은 `/functions/v1` 에 `cors` 플러그인을 붙여 `Access-Control-Allow-Origin: *` 를 덧붙인다. 함수 자체 CORS 는
    edge-runtime 을 직접 불러 확인했다(허용 출처만 돌려줌, 남의 출처엔 헤더 없음). 클라우드 배포 뒤 실제 응답 헤더를 한 번 더 본다.
- 설정이 없을 때(Supabase 환경 변수 없음) 앱은 **로컬 데모 모드**로 돈다. 브라우저 localStorage 에
  같은 Repository 인터페이스로 저장하고, AI 는 규칙 기반 mock(`AI_MOCK`)이 답한다. `pnpm dev` 만으로 전체 화면을 볼 수 있다.

## 검증 명령 (전부 통과, 2026-12-01)

`pnpm lint` · `pnpm typecheck` · `pnpm test`(48) · `pnpm build` · `pnpm check:db` · `pnpm check:functions` · `cargo check`(src-tauri) · `pnpm audit`

로컬 Supabase 왕복 절차 (테스트용 값은 커밋하지 않는 임시 폴더에 둔다):

1. `npx -y supabase@3.4.0 start -x studio,imgproxy,vector,logflare,supavisor,storage-api,postgres-meta`
2. `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f db/00…04` 를 차례로, Vault 에 `project_url = http://supabase_kong_agenda:8000`·`cron_secret` 을 넣고 `db/05`
3. 함수 env 파일(`AI_MOCK=1`, `CRON_SECRET`, 테스트용 VAPID 키, `ALLOWED_ORIGINS=http://localhost:3000`)로 `npx -y supabase@3.4.0 functions serve --env-file <파일>`
4. 테스트 계정은 service_role 로 `auth.admin.createUser` (가입이 막혀 있으므로)
5. 앱은 `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=<status 의 anon key>` 를 넣고 `pnpm dev`
6. 끝나면 `npx -y supabase@3.4.0 stop`

## 1. 구조 · 문서

- [x] PROGRESS.md (2026-12-15 에 이 HISTORY.md 로 옮김)
- [x] DESIGN.md (레퍼런스 표, 색·글꼴·간격 토큰)
- [x] README.md 「배포 전 넣을 값」 표
- [x] `.env.example` (빈 값 + 설명), `.env*.local` gitignore

## 2. 공용 도메인 (`supabase/functions/_shared`, 웹·Edge 함께 사용)

- [x] 타입 (items, habit_rules, checkins, reminders, devices, messages, user_settings)
- [x] zod 스키마 (도구 입력, 사용자 입력)
- [x] 시간대 도우미 (Asia/Seoul)
- [x] 습관 반복(RRULE) 전개
- [x] 알림 큐 생성 규칙 (event N분 전, task 마감일 아침, habit 정한 시각)
- [x] 준비 알림 안전장치 (하루 5개, 23~07시 금지, 항목당 2개)
- [x] 한국어 빠른 입력 파서 (mock AI + 빠른 추가 하이라이트)
- [x] Claude 도구 정의 + 시스템 프롬프트
- [x] mock 응답기 (`AI_MOCK=1`)

## 3. DB (`db/`)

- [x] 00-enable-extensions.sql (+ schema_history)
- [x] 01-create-core-tables.sql
- [x] 02-create-reminder-tables.sql
- [x] 03-enable-row-security.sql
- [x] 04-create-vault-functions.sql
- [x] 05-schedule-cron-jobs.sql (로컬 Supabase 에서 두 번 적용, pg_cron 이 매 분 send-push 를 실제로 부르는 것까지 확인)
- [x] db/README.md
- [x] `scripts/db-check.sh` — 로컬 Postgres 17 임시 클러스터에 01~04 를 두 번 적용 + `db/check/rls-assert.sql`(기대와 다르면 예외) 통과

## 4. Edge Functions (`supabase/functions`)

- [x] chat (도구 호출 → 제안 카드, list_items 는 바로 실행)
- [x] planner (48시간 앞 준비 알림, 입력 해시가 같으면 건너뜀)
- [x] send-push (VAPID 웹 푸시, 실패 기록)
- [x] save-key (키 검증 → Vault 저장 / 삭제)
- [x] `supabase/config.toml` (가입 막음, cron 함수는 verify_jwt=false + x-cron-secret)
- [x] Deno 타입 검사 — `pnpm check:functions` (npm 공식 deno 2.9.6) 로 네 함수 모두 통과. Deno 의 "24시간 안 버전 금지" 정책에 맞춰 SDK 1.14.0 · supabase-js 2.119.2 로 고정

## 5. 웹 앱 화면

- [x] 앱 셸 (데스크톱 사이드바 / 모바일 하단 탭, 다크 모드)
- [x] 오늘 (할 일·습관 체크리스트, 연속 기록 링, 다음 일정, AI 가 잡은 알림) + 오른쪽 하루 타임라인(≥1024px), 한 줄 할 일 추가, 되돌리기 토스트
- [x] 캘린더 (주·월, 현재 시각 선, 일정만) — 데스크톱 7일·모바일 3일, 드래그로 15분 단위 이동, 겹치는 일정 나란히, 빈 칸 눌러 새 일정
- [x] 채팅 (하단 입력창, 제안 카드, 한 번 탭으로 확정) — 카드에서 종류 바꾸기·고치기(폼)·취소
- [x] 설정 (Claude 키, 모델, 알림 금지 시간대, 푸시 켜기, Google Calendar)
- [x] ⌘K 빠른 추가 (자연어, 날짜·시간 하이라이트)
- [x] 자체 날짜 선택기 (native date input 안 씀)
- [x] 로그인 (Supabase, 가입 막음)
- [x] 로그인 화면 왼쪽 빠른 추가 장면 (2026-12-02, 2026-12-10 Ted 완료 처리): ⌘K 창에 한글이 조합되며 타이핑되고(랜딩 히어로와 같은 연출, 공용 `src/components/common/typing.tsx`) 장면 네 개를 되풀이 — 일정(지금 한 시간 뒤 칸으로 날아감) · 할 일(목록에 들어가 체크) · 습관(링이 차고 연속 1일) · AI 제안(애매한 문장 → 할 일 카드 → 만들기). 2분 넘게 머물면 멈추고, 안 보이면 쉬고, 동작 줄이기면 첫 장면 끝 모습만. 아래 탭 줄이 지금 장면을 표시
- [x] 로그인 화면 디자인 시안 (2026-12-02, 2026-12-10 Ted 완료 처리): 데스크톱은 두 칸 — 왼쪽에 오늘 날짜와 지금 시각 앞뒤 8시간의 하루 흐름(글자 없는 일정·할 일·습관 블록, 현재 시각 선, 지난 블록은 흐리게), 오른쪽에 시간대 인사와 폼. 모바일은 날짜 한 줄 + 종류 점. 애니메이션: 블록이 차례로 떠오르고, 지금 선이 위에서 현재 시각까지 내려오면서 지나간 블록을 흐리게 하고 습관·할 일에 체크를 그린다. 그 뒤엔 지금 점이 천천히 숨 쉰다. 이 한 바퀴를 10초마다 되풀이하고(탭이 가려져 있으면 쉼), 2분 넘게 머물면 마지막 모습에서 멈춘다 — 브라우저로 10초 간격 11번 되풀이 후 멈춤 확인. 오른쪽은 인사·설명·폼이 시차를 두고 올라온다. 동작 줄이기를 켜면 마지막 모습만 보인다(`globals.css` 의 `login-*`·`.login-motion`). `src/components/auth/login-day-preview.tsx`·`login-greeting.tsx`.

## 6. 데이터 계층

- [x] Repository 인터페이스
- [x] 로컬 데모 저장소 (localStorage)
- [x] Supabase 저장소 + Realtime 구독
- [x] TanStack Query 훅

## 7. 알림

- [x] `public/sw.js` (push, notificationclick, 중복 tag 교체)
- [x] 웹 푸시 구독 → devices 저장
- [x] Tauri 로컬 알림 (Realtime 으로 큐 감시)
- [x] 다른 기기에서 체크하면 알림 지우기

## 8. Google Calendar

- [x] 어댑터 인터페이스 + 가짜 데이터 어댑터
- [x] 실제 API 어댑터 (환경 변수 있을 때만)

## 9. 데스크톱 (Tauri 2)

- [x] `src-tauri/` 생성, notification·autostart 플러그인
- [x] 원격 URL capabilities, 연결 없음 화면
- [x] `cargo check` 통과 (트레이 메뉴, 닫으면 숨기기, 로그인 시 자동 실행, 단일 인스턴스)
- [x] 앱 아이콘 (public/icon.svg → PNG, `tauri icon` 으로 전체 세트)
- [x] `pnpm tauri dev` 로 실제 창 띄워 봄 — 창이 떠서 /today 를 불러옴. 첫 실행 때 디버그 바이너리가 로그인 항목(`~/Library/LaunchAgents/Agenda.plist`)에 등록돼서 지웠고, 자동 실행 등록은 릴리스 빌드에서만 하도록 고침
- [x] GitHub Actions: `ci.yml`(lint·typecheck·test·build·deno check·DB 검사·Win/Mac cargo check), `release.yml`(태그 → tauri-action 으로 .dmg·.msi 초안 릴리스). 2026-12-01 푸시로 `ci.yml` 첫 실행 — web·db·functions·desktop(macOS·Windows) 5개 job 전부 통과(run 46659226618). `actions/*@v4` 가 Node 20 경고를 내는데 Dependabot 이 올려 줄 것

## 10. 보안

- [x] CSP·보안 헤더 (next.config)
- [x] proxy.ts 세션 갱신
- [x] AI 답변은 sanitize 된 마크다운으로만 렌더
- [x] Edge Functions: JWT 에서 user id, CORS 제한
- [x] cron 함수는 x-cron-secret 상수 시간 비교
- [x] Dependabot 설정(npm·cargo·actions), `pnpm audit` 취약점 없음

## 11. 테스트 · 검증

- [x] vitest 설정
- [x] 단위 테스트 48개 통과: 도메인(시간대·반복·파서·스키마·알림·mock 채팅) + 앱(데모 저장소·선택자·제안 적용·Google 매핑·가져오기 중복 방지·입력 도우미)
- [x] `pnpm lint`, `pnpm test`, `pnpm build` 통과
- [x] 로컬 Supabase 왕복 (2026-12-01, 아래 절차). 결과 20개 항목 전부 통과:
  가입 막힘 · 로그인 · RLS(남의 행 안 보임, 남의 항목에 체크 못 붙임, `key_last4` 트리거가 되돌림, 키 함수 호출 거부) ·
  chat(401, AI_MOCK 응답·제안, 대화 저장) · planner(401, 습관 알림 채움, 다시 돌려도 중복 없음) ·
  send-push(401, 기기 없으면 sent, 웹 푸시 실패는 attempts+1·pending) · save-key(틀린 키 거절, 응답에 키 조각 없음) ·
  pg_cron → Vault → pg_net → send-push 자동 호출
- [x] 앱을 로컬 Supabase 에 붙여 브라우저 확인: 로그인 안 하면 /login 으로, 로그인 후 오늘 화면, 습관 체크 → checkins 저장·그날 알림 정리,
  DB 에 직접 넣은 할 일이 새로고침 없이 뜸(Realtime), 채팅 → 제안 카드 만들기 → items·reminders 저장, 카드 상태 applied, 콘솔 에러 없음
- [x] 브라우저로 화면 확인 (데스크톱 1568px: 오늘·캘린더·채팅·설정 / 모바일 500px: 오늘·캘린더). 체크, 연속 기록, ⌘K 하이라이트, 드래그 이동, 제안 카드 저장, 가짜 Google 가져오기까지 직접 눌러 봄

## 11-1. Storybook (2026-12-02)

- [x] Storybook 10.6.10 (`@storybook/nextjs-vite`, addon-docs·a11y). 11.0.0 은 나온 지 하루라 10.x 최신으로 고정
- [x] `.storybook/` — Tailwind v4 는 `@tailwindcss/vite`, `@`·`@shared` 별칭, Pretendard 는 `@font-face` 로 직접 선언
- [x] 앱 Providers 와 같은 데코레이터(서비스 워커만 뺌). Supabase 환경 변수가 없으니 로컬 데모 저장소로 돈다. 툴바에서 라이트·다크 전환(next-themes `forcedTheme`)
- [x] 스토리: 소개(mdx) · 공통(항목 종류·세그먼트·머리말·날짜/시간 입력) · UI(Button·입력 요소·레이아웃) · 오늘(체크·다음 일정 카드·한 줄 추가) · 채팅(제안 카드 5종) · 화면(앱 셸에 오늘·캘린더·목록·채팅·설정, 모바일)
- [x] `pnpm storybook`(6006) · `pnpm build-storybook` → `storybook-static/`(gitignore, eslint 무시)
- [x] 정적 빌드를 브라우저로 확인: 오늘·설정·제안 카드, 다크 캘린더, 콘솔 에러 없음
- [x] `.github/workflows/storybook.yml` — main 푸시(관련 경로) 때 빌드해 GitHub Pages 로 배포. 주소 https://heesane.github.io/Agenda/

## 12. 다음에 할 것 (코드)

- [x] 키 저장 실패 문구를 서버 코드(`bad_request`·`invalid_key`·`verify_failed`)대로 나눔 (2026-12-02, 만료 키를 "유효하지 않아요"로만 보여 줘서 헷갈렸음)
- [x] CSP `connect-src` 에 `https://www.googleapis.com` 추가 (`NEXT_PUBLIC_GOOGLE_CALENDAR=1` 일 때만). 없으면 배포 환경에서 Google 읽기가 막힘
- [x] Google Calendar 5분 자동 읽기 (2026-12-02, Ted: "읽어만 오고 표시만, G 아이콘으로"):
  - 새 함수 `gcal-sync`: cron(5분, `db/06`)과 사용자(연결·지금 가져오기·끊기) 둘 다 받음. Google 호출은 브라우저 → 서버로 옮김 (CSP 에 googleapis 를 열 필요 없음)
  - refresh token 은 `/auth/callback` 서버 라우트가 받아 바로 `gcal-sync` 에 넘김 → Vault. 401·invalid_grant 면 토큰 지우고 `google_error='revoked'`, 403(API 꺼짐 등)은 지우지 않고 `sync_failed`
  - 비교 버그 수정: DB 시각 `…+00:00` 과 Google 변환값 `….000Z` 를 문자열로 비교해 매번 전부 "바뀜" 처리하던 것 → 실제 시각 비교
  - 화면: 캘린더(주·월)·하루 흐름·다음 일정에 G 마크, Google 일정은 눌러도 읽기 전용 보기·드래그 안 됨, AI `update_item` 도 막음
  - 로컬 Supabase 로 확인: 06 두 번 적용, 클라이언트가 Google 열·토큰 함수 못 건드림, 함수 401/400/409/끊기/cron 경로, 화면. **실제 Google 왕복은 아직** (Ted 의 OAuth 설정 뒤)
- [x] Google 일정 수정·삭제 (2026-12-04, Ted: "여기서 바로 수정 가능하게"):
  - scope `calendar.readonly` → `calendar.events`. 예전 토큰은 읽기만 되고, 고치면 `write_scope_missing` → 편집기·드래그에서 "다시 연결"
  - `gcal-sync` 에 `update`·`delete`: Google 지금 값을 읽어 저장된 값과 다르면 쓰지 않고 최신 값으로 맞춘 뒤 충돌로 알림, 쓸 때도 `If-Match`(etag). Google 이 돌려준 값으로 앱 항목을 맞춘다
  - 반복 일정은 펴서 가져온 회차 id 로 쓰므로 그 회차만 바뀐다. 남이 초대한 일정(403)은 "주최자만" 안내
  - 편집기: Google 일정도 폼으로 열고(종류 전환 막음), 지우기는 한 번 더 확인. 주간 보기 드래그 허용
  - 달력 머리 새로고침 버튼: 그 사용자만 `gcal-sync sync` (Google 연결했을 때만 보임)
  - 개인정보처리방침·소개 안내·설정 문구를 쓰기 권한에 맞춤. **실제 Google 왕복은 배포 뒤 확인**

- [x] 세션 쿠키 HttpOnly (2026-12-02, 「결정」의 토큰 중개): `/auth/login`·`/auth/logout`·`/auth/session`·`/auth/google` 라우트,
  브라우저 클라이언트는 `accessToken` 옵션(`lib/supabase/session.ts`). 예전 JS 쿠키는 proxy 가 한 번 HttpOnly 로 다시 씀(`agenda-auth-httponly` 표시).
  /auth/* 는 cross-site Origin·Sec-Fetch-Site 면 403. 로컬에서 로그인·쿠키 플래그·`document.cookie` 빈 것·쓰기·Realtime·로그아웃·소개 페이지 버튼 확인.
  **Google 연결 시작(`/auth/google`)은 로컬에 Google 제공자가 없어 끝까지는 못 봄** (PKCE 쿠키가 HttpOnly 로 남는 것까지만)
- [x] 랜딩 페이지 `/` + 개인정보처리방침 `/privacy` (2026-12-02, Google OAuth 게시 심사용). Search Console 인증 파일 `public/google340a20b3ff8be833.html`
- [x] 랜딩에 hallmark 테마 입히기 (ink, narrative-workflow, 히어로 ⌘K 장면 애니메이션, 히어로 문구 Codex)
- [x] anti-slop·hallmark 스킬 프로젝트 설치 (2026-12-03, `71c5cf4`, Ted 가 직접 설치). 남은 일: sloplint --render 로 다시 검사
- [x] 랜딩 QA (2026-12-02, `fb01d10`): 사용 사례 카드 빼고 공유 일정 견본·어디서든 쓰기(웹·Mac·Windows·휴대폰, 제약까지)·펼친 Google 데이터 안내·FAQ. 초대제 베타 문구, 방해 금지 시간은 설정값, 하루 흐름 높이 꽉 채우기, 로그인 로고 → `/`
- [x] 회원 탈퇴 (2026-12-02, `350f289`, Ted: 공유 일정 주인이면 노란 경고): 설정 → 계정 → 회원 탈퇴, "탈퇴"를 적어야 켜짐.
  `delete-account` 함수(Google 권한 회수 → `db/09` `prepare_account_deletion` → auth 삭제 cascade). Vault 의 Claude 키·Google 토큰 삭제,
  남의 여행에 넣은 세부 일정은 여행 주인에게 넘김. 검사 `db/check/account-deletion-assert.sql`. 운영에 09·함수 배포, Ted 가 운영에서 동작 확인
- [x] 앱 화면 손보기 (2026-12-03, Ted "Fix all five"): Google 끊기도 Google 쪽 권한 회수(`_server/google.ts`, 탈퇴와 같이 씀),
  설정의 개발용 문구(M0 점검·NEXT_PUBLIC·Vault·VAPID) 걷어내기, "알림 금지 시간대" → "방해 금지 시간", 띄어 쓴 조사 붙이기, iPhone 알림 안내 다듬기.
  운영 반영엔 `gcal-sync`·`delete-account` 함수 재배포 필요
- [x] 회원가입 (2026-12-09 Ted: Google 심사 대신 가입을 열고 쓸 사람만 쓰게. 누구나 가입, 인증 메일):
  `/signup` → `/auth/signup`(signUp) → 확인 메일 → `/auth/confirm`(token_hash 로 verifyOtp, 다른 기기에서 열어도 됨) → next(공유 링크면 `/s/…`).
  확인 전 로그인은 `email_not_confirmed` 로 다시 보내기 버튼, 이미 가입한 이메일은 로그인 링크. 메일 템플릿 `supabase/templates/confirmation.html`.
  로컬(Mailpit)에서 가입·쿠키 없이 링크 열기·이미 쓴 링크·확인 전 로그인·다시 보내기·새 계정 /today 확인.
  **운영 반영은 Ted 손**: Supabase 대시보드에서 가입 켜기·Confirm email 켜기·비밀번호 최소 8자·Site URL·Redirect URL(`https://<도메인>/**`)·Confirm signup 템플릿·커스텀 SMTP
- [x] 비밀번호 찾기 (2026-12-09 Ted): 로그인 화면 "비밀번호를 잊었어요" → `/forgot-password` → `/auth/recover`(가입 여부는 안 알려 줌) → 재설정 메일
  → `/auth/confirm?type=recovery`(세션 + 사용자 id 를 담은 `agenda-recovery` 쿠키 15분) → `/reset-password` → `/auth/update-password`(쿠키와 사용자가 같을 때만, 바꾸면 쿠키 삭제).
  로그인만 한 상태로는 비밀번호를 못 바꾼다(403). 메일 템플릿 `supabase/templates/recovery.html`.
  로컬에서 메일 요청·없는 이메일(메일 안 감)·링크·같은 비밀번호 거절·변경·예전 비밀번호 401·새 비밀번호 200·이미 쓴 링크 확인.
  **운영 반영은 Ted 손**: Email Templates → Reset password 에 recovery.html, 제목 "Agenda 비밀번호 재설정"
- [x] 공유 일정 같이 쓰기 손보기 (2026-12-09 Ted):
  - 실시간: 다른 멤버가 고친 게 새로고침해야 보였다. Realtime 채널이 `/auth/session` 토큰을 받기 전에 조인해서 postgres_changes 구독이
    anon 으로 굳었기 때문(`realtime.subscription.claims_role = anon`). 구독 전에 `realtime.setAuth()` 를 기다린다(`supabase-repo.ts`)
  - 참가 화면 멈춤: 처음 온 사람에게 사용 가이드가 0.7초 뒤 떠서 `/today` 로 화면을 옮겼다. `/s/…`·`/shared/…` 에선 안 띄운다.
    참가 뒤 목록 새로고침을 기다리지 않고 바로 넘어가고, 6초 넘게 머물면 "공유 일정 열기" 링크
  - 게스트 참가: 로그인 안 했으면 닉네임만 받아 Supabase 익명 로그인(`/auth/guest`, `user_metadata.name` = 멤버 이름).
    게스트는 `/s/…`·`/shared/…` 만(proxy), 메뉴 없는 틀에 "가입하고 내 캘린더 쓰기", AI 부탁·나가기 숨김
  - 마우스 커서: 같은 `trip:` 채널 Broadcast 로 본문 기준 위치를 주고받아 화살표 + 닉네임. 색은 일정·습관·할 일·지금 색을 사람마다 돌려 씀
  - 로컬에서 두 계정·게스트로 확인(실시간 반영, 처음 참가 0.06초, 게스트 참가·경로 제한, 커서 양방향, 라이트·다크·375px)
  - **운영 반영은 Ted 손**: Supabase 대시보드 Authentication → Sign In / Providers → **Allow anonymous sign-ins** 켜기.
    끄면 닉네임 참가는 "지금은 로그인 없이 참가할 수 없어요"로 막히고 로그인 참가는 그대로
- [x] 기다리는 중 표시 (2026-12-09 Ted: 링크·로그인 뒤 한동안 그대로라 오류 난 줄 알았다): `ui/spinner.tsx`(Spinner·PageSpinner, 움직임 줄이기면 안 돎).
  화면 이동은 위 가운데 "이동 중"(`shell/navigation-spinner.tsx`, 링크 클릭을 캡처 단계에서 보고 150ms 뒤 표시, 10초면 내림), `(app)/loading.tsx`.
  로그인·가입·비밀번호 재설정은 성공하면 다음 화면이 뜰 때까지 버튼에 스피너("로그인하는 중")를 둔다(전엔 먼저 풀려 실패처럼 보였다).
  공유 일정·참가·채팅·설정 불러오기, 설정의 저장·가져오기·탈퇴 버튼도 스피너. 로컬에서 로그인 버튼 상태 기록·이동 중 0.16초 표시 확인
- [x] 캡차 Cloudflare Turnstile (2026-12-10 Ted): `auth/captcha.tsx` 가 로그인·가입·비밀번호 찾기·확인 메일 다시 보내기·게스트 닉네임 폼에 붙는다.
  평소엔 안 보이고 Cloudflare 가 더 확인해야 할 때만 체크 상자가 뜬다. 토큰은 서버 라우트 다섯 개가 Supabase 에 `captchaToken` 으로 넘기고, 실패하면 `captcha_failed`.
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` 가 비면 아무것도 안 한다. CSP 에 `challenges.cloudflare.com`(script·frame). 로컬 Supabase 캡차를 테스트 시크릿으로 켜고 확인:
  토큰 없으면 다섯 라우트 전부 거절, 체크 상자 눌러 로그인 성공, 막힘 키로 오류 문구. Vercel 에 사이트 키를 넣고 운영 배포(2026-12-10), 운영 도메인에서 보이지 않게 토큰을 받는 것 확인. 같은 날 Ted 가 Supabase 캡차를 켰고, 운영에서 토큰 없으면 `captcha_failed`, 진짜 토큰이면 비밀번호 확인까지 가는 것 확인
- [ ] 회고 질문("이번 주 운동 몇 번 했어?") — M4

## 13. Ted 손이 필요한 것 (M0 실기기 확인 등)

- [x] GitHub public repo `Agenda` 만들기 — 2026-12-01 Ted 가 `heesane/Agenda`(public) 생성, 같은 날 MVP 전체를 `main` 에 커밋 하나로 푸시
  (올린 파일 점검: `.env*.local` 없음, 비밀값 없음. `db/check/rls-assert.sql` 의 `sk-ant-test-0000…` 은 가짜 키)
- [x] Supabase 클라우드 프로젝트 + VAPID 시크릿 — 2026-12-02 Ted 가 프로젝트 생성, `db/00`~`05`·Vault 두 값·Edge Functions 시크릿 5개 입력.
  같은 날 함수 4개 배포. 인증 없이 부르면 네 함수 모두 401, 틀린 `x-cron-secret` 도 401.
  CORS: 클라우드는 로컬 Kong 과 달리 `*` 를 덧붙이지 않음 — 남의 출처엔 허용 헤더 없음, `tauri://localhost` 는 그대로 돌려줌
- [x] Vercel 배포 — 2026-12-02 `https://agenda-one-tau-42.vercel.app`. `ALLOWED_ORIGINS` 에 들어가 CORS 허용 확인, 로그인 안 하면 /login 으로 307.
  Tauri `shell/config.js` 주소와 `capabilities/remote.json` 을 이 도메인으로 맞춤 (`*.vercel.app` 전체 허용 → 이 도메인만)
- [x] Ted 계정 만들기 → 배포 앱 로그인 → 설정에서 Claude 키 (2026-12-02, 처음엔 키가 만료돼서 실패)
- [ ] Google Calendar 연결: Cloud OAuth 클라이언트 → Supabase Google 제공자·Manual linking·Redirect URL → secrets `GOOGLE_CLIENT_ID/SECRET` → `db/06` → `gcal-sync` 배포
- [x] iPhone 홈 화면 PWA 테스트 푸시 (2026-12-02 Ted 확인: 홈 화면 PWA 로 푸시 잘 옴)
- [ ] Windows 에서 `pnpm tauri dev`

## 기록에서 빠져 있던 작업 (2026-12-15 에 커밋으로 보충)

옮길 때 PROGRESS.md 에 적혀 있지 않던 작업이다. 날짜와 커밋은 git log 기준이다.

- [x] 2026-12-02 목록 탭 `/lists`: 할 일·습관 전체를 보고 관리, "오늘"에 오늘 하는 날인 습관도 같이 (`af641d0`, `71a7cd2`)
- [x] 2026-12-02 데스크톱 v0.0.2~v0.0.4: 앱 버전 표시와 업데이트, 데스크톱 Google 연결은 기본 브라우저 + `agenda://` (`ff3bc1f`, `650263b`, `c9d9411`). release 워크플로는 수동 실행·플랫폼 선택 (`3a7e9be`)
- [x] 2026-12-02 화면 손보기: 주 보기 빈 칸 끌어 새 일정, 월 보기 더블클릭, Google 일정 바로가기(`db/07` `external_url`), 사이드바 접기, 지금 시각을 분 경계에 맞춰 갱신, 내려받기 안내 창 (`70862d2`, `36f2249`, `f24dd12`, `65472da`, `bcfe9ce`)
- [x] 2026-12-02 공유 일정(여행) 첫 버전: 기간 일정 공유, 멤버 권한, 편집 잠금(`items.version`), 실시간 반영 — `db/08` (`4d01bd5`)
- [x] 2026-12-04 Google 연결 안내: 캘린더 권한을 빼고 동의·취소했을 때 안내, 설정에 연동된 Google 계정 표시 (`6a8347e`, `8713b26`)
- [x] 2026-12-04 주간 보기: 전날 끝난 일정이 다음 날 0시에 쌓이던 문제 수정 (`94ac526`)
- [x] 2026-12-04 처음 온 사람을 위한 코치마크 가이드, 화면을 오가며 직접 해 보는 방식 (`77c662c`, `f4b4924`)
- [x] 2026-12-04 채팅 대화(세션) 관리: 대화 목록·새 대화·이름 바꾸기·지우기 — `db/10`, 검사 `db/check/chat-session-assert.sql` (`5b90e25`)
- [x] 2026-12-04 채팅 제안 카드가 여러 장이면 가로 캐러셀, 마우스로 끌어 넘기기 (`89c549f`, `c5585d2`)
- [x] 2026-12-04 sitemap.xml·robots.txt (`bcf6943`)
- [x] 2026-12-15 검증 다시 돌림: `pnpm test` 90개 통과(3개 파일), `pnpm typecheck` 통과, `pnpm lint` 오류 0·경고 8(전부 `.agents/skills/hallmark/scripts`)
- [x] 2026-12-15 AI 프롬프트에서 "Ted" 빼기: 가입이 열려(2026-12-09) 모든 사용자가 "Ted"로 불리던 것. `_shared/tools.ts` 의 채팅·플래너 시스템 프롬프트와 도구 설명, `chat/index.ts` 의 tool_result 문구를 "사용자"로 바꾸고, 이름을 지어 부르지 말라는 줄을 더했다. 일반 가입은 이름을 받지 않아 이름은 넣지 않았다. 사용자를 가리키던 코드 주석도 같이 고침. **운영 반영은 Ted 손**: `supabase functions deploy chat planner`
- [x] 2026-12-15 앱 이름 Agenda → 나날, 캐릭터 나리 추가: 화면·메타데이터·PWA·Tauri 창/트레이·메일 템플릿·알림 제목의 이름, 새 앱 아이콘(반쯤 뜬 해), `Nari` 컴포넌트(시간대 4 × 상태 6, 한 번 재생 애니메이션)를 채팅·오늘 화면에 붙임. 저장소·패키지·저장 키·`agenda://`·`app.agenda.desktop`·Tauri `productName` 은 기존 사용자와 업데이트가 깨지지 않게 그대로 둠. 이름·캐릭터 후보와 근거는 Claude Doc 「새 이름과 캐릭터 컨셉」
- [x] 2026-12-15 SEO·AEO: `metadataBase`·openGraph·Twitter 카드, OG 이미지(나리가 달력 위 가장자리를 지평선 삼아 떠오르는 그림, 원본 `scripts/og/og.html` → `node scripts/og/render.mjs`), 공개 페이지 canonical, 소개 페이지 JSON-LD(WebApplication·FAQPage, FAQ 글자를 그대로 씀), `/llms.txt`(proxy 예외), 로그인·비밀번호·오프라인 화면 noindex, 홈 제목 "나날 · 일정·할 일·습관 플래너"
- [x] 2026-12-15 데스크톱 v0.0.5: 앱이 nanal.me 를 띄운다(예전 vercel.app 주소도 권한 목록에 남김). 나리 새 얼굴·아이콘(PR 15)은 다음 릴리스에
- [x] 2026-12-15 나리 눈을 "반짝 콩눈"(세로 콩 눈 + 흰 빛 + 볼터치)으로 바꿈. 앱 아이콘(SVG·PNG·Tauri)도 같은 눈으로. 후보 비교는 Ted 가 시안 네 개 중에서 골랐다 밤에 달빛 색으로 바뀌던 것은 빼고, 시간대는 하늘 배경 색으로만 보여 주게 바꿈 (Ted 요청)
- [x] 2026-12-15 nanal.me 운영 반영(Ted): Vercel 도메인 연결과 www 리다이렉트, Supabase Site URL·Redirect URLs(`nanal.me/**`·예전 vercel.app·`localhost:3000`), `ALLOWED_ORIGINS`, 메일 템플릿 두 개 다시 붙여 넣기(제목 나날), `send-push`·`chat`·`planner` 재배포. `NEXT_PUBLIC_SITE_URL` 은 넣지 않음(코드 기본값 nanal.me)
- [x] 2026-12-15 데스크톱 v0.0.5 릴리스: macOS universal·Windows exe/msi 와 `latest.json`(darwin·windows) 을 release 워크플로로 붙임
- [x] 2026-12-15 GitHub 저장소 이름 `heesane/Agenda` → `heesane/Nanal`. 코드 안 저장소 주소(Tauri 업데이트 주소, 다운로드·릴리스 API, 소개·개인정보 링크, 테스트)를 새 이름으로. 옛 주소는 GitHub 가 301 로 넘겨줘서 이미 설치된 앱도 업데이트를 받는다. 위의 옛 기록 속 `heesane/Agenda` 는 그때 이름이라 그대로 둠
- [x] 2026-12-15 소개 페이지 「하루를 적고 챙기는 순서」를 넘기는 카드로 (휴대폰·PC 모두): 단계 칸 네 개, 768px 부터 앞뒤 화살표, 다음 카드 끝 보이기, 1024px 부터 두 칸 카드, 화면에 들어온 카드 견본만 한 번 재생(저절로 넘기지 않음), 움직임 줄이기면 끝난 모습만 (`components/landing/flow-steps.tsx`)
- [x] 2026-12-15 나리 높이를 고정하고, 시간은 하늘 길을 따라 움직이는 작은 해·초승달·별과 구름으로 보여 주게 바꿈 (Ted 승인). 다음은 날씨(맑음·흐림·비·눈) 소품
- [x] 2026-12-15 나리 날씨: 맑음·흐림·비(우산)·눈(목도리). 설정 「나리 › 날씨 보여 주기」(처음엔 꺼짐)를 켜면 브라우저가 대략의 위치(약 10km)로 Open-Meteo 에 지금 날씨를 묻고 30분 저장. CSP `connect-src` 에 api.open-meteo.com, `Permissions-Policy` 를 `geolocation=(self)` 로. 개인정보처리방침에 한 문단 추가
- [x] 2026-12-15 로고 파일 모음 `assets/logo`: 나리만·이름 아래·이름 오른쪽, 이름은 나날·Nanal 두 가지, 밝은/어두운 바탕용 SVG 와 512·1024 투명 PNG. 다시 만드는 스크립트는 `scripts/logo` (Ted 요청)
- [x] 2026-12-16 데스크톱 v0.0.6: 나리 반짝 콩눈 앱 아이콘, 나리 날씨·움직이는 하늘, 저장소 이름 Nanal 반영(업데이트 주소)
- [x] 2026-12-16 Google OAuth 동의 화면을 nanal.me·나날로 고침, Search Console 주소 변경 신청(Ted)
- [x] 2026-12-16 웹 방문 통계. nanal.me·www.nanal.me의 고정 화면만 GTM(GTM-W8LVHQ8N)에서 GA4(G-1PG29SLHQS)로 집계. 자동 페이지 조회·폼 감지·사용자 제공 데이터는 끄고 주소 매개변수와 공유 경로는 제외. 개인정보처리방침에 방문 통계 추가.
- [x] 2026-12-16 나날 홈페이지에 네이버 서치어드바이저 소유 확인 메타 태그 추가
- [x] 2026-12-16 나날에서 만든 일정을 Google Calendar 에도 만든다 (Ted 요청). Google 을 연결했으면 새 일정 창·⌘K 빠른 추가·할 일 줄 입력·채팅 제안 카드로 만든 일정(공유 일정과 그 세부 일정은 빼고)을 `gcal-sync` 의 새 `create` 동작이 primary 캘린더에 넣고, 그 항목을 Google 일정(`source='gcal'`, `external_id`·`external_url`)으로 바꾼다. 그 뒤 고치기·지우기는 기존 update/delete(etag) 길로 간다. Google 이벤트 id 를 항목 id(하이픈 뺀 UUID, base32hex)로 정해 보내서 응답을 잃고 다시 보내도 Google 에 하나만 생기고(409 면 그 일정을 읽어 씀), 그사이 5분 동기화가 같은 일정을 따로 가져왔으면 그 행을 지우고 원래 항목을 바꾼다. 사용자가 고른 알림은 그대로 둔다. Google 쪽만 실패하면 나날에는 저장한 채 경고 토스트를 띄우고, 권한이 모자라거나 끊겼으면 「Google 다시 연결」 버튼을 붙인다. 새 일정 창에 「Google Calendar에도 추가」 스위치(기본 켜짐)를 둬서 공유 일정으로 쓸 일정은 나날에만 남길 수 있다. Google 일정이 된 종일 일정은 공유 일정으로 바꿀 수 없다(기존 제약). DB 변경 없음. 개인정보처리방침·소개 페이지 Google 안내·설정 설명을 "만들기"까지 넓혀 고침. **운영 반영은 Ted 손**: `supabase functions deploy gcal-sync`
