# DESIGN.md

Agenda 화면을 만들 때 따르는 기준. anti-slop 스킬은 방향을 정해 주지 않으므로 방향은 이 파일이 정한다.
색과 컴포넌트는 shadcn/ui 기본 테마(base-nova, neutral)에서 시작하고, 아래 토큰만 더한다.

## 화면별 레퍼런스

가져오는 것은 배치·상호작용 패턴이다. 로고·색·일러스트 같은 브랜드 요소는 베끼지 않는다.

| 화면·기능 | 레퍼런스 | 가져온 패턴 | 구현 위치 |
| --- | --- | --- | --- |
| 오늘 | Things 3, Sunsama | 여백 많은 한 줄 체크리스트, 섹션 제목은 작게, 끝낸 것은 접어 둔다 | `src/components/today/today-screen.tsx` |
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

- 데스크톱(≥768px): 왼쪽 224px 사이드바(빠른 추가 ⌘K, 메뉴 4개, 테마 전환). 오늘 화면은 1024px 이상에서 오른쪽에 하루 타임라인.
- 모바일: 하단 탭 4개 + 오른쪽 아래 떠 있는 추가 버튼(채팅 화면에서는 숨김). iPhone 홈 막대만큼 `env(safe-area-inset-bottom)` 를 띄운다.
- 캘린더: 데스크톱 7일, 모바일 3일. 월 보기는 공통.
- 다크 모드는 처음부터 지원한다 (시스템 → 라이트 → 다크 순환).

## 문구

- 화면 문구는 존댓말 짧게("추가했어요"), AI 답변은 반말(코라 말투가 아니라 일반 비서 반말).
- 과장된 헤드라인, 지어낸 수치, "스마트하게·손쉽게·혁신적인" 같은 빈 수식어를 쓰지 않는다.
- 빈 상태는 사실만: "오늘은 할 일이 없어요".

## hallmark 테마

랜딩 페이지(`/welcome`, Vercel 에 올리는 소개 페이지)는 아직 만들지 않았다. 만들 때 hallmark 로 테마를 고르고 여기에 적는다.
