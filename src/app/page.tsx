import type { Metadata } from "next";
import Link from "next/link";
import { GoogleMark } from "@/components/common/google-mark";

export const metadata: Metadata = {
  title: { absolute: "Agenda — 말로 정리하는 할 일·습관·일정" },
  description: "말로 던지면 일정·할 일·습관과 알림까지 정리되는 개인용 앱. Google Calendar 일정을 읽어 와 같이 보여 줍니다.",
};

// 로그인 없이 보이는 소개 페이지 (Google OAuth 홈페이지 URL). 로그인한 사람은 proxy 가 /today 로 보낸다.
// 문구 기준(DESIGN.md): 과장·지어낸 수치·빈 수식어 없이 하는 일만 적는다.
export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 md:px-8">
        <span className="text-[17px] font-semibold tracking-tight">Agenda</span>
        <Link href="/login" className="rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors hover:bg-muted">
          로그인
        </Link>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-5xl items-center gap-12 px-5 pt-10 pb-20 md:grid-cols-[1fr_380px] md:px-8 md:pt-20">
          <div>
            <h1 className="text-[32px] leading-tight font-semibold tracking-tight md:text-[44px]">
              말로 던지면
              <br />
              하루가 정리돼요
            </h1>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-muted-foreground">
              “내일 3시 치과”, “영양제 아침 저녁”처럼 적으면 일정·할 일·습관으로 나눠 제안하고, 확인을 누르면 알림까지 잡아 줘요. Google Calendar 에 있는 일정도
              같은 화면에 보여요.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/login" className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90">
                로그인
              </Link>
              <span className="text-sm text-muted-foreground">개인용 앱이라 초대된 계정만 쓸 수 있어요.</span>
            </div>
          </div>
          <DayPreview />
        </section>

        <section className="border-t bg-muted/40">
          <div className="mx-auto grid w-full max-w-5xl gap-x-10 gap-y-10 px-5 py-16 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
            <Feature title="말로 추가" body="채팅이나 ⌘K 에 한 줄로 적으면 AI 가 종류와 시간을 골라 제안 카드로 보여 줘요. 저장은 내가 누를 때만." />
            <Feature title="오늘 한 화면" body="오늘 할 일·습관 체크와 하루 흐름을 한곳에서 봐요. 습관은 연속 기록이 쌓여요." />
            <Feature title="알림" body="일정 전, 마감일 아침, 습관 시각에 휴대폰·데스크톱으로 알려 줘요. 밤 시간대엔 AI 알림을 잡지 않아요." />
            <Feature title="Google Calendar 같이 보기" body="연결하면 Google 일정을 5분마다 읽어 와 G 표시와 함께 보여 줘요." />
          </div>
        </section>

        <section className="mx-auto w-full max-w-3xl px-5 py-16 md:px-8">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <GoogleMark className="size-5" title="Google" /> Google 계정 정보를 어떻게 쓰나요
          </h2>
          <ul className="mt-5 flex flex-col gap-3 text-[15px] leading-relaxed">
            <li>
              <b className="font-medium">읽기 권한만 받아요.</b> <code className="text-sm">calendar.readonly</code> 로 기본 캘린더의 지난 1주 ~ 앞으로 60일
              일정(제목·시각·장소·설명)을 읽어요. Google 캘린더에 쓰거나 고치거나 지우지 않아요.
            </li>
            <li>
              <b className="font-medium">이 앱 안에서만 써요.</b> 읽어 온 일정은 내 캘린더 화면에 보여 주고 일정 전 알림을 보내는 데만 써요. 팔거나 넘기지 않고, 광고나 AI 학습에
              쓰지 않아요.
            </li>
            <li>
              <b className="font-medium">언제든 끊을 수 있어요.</b> 설정 → Google Calendar → 끊기를 누르면 저장된 Google 토큰을 바로 지워요.
            </li>
          </ul>
          <p className="mt-5 text-sm text-muted-foreground">
            자세한 내용은{" "}
            <Link href="/privacy" className="underline underline-offset-2">
              개인정보처리방침
            </Link>
            에 있어요.
          </p>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted-foreground md:px-8">
          <span>Agenda</span>
          <nav className="flex gap-5">
            <Link href="/privacy" className="hover:text-foreground">
              개인정보처리방침
            </Link>
            <a href="https://github.com/heesane/Agenda" target="_blank" rel="noreferrer" className="hover:text-foreground">
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

/** 하루 흐름 미리보기. 실제 앱의 타임라인 모양을 정적으로 그린 것 (예시 데이터) */
function DayPreview() {
  const rows: { time: string; title: string; kind: "event" | "habit" | "task"; google?: boolean; done?: boolean }[] = [
    { time: "08:00", title: "영양제", kind: "habit", done: true },
    { time: "10:00", title: "팀 회의", kind: "event", google: true },
    { time: "15:00", title: "치과", kind: "event" },
    { time: "18:00", title: "보고서 초안 마감", kind: "task" },
    { time: "21:00", title: "스트레칭", kind: "habit" },
  ];
  const dot = { event: "bg-event", habit: "bg-habit", task: "bg-task" } as const;
  return (
    <div aria-label="오늘 화면 예시" className="rounded-xl border bg-background p-5">
      <p className="text-[13px] font-semibold text-muted-foreground">오늘 · 하루 흐름</p>
      <ol className="relative mt-4 ml-[3.25rem] border-l">
        {rows.map((r) => (
          <li key={r.time} className="relative flex items-center gap-2 py-2.5 pl-4">
            <span className="absolute -left-[3.25rem] w-10 text-right text-xs text-muted-foreground tabular">{r.time}</span>
            <span className={`absolute -left-[5px] size-[9px] rounded-full border-2 border-background ${dot[r.kind]}`} />
            {r.google && <GoogleMark className="size-3" />}
            <span className={r.done ? "text-sm text-muted-foreground line-through" : "text-sm"}>{r.title}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-lg bg-muted/60 px-3 py-2.5 text-[13px]">
        <span className="text-muted-foreground">“금요일 7시 저녁 약속”</span>
        <div className="mt-2 flex items-center justify-between rounded-md border bg-background px-2.5 py-1.5">
          <span>
            <span className="mr-1.5 rounded bg-event-soft px-1 text-[11px] font-medium text-event">일정</span>저녁 약속 · 금 19:00
          </span>
          <span className="text-xs font-medium">만들기</span>
        </div>
      </div>
    </div>
  );
}
