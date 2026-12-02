# DESIGN.md

Agenda 화면을 만들 때 따르는 기준. anti-slop 스킬은 방향을 정해 주지 않으므로 방향은 이 파일이 정한다.
색과 컴포넌트는 shadcn/ui 기본 테마(base-nova, neutral)에서 시작하고, 아래 토큰만 더한다.

## 화면별 레퍼런스

가져오는 것은 배치·상호작용 패턴이다. 로고·색·일러스트 같은 브랜드 요소는 베끼지 않는다.

| 화면·기능 | 레퍼런스 | 가져온 패턴 | 구현 위치 |
| --- | --- | --- | --- |
| 오늘 | Things 3, Sunsama | 여백 많은 한 줄 체크리스트, 섹션 제목은 작게, 끝낸 것은 접어 둔다 | `src/components/today/today-screen.tsx` |
| 목록 | Things 3 | 할 일은 마감 지남·오늘·앞으로·마감 없음으로 묶고(오늘 하는 날인 습관도 "오늘"에 같이, 체크는 습관 체크), 습관은 반복·시각·연속 기록을 한 줄에. 날짜와 상관없이 전부 보고 고치는 곳 | `src/components/lists/lists-screen.tsx` |
| 하루 타임라인 | Structured | 일정과 습관을 시간축 하나에 세로로 잇고 지금 위치를 표시 | `src/components/today/day-timeline.tsx` |
| 캘린더 | Notion Calendar, Google Calendar | 촘촘한 주간 뷰, 드래그로 시간 변경(15분 단위), 현재 시각 선, 겹치는 일정은 나란히 | `src/components/calendar/week-view.tsx` |
| 빠른 입력 | Todoist, Linear | 자연어 빠른 추가(날짜·시간 하이라이트), ⌘K 로 열기, `/` 로 화면 이동 | `src/components/items/quick-add-dialog.tsx` |
| 습관 | Streaks | 링 안의 체크, 탭 한 번, 연속 기록 숫자 | `src/components/today/streak-check.tsx` |
| AI 채팅 | Claude 앱, ChatGPT | 하단 입력창, 답 아래 실행 가능한 제안 카드 | `src/components/chat/` |

## 토큰

`src/app/globals.css` 의 `:root` / `.dark` 에 있다. Tailwind 에서는 `bg-event`, `text-habit-soft` 처럼 쓴다.

| 토큰 | 라이트 | 다크 | 쓰는 곳 |
| --- | --- | --- | --- |
| `--kind-event` | `oklch(0.56 0.15 255)` 파랑 | `oklch(0.72 0.13 255)` | 일정 점·카드 테두리·캘린더 블록 |
| `--kind-task` | `oklch(0.62 0.13 60)` 호박 | `oklch(0.78 0.12 70)` | 할 일 배지, 마감 하이라이트 |
| `--kind-habit` | `oklch(0.58 0.13 158)` 초록 | `oklch(0.75 0.12 158)` | 습관 링, 진행 막대, 반복 하이라이트 |
| `--kind-*-soft` | 같은 색 아주 옅게 | 같은 색 어둡게 | 배지·카드 바탕 |
| `--now-line` | `oklch(0.63 0.21 25)` 빨강 | `oklch(0.7 0.19 25)` | 현재 시각 선, 오늘 날짜 동그라미, "진행 중" |

나머지(배경·글자·테두리·muted)는 shadcn 기본값 그대로다. 강조색을 새로 늘리지 않는다.

## 글꼴

- Pretendard Variable 을 앱에 넣었다 (`src/fonts/`, OFL). OS 기본 글꼴 차이(WebView2·WKWebView) 때문에 시스템 글꼴에 맡기지 않는다.
- 크기: 12(보조) · 13(섹션 제목) · 14(본문 작게) · 15(목록 본문) · 18~20(화면 머리) · 24~28(페이지 제목).
- 시각·숫자는 `.tabular` (tabular-nums) 로 폭을 맞춘다.
- 시각은 24시간 표기(`15:00`). 날짜는 `12월 1일 (화)`, 가까운 날은 `오늘/내일/모레`.

## 간격·모양

- 4px 격자. 목록 한 줄 최소 높이 48px (손가락으로 누르기 쉬운 크기).
- 페이지 좌우 여백: 모바일 20px, 데스크톱 32px. 본문 최대 폭 672px(`max-w-2xl`).
- 모서리: 입력·버튼 8~10px(`rounded-lg`), 카드 12px(`rounded-xl`), 습관 링·체크는 원.
- 그림자는 거의 쓰지 않는다. 층은 테두리와 옅은 바탕색으로 나눈다.

## 레이아웃

- 데스크톱(≥768px): 왼쪽 224px 사이드바(빠른 추가 ⌘K, 메뉴 5개, 테마 전환). 오늘 화면은 1024px 이상에서 오른쪽에 하루 타임라인.
- 모바일: 하단 탭 5개(오늘·캘린더·목록·채팅·설정) + 오른쪽 아래 떠 있는 추가 버튼(채팅 화면에서는 숨김). iPhone 홈 막대만큼 `env(safe-area-inset-bottom)` 를 띄운다.
- 캘린더: 데스크톱 7일, 모바일 3일. 월 보기는 공통.
- 다크 모드는 처음부터 지원한다 (시스템 → 라이트 → 다크 순환).

## 문구

- 화면 문구는 존댓말 짧게("추가했어요"), AI 답변은 반말(코라 말투가 아니라 일반 비서 반말).
- 과장된 헤드라인, 지어낸 수치, "스마트하게·손쉽게·혁신적인" 같은 빈 수식어를 쓰지 않는다.
- 빈 상태는 사실만: "오늘은 할 일이 없어요".

## 랜딩 페이지

`/` (`src/app/page.tsx`, 히어로 장면 `src/components/landing/hero-demo.tsx`). 로그인 여부와 상관없이 보인다(처음엔 로그인한 사람을 `/today` 로 보냈는데, 그러면 Ted 가 랜딩을 못 봐서 뺐다). 로그인 버튼은 `/today` 로 간다.
Google OAuth 앱 게시 심사가 "로그인 전에 앱 목적을 볼 수 있는 홈페이지"를 요구해서 2026-12-02 에 만들었다.

- **hallmark**: theme `ink` (deal: manual), genre modern-minimal, macrostructure 14 narrative-workflow.
  토큰은 `globals.css` 의 `.landing` 블록(ink 값 그대로, 다크는 dark-mode.md 규칙으로 만든 값). 서체는 Pretendard 하나(ink 도 한 서체 체계라 그대로 맞음).
  ink 의 "들어감(in)" 청록은 앱의 습관 초록으로 바꿨다. 일정·할 일·지금 색은 제품 견본 안에서만 쓴다.
- **예외 하나**: ink 는 상태 변화 말고는 움직이지 않는 테마지만, 히어로의 ⌘K 빠른 추가 장면(타이핑 → Enter → 오늘 캘린더 15:00 칸으로 날아감)은
  앱이 하는 일 자체라 넣었다 (2026-12-02 Ted 아이디어). 장면 두 개: "오늘 오후 3시 치과"(규칙으로 바로 저장 → 오늘 일정표), "12/25일 여자친구와 데이트"(애매해서 AI 카드 → 만들기 → 월 달력).
  끝나면 자동으로 반복한다 (Ted 가 다시 보기 버튼 대신 반복을 골랐다. anti-slop 의 "끝없는 움직임" 항목은 이 결정으로 예외). 화면 밖·탭 숨김이면 멈추고, `prefers-reduced-motion` 이면 끝난 화면만.
- **문구**: 히어로는 Codex(gpt-6.2-sol, high)가 썼다. 나머지는 anti-slop copywriting 기준(엠대시·빈 수식어·지어낸 수치·eyebrow 없음, 해요체 하나).
- **검사(2026-12-02)**: 1280×800 에서 헤드라인·서브·버튼·장면이 한 화면, 1440×900 에서 다음 섹션이 760~900px, 375px 가로 넘침 없음, 라이트·다크.
  스킬 설치(npx)는 자동 승인에서 막혀 GitHub 원문 규칙을 읽어 손으로 적용했다. sloplint 렌더 검사는 아직.
