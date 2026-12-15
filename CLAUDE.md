# 나날 (저장소 Agenda)

말로 던지면 일정·할 일·습관과 알림까지 정리되는 개인용 앱. 웹(Next.js, Vercel)·PWA·데스크톱(Tauri 2)이 같은 화면을 쓰고,
로그인·DB·실시간·서버 함수는 Supabase 하나로 해결한다. AI 는 사용자가 설정에 넣은 개인 Claude 키(BYOK)로만 돈다.

- 남은 일: `PROGRESS.md` (작업할 때마다 갱신, 끝난 일은 `HISTORY.md` 끝으로 옮긴다) · 지난 작업과 결정: `HISTORY.md`
- 앱 이름은 나날, 캐릭터는 나리(`src/components/nari`). 내부 이름(저장소·패키지·`agenda:` 저장 키·`agenda://`·`app.agenda.desktop`)은 일부러 그대로 둔다
- 화면 기준: `DESIGN.md` · 배포 값과 순서: `README.md` · DB 스크립트: `db/README.md`
- Next.js 16.5 는 학습 데이터와 API 가 다르다. Next 코드를 쓰기 전에 `node_modules/next/dist/docs/` 를 읽는다 (`AGENTS.md`)

## 구조

- `src/app` 라우트, `src/components` 화면별 컴포넌트, `src/lib/data` Repository 인터페이스(로컬 데모·Supabase 두 구현)
- `src/app/auth/*` 와 `src/proxy.ts` 만 Next 서버 코드다. 세션은 HttpOnly 쿠키, 브라우저는 `/auth/session` 의 짧은 access token 만 쓴다
- `supabase/functions/_shared` 웹·Edge 공용 도메인 코드(zod 만 의존, 웹에서는 `@shared`), `_server` Deno 전용 도우미
- Edge Functions: `chat` `planner` `send-push` `save-key` `gcal-sync` `delete-account`. Claude·Google 호출은 여기서만 한다
- `db/NN-*.sql` 번호 순 SQL (supabase migration 안 씀). 운영 반영은 Ted 가 SQL Editor 와 `supabase functions deploy` 로 직접 한다
- `src-tauri/` 데스크톱 셸. 배포 주소는 `src-tauri/shell/config.js`

## 규칙

- 문서·주석·커밋 메시지는 한국어로 쓴다
- AI 쓰기 도구는 저장하지 않고 제안 카드로만 돌려준다. 사용자가 카드를 눌러야 저장된다
- 도구 입력 스키마는 `_shared/schemas.ts` 의 zod 하나에서 만든다
- 사용자 키·토큰은 Vault 에만 두고 `service_role` 전용 RPC 로 꺼낸다. 응답·로그·`NEXT_PUBLIC_*`·커밋에 남기지 않는다
- DB 스크립트는 두 번 돌려도 같은 결과여야 한다. 바꿀 때는 새 번호 파일을 더하고 `db/check/` 단언을 맞춘다
- Supabase 환경 변수가 없어도 `pnpm dev`·`pnpm build` 가 돌아야 한다 (로컬 데모 모드)

## 검증

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm check:functions   # Deno 타입 검사 (npx deno)
pnpm check:db          # 로컬 Postgres 17 로 db/ 멱등성·RLS 검사
```

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, always on: `antislop`: `.claude/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.claude/skills/antislop-ui/SKILL.md`
- Copy & text: `antislop-copywriting`: `.claude/skills/antislop-copywriting/SKILL.md`
- People: `antislop-human`: `.claude/skills/antislop-human/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.claude/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.claude/skills/antislop-code/SKILL.md`
- Pixel clone or measured design spec: `antislop-pixel`: `.claude/skills/antislop-pixel/SKILL.md`
Before starting, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
