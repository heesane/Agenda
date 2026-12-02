---
target: / 랜딩 AI slop
total_score: 21
max_score: 32
na_heuristics: 7,9
p0_count: 0
p1_count: 2
timestamp: 2026-12-02T13-33-34Z
slug: src-app-page-tsx
---
Method: dual-agent (A: design review · B: detector)

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | |
| 2 | Match System / Real World | 3 | 모바일에서도 ⌘K 기준 문구 |
| 3 | User Control and Freedom | 2 | 자동 반복 히어로 장면에 멈춤 없음 |
| 4 | Consistency and Standards | 2 | 로그인 상태 문구 불일치, 방해 금지 설명 불일치 |
| 5 | Error Prevention | 3 | |
| 6 | Recognition Rather Than Recall | 3 | |
| 7 | Flexibility and Efficiency | n/a | 랜딩 |
| 8 | Aesthetic and Minimalist Design | 2 | 같은 예시 3회 반복, 4개 리듬 반복 |
| 9 | Error Recovery | n/a | 랜딩에 오류 흐름 없음 |
| 10 | Help and Documentation | 3 | FAQ 정직 |
| Total | | 21/32 | Good(66%, Acceptable 경계) |

## Specificity
시각 언어는 제품 고유(실제 파서 하이라이트, 앱 조각 견본, ink 테마). 섹션 짜임은 SaaS 공식(히어로→사례 2x2→4단계→특징→FAQ→CTA). 감지기: side-tab 1건(app-bits.tsx:142 MonthChip) — 오탐, 실제 캘린더 칩 모양.

## Priority Issues
- P1 로그인 상태 불일치: 헤더는 AccountLink(들어가기/로그아웃), 히어로 page.tsx:62 와 끝 :152-154 는 고정 "로그인".
- P1 초대제 막다른 길: page.tsx:64 "초대받은 계정으로 이용할 수 있어요" 뒤 행동 없음.
- P2 사실 불일치: Step 3 page.tsx:110 "밤 11시~아침 7시" 고정처럼 서술 vs FAQ "설정한 방해 금지 시간". 실제는 설정값(기본 23:00–07:00).
- P2 반복: 영양제·치과·자격증·데이트가 히어로·사례·단계에 반복. 사례 섹션이 히어로 재방송.
- P2 Step 2 견본(:251)이 "저장했어요"만, 본문 "내가 눌러야 저장" 장면 없음.
- P3 모바일: ⌘K 문구만, 모바일 추가 버튼 언급 없음.

## Copy slop
"일정, 할 일, 습관을 한곳에서 관리하고 필요한 때 알림을 받아요"(:58) 3개 나열+한곳에서 관리. "이럴 때 써요". AI는/AI 는 띄어쓰기 혼용. 모든 문장이 같은 길이의 ~요.

## Questions
- 초대제 베타라면 이 페이지는 누구를 설득하나?
- "AI는 제안만, 저장은 내가"가 왜 헤드라인이 아니라 Step 2에 묻혀 있나?
