import type { Metadata } from "next";
import Link from "next/link";
import { AccountLink } from "@/components/landing/account-link";
import { GoogleMark } from "@/components/common/google-mark";
import { FlowRow, HabitLine, MonthChip, TaskLine } from "@/components/landing/app-bits";
import { HeroDemo } from "@/components/landing/hero-demo";

export const metadata: Metadata = {
  title: { absolute: "Agenda" },
  description: "한 줄로 적으면 AI가 일정·할 일·습관 카드로 제안하고, 저장하면 알림을 보내 주는 개인용 앱이에요. 연결한 Google 캘린더 일정은 읽기 전용으로 가져와요.",
};

/*
  로그인 없이 보이는 소개 페이지 (Google OAuth 홈페이지 URL). 로그인한 사람도 본다. 로그인 버튼은 /today 로 가서, 로그인돼 있으면 바로 앱, 아니면 proxy 가 /login 으로 보낸다.
  hallmark: theme ink (deal: manual) · macrostructure 14 narrative-workflow · genre modern-minimal.
  히어로 문구는 Codex(gpt-6.2-sol, high)가 쓴 것. 히어로 오른쪽은 ⌘K 빠른 추가 장면 애니메이션(components/landing/hero-demo), 그 아래 사용 사례 카드 넷.
  히어로 장면과 사용 사례 견본은 같은 앱 화면 조각(components/landing/app-bits)으로 그린다.
  ink 는 "상태 변화 말고는 움직이지 않기"지만, 이 장면은 앱이 하는 일 자체라 예외로 둔다 (DESIGN.md). 자동 반복.
  미리보기들은 실제 화면 캡처 대신 예시 데이터로 그린 견본이다
  (실제 계정 캡처는 개인 일정이 드러나서). data-slot 으로 표시해 둔다.
  토큰은 globals.css 의 .landing 블록. 문구 기준은 DESIGN.md 와 anti-slop copywriting.
*/

const C = "mx-auto w-full max-w-[1120px] px-5 md:px-8";
const BTN = "inline-flex min-h-11 items-center justify-center rounded-[10px] px-5 text-[15px] font-semibold transition-opacity";

export default function LandingPage() {
  return (
    <div className="landing flex min-h-dvh flex-col">
      <header className={`${C} flex h-16 items-center justify-between`}>
        <nav aria-label="사이트" className="flex items-center gap-5">
          <span className="text-[17px] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">Agenda</span>
          <Link href="/downloads" className="hidden min-h-11 items-center text-[14px] sm:inline-flex font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-ink)]">
            데스크톱 앱
          </Link>
        </nav>
        <AccountLink className={`${BTN} min-h-10 border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] px-4 text-[14px] text-[var(--ink-ink)] hover:bg-[var(--ink-paper-3)]`} />
      </header>

      <main className="flex-1">
        {/* 히어로 */}
        <section className={`${C} grid items-center gap-10 pt-8 pb-16 lg:min-h-[min(720px,calc(100svh-64px))] lg:grid-cols-[1fr_minmax(0,440px)] lg:gap-14 lg:pb-20`}>
          <div className="min-w-0">
            <h1 className="text-[clamp(34px,6.2vw,60px)] leading-[1.05] font-bold tracking-[-0.04em] text-[var(--ink-ink)]">
              일정을 말하듯 적으면
              <br />
              캘린더에 바로 들어가요
            </h1>
            <p className="mt-6 max-w-[30rem] text-[17px] leading-[1.6]">
              일정, 할 일, 습관을 한곳에서 관리하고 필요한 때 알림을 받아요.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Link href="/today" className={`${BTN} bg-[var(--ink-ink)] text-[var(--ink-paper)] hover:opacity-85`}>
                로그인
              </Link>
              <span className="text-[14px] text-[var(--ink-muted)]">초대받은 계정으로 이용할 수 있어요.</span>
            </div>
          </div>
          <HeroDemo />
        </section>

        {/* 사용 사례 */}
        <section aria-labelledby="cases" className="border-t border-[var(--ink-ink)]">
          <div className={`${C} py-16 md:py-24`}>
            <h2 id="cases" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
              이럴 때 써요
            </h2>
            <ul className="mt-10 grid gap-4 md:grid-cols-2">
              <UseCase title="업무 일정과 내 일정을 한 화면에서" body="Google 캘린더 회의(G 표시) 옆에 내가 적은 일정이 같이 보여요.">
                <WorkAndMineSample />
              </UseCase>
              <UseCase title="작은 습관부터 쌓아요" body="영양제, 스트레칭처럼 작은 것부터 체크하면 연속 기록이 쌓여요.">
                <HabitSample />
              </UseCase>
              <UseCase title="시험 준비를 할 일로 나눠요" body="마감일을 정해 두면 마감일 아침에 알려 줘요.">
                <TaskSample />
              </UseCase>
              <UseCase title="약속과 기념일은 종일 일정으로" body="날짜만 적어도 달력 칸에 바로 들어가요.">
                <MonthSample />
              </UseCase>
            </ul>
          </div>
        </section>

        {/* 쓰는 순서 */}
        <section aria-labelledby="flow" className="border-t border-[var(--ink-ink)]">
          <div className={`${C} py-16 md:py-24`}>
            <h2 id="flow" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
              하루를 적고 챙기는 순서
            </h2>
            <ol className="mt-10 divide-y divide-[var(--ink-rule)] border-y border-[var(--ink-rule)]">
              <Step n={1} title="한 줄로 적어요" body="채팅 창이나 ⌘K 빠른 추가에 말하듯 적어요. 적는 동안 날짜와 시각을 색으로 짚어 줘요.">
                <QuickAddSample />
              </Step>
              <Step n={2} title="카드를 보고 저장해요" body="AI는 종류와 시간을 골라 카드로 보여 주기만 해요. 종류를 바꾸거나 고친 뒤 내가 눌러야 저장해요.">
                <KindSample />
              </Step>
              <Step n={3} title="정한 시각에 알림이 와요" body="일정 전, 마감일 아침, 습관 시각에 휴대폰과 데스크톱으로 알려 줘요. 밤 11시부터 아침 7시까지는 AI가 알림을 잡지 않아요.">
                <NotificationSample />
              </Step>
              <Step n={4} title="오늘 화면에서 체크해요" body="오늘 할 일과 습관을 체크하고, 하루 흐름을 시간 순서로 봐요. 습관은 연속 기록이 쌓여요.">
                <StreakSample />
              </Step>
            </ol>
          </div>
        </section>

        {/* Google 데이터 */}
        <section aria-labelledby="google" className="border-y border-[var(--ink-rule)] bg-[var(--ink-paper-2)]">
          <div className={`${C} grid gap-8 py-16 md:grid-cols-[1fr_minmax(0,600px)] md:gap-14 md:py-20`}>
            <h2 id="google" className="flex items-start gap-3 text-[clamp(22px,3vw,28px)] leading-[1.2] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
              <GoogleMark className="mt-1 size-6" title="Google" />
              <span>Google 캘린더 정보를 쓰는 방법</span>
            </h2>
            <ul className="divide-y divide-[var(--ink-rule)] border-t border-[var(--ink-ink)] text-[16px] leading-[1.6]">
              <li className="py-4">
                <p className="font-semibold text-[var(--ink-ink)]">읽기 권한만 받아요</p>
                <p className="mt-1">
                  <code className="text-[14px]">calendar.readonly</code> 권한으로 기본 캘린더의 지난 1주부터 앞으로 60일까지 일정 제목, 시각, 장소, 설명을 읽어요. Google 캘린더에 쓰거나 고치거나 지우지
                  않아요.
                </p>
              </li>
              <li className="py-4">
                <p className="font-semibold text-[var(--ink-ink)]">이 앱 화면과 알림에만 써요</p>
                <p className="mt-1">가져온 일정은 캘린더와 오늘 화면에 G 표시로 보여 주고, 일정 전 알림을 보낼 때 써요. 다른 곳에 팔거나 넘기지 않고, 광고나 AI 학습에 쓰지 않아요.</p>
              </li>
              <li className="py-4">
                <p className="font-semibold text-[var(--ink-ink)]">설정에서 바로 끊을 수 있어요</p>
                <p className="mt-1">끊기를 누르면 저장된 Google 토큰을 지워요. 5분마다 하던 가져오기도 멈춰요.</p>
              </li>
              <li className="py-4 text-[15px] text-[var(--ink-muted)]">
                자세한 내용은{" "}
                <Link href="/privacy" className="font-semibold text-[var(--ink-ink)] underline underline-offset-4">
                  개인정보처리방침
                </Link>
                에 있어요.
              </li>
            </ul>
          </div>
        </section>

        {/* 끝 */}
        <section className={`${C} flex flex-col items-start gap-5 py-16 md:flex-row md:items-center md:justify-between md:py-20`}>
          <p className="text-[clamp(20px,2.6vw,24px)] leading-[1.3] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">계정이 있으면 로그인해서 이어서 써요.</p>
          <Link href="/today" className={`${BTN} bg-[var(--ink-ink)] text-[var(--ink-paper)] hover:opacity-85`}>
            로그인
          </Link>
        </section>
      </main>

      <footer className="border-t border-[var(--ink-rule)]">
        <div className={`${C} flex flex-wrap items-center justify-between gap-3 py-6 text-[14px] text-[var(--ink-muted)]`}>
          <span>Agenda</span>
          <nav aria-label="바닥글" className="flex gap-5">
            <Link href="/downloads" className="inline-flex min-h-11 items-center hover:text-[var(--ink-ink)]">
              데스크톱 앱
            </Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-[var(--ink-ink)]">
              개인정보처리방침
            </Link>
            <a href="https://github.com/heesane/Agenda" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-[var(--ink-ink)]">
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Step({ n, title, body, children }: { n: number; title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-6 py-10 md:grid-cols-[1fr_minmax(0,440px)] md:items-center md:gap-14">
      <div className="min-w-0">
        <h3 className="text-[20px] leading-[1.3] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">
          <span className="mr-2 tabular text-[var(--ink-muted)]">{n}.</span>
          {title}
        </h3>
        <p className="mt-3 max-w-[28rem] text-[16px] leading-[1.6]">{body}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

function UseCase({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-5 rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] p-5 md:p-6">
      <div>
        <h3 className="text-[20px] leading-[1.3] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">{title}</h3>
        <p className="mt-2 text-[16px] leading-[1.6]">{body}</p>
      </div>
      <div className="mt-auto min-w-0">{children}</div>
    </li>
  );
}

/* ── 견본들 (예시 데이터). 앱 화면의 실제 모양을 따라 그린 것 ───────────────────────────── */

const SURFACE = "rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper)]";

function KindTag({ kind }: { kind: "event" | "task" | "habit" }) {
  const label = { event: "일정", task: "할 일", habit: "습관" }[kind];
  const cls = { event: "bg-event-soft text-event", task: "bg-task-soft text-task", habit: "bg-habit-soft text-habit" }[kind];
  return <span className={`inline-flex h-5 items-center rounded-md px-1.5 text-[12px] font-semibold ${cls}`}>{label}</span>;
}

function QuickAddSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} p-4`} aria-label="빠른 추가 견본">
      <div className="flex items-center gap-2 border-b border-[var(--ink-rule)] pb-3 text-[16px] text-[var(--ink-ink)]">
        <kbd className="rounded border border-[var(--ink-rule)] px-1.5 text-[12px] text-[var(--ink-muted)]">⌘K</kbd>
        <span>
          <mark className="rounded bg-event-soft px-0.5 text-event">금요일</mark> <mark className="rounded bg-event-soft px-0.5 text-event">7시</mark> 저녁 약속
        </span>
      </div>
      <p className="pt-3 text-[14px] text-[var(--ink-muted)]">
        <KindTag kind="event" /> <span className="ml-1 tabular">금 19:00 ~ 20:00</span>
      </p>
    </div>
  );
}

function KindSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} p-4`} aria-label="제안 카드 견본">
      <div className="flex items-center justify-between">
        <KindTag kind="task" />
        <span className="text-[13px] text-[var(--ink-muted)]">종류 바꾸기</span>
      </div>
      <p className="mt-3 text-[17px] font-semibold text-[var(--ink-ink)]">보고서 초안</p>
      <p className="mt-0.5 text-[14px] tabular text-[var(--ink-muted)]">마감 12월 5일 (금)</p>
      <p className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[var(--ink-in-soft)] px-2 py-1 text-[13px] font-semibold text-[var(--ink-in-soft-ink)]">저장했어요</p>
    </div>
  );
}

function NotificationSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} flex items-start gap-3 p-4`} aria-label="알림 견본">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ink-ink)] text-[13px] font-bold text-[var(--ink-paper)]" aria-hidden>
        A
      </span>
      <div className="min-w-0">
        <p className="flex items-baseline justify-between gap-3 text-[13px] text-[var(--ink-muted)]">
          <span>Agenda</span>
          <span className="tabular">14:30</span>
        </p>
        <p className="mt-0.5 text-[15px] text-[var(--ink-ink)]">치과, 30분 뒤 (15:00)</p>
      </div>
    </div>
  );
}

function StreakSample() {
  const rows: { time: string; title: string; dot: string; google?: boolean; done?: boolean }[] = [
    { time: "08:00", title: "영양제", dot: "bg-habit", done: true },
    { time: "10:00", title: "팀 회의", dot: "bg-event", google: true },
    { time: "15:00", title: "치과", dot: "bg-event" },
    { time: "21:00", title: "스트레칭", dot: "bg-habit" },
  ];
  return (
    <div data-slot="product-preview" className={`${SURFACE} p-4`} aria-label="오늘 화면 견본">
      <div className="flex items-center justify-between border-b border-[var(--ink-rule)] pb-3">
        <span className="text-[15px] font-semibold text-[var(--ink-ink)]">영양제</span>
        <span className="text-[13px] tabular text-[var(--ink-muted)]">12일 연속</span>
      </div>
      <ol className="relative mt-3 ml-12 border-l border-[var(--ink-rule)]">
        {rows.map((r) => (
          <li key={r.time} className="relative flex items-center gap-2 py-2 pl-4 text-[15px]">
            <span className="absolute -left-12 w-9 text-right text-[13px] tabular text-[var(--ink-muted)]">{r.time}</span>
            <span className={`absolute -left-[5px] size-[9px] rounded-full ring-2 ring-[var(--ink-paper)] ${r.dot}`} />
            {r.google && <GoogleMark className="size-3.5" />}
            <span className={r.done ? "text-[var(--ink-muted)] line-through" : "text-[var(--ink-ink)]"}>{r.title}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ── 사용 사례 견본. 히어로 장면과 같은 조각(components/landing/app-bits)으로 그린다 ── */

function WorkAndMineSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} px-3 py-2.5`} aria-label="오늘 하루 흐름 견본: Google 캘린더 팀 회의와 내가 적은 치과">
      <div className="ml-12 border-l border-[var(--ink-rule)]" aria-hidden>
        <FlowRow time="13:00" title="팀 회의" kind="event" google end="14:00" />
        <FlowRow time="15:00" title="치과" kind="event" end="16:00" />
      </div>
    </div>
  );
}

function HabitSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} px-3 py-1`} aria-label="습관 견본: 영양제 12일 연속, 스트레칭 5일 연속">
      <div aria-hidden>
        <HabitLine title="영양제" meta="08:00" done streak={12} />
        <HabitLine title="스트레칭" meta="21:00" streak={5} />
      </div>
    </div>
  );
}

function TaskSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} px-3 py-1`} aria-label="할 일 견본: 자격증 1과목 정리 내일까지, 기출 문제 1회 모레까지">
      <div aria-hidden>
        <TaskLine title="자격증 1과목 정리" due="내일까지" />
        <TaskLine title="기출 문제 1회 풀기" due="모레까지" />
      </div>
    </div>
  );
}

function MonthSample() {
  const days = [22, 23, 24, 25, 26, 27, 28];
  return (
    <div data-slot="product-preview" className={`${SURFACE} px-2 pt-1.5 pb-2`} aria-label="월 달력 견본: 25일 칸에 종일 일정 데이트">
      <div aria-hidden>
        <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-[var(--ink-muted)]">
          {["월", "화", "수", "목", "금", "토", "일"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md bg-[var(--ink-rule-2)]">
          {days.map((d) => (
            <div key={d} className="relative h-14 min-w-0 bg-[var(--ink-paper)] px-1 pt-0.5">
              <span className="inline-flex size-[18px] items-center justify-center rounded-full text-[11px] tabular text-[var(--ink-ink-2)]">{d}</span>
              {d === 25 && (
                <div className="absolute inset-x-0.5 bottom-0.5 h-[15px]">
                  <MonthChip title="데이트" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
