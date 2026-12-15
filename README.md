# 나날 (저장소 이름 Agenda)

앱 이름은 **나날**, 캐릭터는 **나리**다 (2026-12-15 Ted 결정). 저장소·패키지·딥링크(`agenda://`)·앱 식별자는 아직 Agenda 그대로다.

말로 던지면 일정·할 일·습관과 알림까지 정리되는 개인용 앱. Windows·Mac(Tauri 2)과 PWA 가 같은 Next.js 화면을 띄우고,
로그인·DB·실시간 동기화·서버 함수는 Supabase 하나로 해결한다. AI 는 사용자가 설정에 넣은 개인 Claude 키로만 돈다.

남은 일은 [PROGRESS.md](PROGRESS.md), 지난 작업과 결정은 [HISTORY.md](HISTORY.md), 화면 기준은 [DESIGN.md](DESIGN.md), DB 스크립트는 [db/README.md](db/README.md).

## 바로 실행 (설정 없이)

```bash
pnpm install
pnpm dev
```

`http://localhost:3000` 을 열면 **로컬 데모 모드**로 돈다. Supabase 환경 변수가 없으면 데이터는 이 브라우저(localStorage)에만
저장되고, 채팅 AI 는 규칙 기반 응답(`supabase/functions/_shared/chat-core.ts` 의 `mockChat`)이 대신한다.
예시 데이터가 들어 있고, 설정 → 데모 데이터 → 초기화로 처음 상태로 돌릴 수 있다.

```bash
pnpm test        # vitest: 시간대·반복·파서·알림 규칙·mock 채팅·선택자
pnpm lint
pnpm typecheck
pnpm build
./scripts/db-check.sh   # 로컬 Postgres 17 로 db/ 스크립트 문법·멱등성·RLS 검사
```

## 구조

```
src/
  app/                 라우트 (App Router). (app)/today·calendar·chat·settings, login, offline, auth/callback
  components/
    shell/             앱 셸: 데스크톱 사이드바, 모바일 하단 탭, ⌘K
    today/ calendar/ chat/ settings/   화면별 컴포넌트
    items/             항목 편집 다이얼로그, 빠른 추가
    common/            세그먼트, 날짜·시각 입력, 종류 배지
    ui/                shadcn/ui (Base UI)
  lib/
    data/              Repository 인터페이스 + 로컬 데모 / Supabase 구현, TanStack Query 훅, 선택자
    chat/              제안 카드 적용
    push/ tauri/       웹 푸시 구독, 데스크톱 알림
    gcal/              Google Calendar 연결 시작, 데모용 가짜 데이터 (실제 읽기는 gcal-sync 함수)
    supabase/          브라우저·서버·proxy 클라이언트
  proxy.ts             세션 갱신, 로그인 안 했으면 /login
supabase/functions/
  _shared/             웹과 Edge Functions 가 같이 쓰는 도메인 코드 (zod 만 의존)
  _server/             Deno 전용 도우미 (Claude SDK, service_role 클라이언트, CORS)
  chat/ planner/ send-push/ save-key/
db/                    번호 순서 SQL 스크립트 (supabase migration 대신)
src-tauri/             Tauri 2 셸 (트레이, 자동 실행, 로컬 알림, 연결 없음 화면)
public/sw.js           서비스 워커 (웹 푸시, 알림 클릭, 오프라인 안내)
```

## 배포 전 넣을 값

| 이름 | 어디서 얻나 | 넣을 곳 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 대시보드 → Project Settings → API | Vercel 환경 변수, `.env.local` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 같은 곳 (anon / publishable key) | Vercel 환경 변수, `.env.local` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `npx web-push generate-vapid-keys` 의 Public Key | Vercel 환경 변수, `.env.local` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | 위 명령의 Public / Private Key | Supabase secrets (`supabase secrets set`) |
| `VAPID_SUBJECT` | `mailto:` + 연락용 주소 | Supabase secrets |
| `CRON_SECRET` | 임의의 긴 문자열 (`openssl rand -hex 32`) | Supabase secrets + Vault `cron_secret` (db/README.md) |
| `project_url` | `https://<ref>.supabase.co` | Vault (db/README.md) |
| `ALLOWED_ORIGINS` | 배포 주소, 쉼표로 구분 (예: `https://agenda.vercel.app,tauri://localhost,http://tauri.localhost`) | Supabase secrets |
| `NEXT_PUBLIC_GOOGLE_CALENDAR` | Google 읽기를 켤 때 `1` | Vercel 환경 변수 |
| Google OAuth 클라이언트 ID·비밀 | Google Cloud Console → OAuth 클라이언트(웹). 동의 화면은 게시 상태, scope `calendar.readonly`(지금)·`calendar.events`(나중 쓰기용). 리디렉션 URI `https://<ref>.supabase.co/auth/v1/callback` | Supabase 대시보드 → Auth → Providers → Google **그리고** Supabase secrets `GOOGLE_CLIENT_ID`·`GOOGLE_CLIENT_SECRET` (gcal-sync 가 토큰 갱신에 씀) |
| Supabase Auth 설정 | Site URL = 배포 주소, Redirect URLs 에 `https://<배포 주소>/auth/callback`, Manual linking 켜기 | Supabase 대시보드 → Auth |
| Tauri 배포 주소 | Vercel 배포 URL | `src-tauri/shell/config.js`, `src-tauri/capabilities/remote.json` |
| Ted 계정 | Supabase 대시보드 → Auth → Users → Add user (가입은 막혀 있다) | — |
| Claude 키 | Anthropic Console | **어디에도 넣지 않는다.** 앱 설정 화면에서 입력 → Vault |

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` 는 Edge Functions 에 자동으로 들어가므로 따로 넣지 않는다.
service_role 키·VAPID 비밀키·Claude 키는 `NEXT_PUBLIC_` 에도, 커밋에도, 로그에도 두지 않는다.

## 처음 배포 순서

1. Supabase 프로젝트를 만들고 SQL Editor 에서 `db/00` → `db/06` 순서로 실행한다 (05 전에 Vault 값 두 개).
2. `supabase link --project-ref <ref>` 뒤 시크릿을 넣고 함수를 올린다.

   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:... CRON_SECRET=... ALLOWED_ORIGINS=... GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...
   supabase functions deploy chat planner send-push save-key gcal-sync
   ```

3. Vercel 에 GitHub repo 를 연결하고 환경 변수 세 개(`NEXT_PUBLIC_*`)를 넣는다. 웹 푸시는 HTTPS 에서만 된다.
4. Auth → Providers 에서 Email 은 켜 두고 "Allow new users to sign up" 만 끈다. Auth → Users 에서 Ted 계정을 만든다. 앱에 로그인해 설정에서 Claude 키를 넣는다.
5. iPhone: Safari 로 열고 공유 → 홈 화면에 추가 → 그 앱에서 설정 → 이 기기 알림 켜기.
6. 데스크톱: `src-tauri/shell/config.js` 의 주소를 바꾸고 `pnpm tauri build`. 태그를 밀면 Actions 가 `.dmg`·`.msi` 를 만든다.

## 데스크톱 (Tauri 2)

```bash
pnpm tauri dev     # Next 개발 서버(3000)를 띄우고 데스크톱 창을 연다
pnpm tauri build   # 배포 주소를 띄우는 앱을 만든다
```

창을 닫으면 트레이로 숨고, 로그인 시 자동으로 켜진다. 데스크톱은 웹 푸시 대신 알림 큐(Realtime)를 보고 OS 알림을 띄운다.
코드 서명은 하지 않는다 — 첫 실행 때 Mac 은 "열지 않음" 창을 닫고 시스템 설정 → 개인정보 보호 및 보안 → "그래도 열기"(macOS 15 부터 우클릭 → 열기는 안 먹는다), Windows 는 SmartScreen 에서 "실행".

### Google 연결 (데스크톱)

v0.0.4 부터 데스크톱 앱의 "연결하기"는 앱 창이 아니라 사용자 기본 브라우저에서 Google 로그인을 연다(저장된 Google 로그인을 그대로 쓰고, Google 이 웹뷰 로그인을 막는 문제도 피한다).
흐름: 서버 `/auth/google` 이 `skipBrowserRedirect` 로 인증 주소만 만들어 주고(PKCE 쿠키는 앱 창에 HttpOnly 로), 앱이 그 주소를 브라우저로 연다 → Google → Supabase → 웹 `/auth/callback?desktop=1` 이 code 를 바꾸지 않고 `agenda://auth/callback?code=…` 로 앱을 부른다 → 앱(Rust, deep-link)이 메인 창을 `/auth/callback?code=…` 로 보내고, 앱 창의 PKCE 쿠키로 세션을 마무리한다.
Supabase → Authentication → URL Configuration 의 Redirect URLs 에 `https://nanal.me/**` 가 있어야 한다(쿼리에 `desktop=1` 이 붙는다). 예전 데스크톱 앱이 남아 있는 동안은 `https://agenda-one-tau-42.vercel.app/**` 도 둔다.

### 앱 업데이트

설정 화면 맨 아래(로그아웃 밑)에 앱 버전과 최신 버전이 보이고, 새 버전이 있을 때만 "업데이트" 버튼이 켜진다.
`tauri-plugin-updater` 가 `releases/latest/download/latest.json` 을 읽고, `tauri.conf.json` 의 공개 키로 서명을 확인한 파일만 설치한 뒤 다시 시작한다.
v0.0.1 에는 이 기능이 없어서 v0.0.2 는 한 번 직접 받아야 한다.

릴리스 만들기 (Mac, 개인 키는 `~/.tauri/agenda-updater.key`. 저장소에 올리지 않는다. 잃어버리면 이미 설치된 앱은 더 이상 업데이트를 받지 못하니 따로 보관한다):

```bash
TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/agenda-updater.key)" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" \
  pnpm tauri build --target universal-apple-darwin --bundles app,dmg
```

나온 `.dmg`, `Agenda.app.tar.gz`, `.sig` 내용으로 만든 `latest.json`(darwin-aarch64·darwin-x86_64 둘 다 같은 universal 파일)을 GitHub 릴리스에 올린다.

## 알려진 한계

- Supabase 세션 쿠키는 HttpOnly 다. 브라우저는 `/auth/session` 에서 받은 짧은 access token 만 메모리에 두고 쓴다.
  XSS 가 나면 그 토큰(1시간)은 쓸 수 있지만 refresh token 은 못 가져간다 (HISTORY.md 「결정」 참고).
- 오프라인에서는 열리지 않는다 (연결 없음 화면만).
- 로컬 Supabase 로 함수·DB·cron 왕복은 확인했지만(HISTORY.md 11), 실제 Claude 키 호출과 기기 푸시 수신은 아직 확인하지 않았다.
