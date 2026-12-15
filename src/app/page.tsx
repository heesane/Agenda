import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { AccountCta, AccountLink } from "@/components/landing/account-link";
import { Faq, FAQ } from "@/components/landing/faq";
import { GoogleDataNote } from "@/components/landing/google-data-note";
import { GoogleMark } from "@/components/common/google-mark";
import { HeroDemo } from "@/components/landing/hero-demo";
import { Platforms } from "@/components/landing/platforms";
import { SharedTripSample } from "@/components/landing/shared-trip-sample";
import { openGraph, SITE_NAME, SITE_URL } from "@/lib/site";

const TITLE = "나날 · 일정·할 일·습관 플래너";
const DESCRIPTION = "한 줄로 적으면 AI가 일정·할 일·습관 카드로 제안하고, 저장하면 알림을 보내 주는 개인용 앱이에요. 연결한 Google 캘린더 일정도 같이 보고 고칠 수 있어요.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: openGraph("/", TITLE, DESCRIPTION),
};

// 검색엔진·AI 답변이 "무슨 앱이고, 어디서 쓰고, 얼마인지"를 바로 읽게 하는 구조화 데이터. 값은 화면과 FAQ 에 이미 있는 사실만 쓴다
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
      inLanguage: "ko",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web, Windows, macOS",
      // 베타라 지금은 무료 (FAQ "돈이 드나요?")
      offers: { "@type": "Offer", price: 0, priceCurrency: "KRW" },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
};

/*
  로그인 없이 보이는 소개 페이지 (Google OAuth 홈페이지 URL). 로그인한 사람도 본다. 로그인 버튼은 /today 로 가서, 로그인돼 있으면 바로 앱, 아니면 proxy 가 /login 으로 보낸다.
  hallmark: theme ink (deal: manual) · macrostructure 14 narrative-workflow · genre modern-minimal.
  히어로 문구는 Codex(gpt-6.2-sol, high)가 쓴 것. 히어로 오른쪽은 ⌘K 빠른 추가 장면 애니메이션(components/landing/hero-demo). 앱 화면 조각(components/landing/app-bits)으로 그린다.
  사용 사례 카드 넷은 히어로 장면과 겹쳐서 뺐다 (2026-12-02). 그 자리는 "어디서든 써요"(components/landing/platforms)가 아래쪽에 맡는다.
  ink 는 "상태 변화 말고는 움직이지 않기"지만, 이 장면은 앱이 하는 일 자체라 예외로 둔다 (DESIGN.md). 자동 반복.
  미리보기들은 실제 화면 캡처 대신 예시 데이터로 그린 견본이다
  (실제 계정 캡처는 개인 일정이 드러나서). data-slot 으로 표시해 둔다.
  토큰은 globals.css 의 .landing 블록. 문구 기준은 DESIGN.md 와 anti-slop copywriting.
*/

const C = "mx-auto w-full max-w-[1200px] px-5 md:px-8";
const CLOSING = "text-[clamp(20px,2.6vw,24px)] leading-[1.3] font-bold tracking-[-0.02em] text-[var(--ink-ink)]";
const BTN = "inline-flex min-h-11 items-center justify-center rounded-[10px] px-5 text-[15px] font-semibold transition-opacity";

export default function LandingPage() {
  return (
    <div className="landing flex min-h-dvh flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <header className={`${C} flex h-16 items-center justify-between`}>
        <nav aria-label="사이트" className="flex items-center gap-5">
          <span className="text-[17px] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">나날</span>
          {/* 글만 있으면 링크인지 모르니, 화살표로 "다른 페이지로 간다"는 걸 보여 주고 마우스를 올리면 칩 배경과 화살표가 움직인다 */}
          <Link
            href="/downloads"
            className="group -mx-2 hidden min-h-9 items-center gap-1 rounded-lg px-2 text-[14px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--ink-paper-3)] hover:text-[var(--ink-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ink-focus)] focus-visible:outline-none sm:inline-flex"
          >
            데스크톱 앱
            <ArrowUpRight aria-hidden className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none" />
          </Link>
        </nav>
        <AccountLink className={`${BTN} min-h-10 border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] px-4 text-[14px] text-[var(--ink-ink)] hover:bg-[var(--ink-paper-3)]`} />
      </header>

      <main className="flex-1">
        {/* 히어로 */}
        <section className={`${C} grid items-center gap-10 pt-8 pb-16 lg:grid-cols-[1fr_minmax(0,480px)] lg:gap-16 lg:pt-16 lg:pb-24`}>
          <div className="min-w-0">
            <h1 className="text-[clamp(34px,6.2vw,68px)] leading-[1.22] font-bold tracking-[-0.04em] text-[var(--ink-ink)]">
              일정을 말하듯 적으면
              <br />
              캘린더에 바로 들어가요
            </h1>
            <p className="mt-6 max-w-[30rem] text-[17px] leading-[1.6]">
              일정, 할 일, 습관을 한곳에서 관리하고 필요한 때 알림을 받아요.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-4 gap-y-3">
              <AccountCta
                className={`${BTN} bg-[var(--ink-ink)] text-[var(--ink-paper)] hover:opacity-85`}
                signedOut={
                  <Link href="/signup" className={`${BTN} border border-[var(--ink-rule)] text-[var(--ink-ink)] hover:bg-[var(--ink-paper-2)]`}>
                    이메일로 가입하기
                  </Link>
                }
                signedIn={<span className="text-[14px] text-[var(--ink-muted)]">로그인돼 있어요. 바로 오늘 화면으로 가요.</span>}
              />
            </div>
          </div>
          <HeroDemo />
        </section>

        {/* 쓰는 순서 */}
        {/* 흐름은 선 대신 연한 배경 띠로 나눈다 */}
        <section aria-labelledby="flow" className="bg-[var(--ink-paper-2)]">
          <div className={`${C} py-16 md:py-24`}>
            <h2 id="flow" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
              하루를 적고 챙기는 순서
            </h2>
            <ol className="mt-10 divide-y divide-[var(--ink-rule)] border-y border-[var(--ink-rule)]">
              <Step n={1} title="한 줄로 적어요" body="채팅 창이나 빠른 추가에 말하듯 적어요. 컴퓨터에선 ⌘K, 휴대폰에선 오른쪽 아래 + 버튼으로 열어요. 적는 동안 날짜와 시각을 색으로 짚어 줘요.">
                <QuickAddSample />
              </Step>
              <Step n={2} title="카드를 보고 저장해요" body="AI는 종류와 시간을 골라 카드로 보여 주기만 해요. 종류를 바꾸거나 고친 뒤 내가 눌러야 저장해요.">
                <KindSample />
              </Step>
              <Step n={3} title="정한 시각에 알림이 와요" body="일정 전, 마감일 아침, 습관 시각에 휴대폰과 데스크톱으로 알려 줘요. AI가 잡아 주는 준비 알림은 설정에서 정한 방해 금지 시간(처음엔 밤 11시~아침 7시)을 피해요.">
                <NotificationSample />
              </Step>
              <Step n={4} title="오늘 화면에서 체크해요" body="오늘 할 일과 습관을 체크하고, 하루 흐름을 시간 순서로 봐요. 습관은 연속 기록이 쌓여요.">
                <StreakSample />
              </Step>
            </ol>
          </div>
        </section>

        {/* 함께 쓰는 일정 */}
        <section aria-labelledby="shared">
          <div className={`${C} grid gap-10 py-16 md:py-24 lg:grid-cols-[1fr_minmax(0,480px)] lg:items-center lg:gap-16`}>
            <div className="min-w-0">
              <h2 id="shared" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
                여행은 같이 짜요
              </h2>
              <p className="mt-4 max-w-[30rem] text-[17px] leading-[1.6]">기간 일정을 링크로 공유하면, 멤버가 같은 화면에서 세부 일정을 함께 채워요.</p>
              <ul className="mt-8 flex max-w-[30rem] flex-col gap-4">
                <SharedPoint title="링크로 초대해요" body="멤버마다 편집할 수 있는지, 보기만 할지 정해요. 내보낸 뒤엔 링크를 새로 만들 수 있어요." />
                <SharedPoint title="고치는 중이면 잠가요" body="누가 열어 둔 항목은 다른 사람이 못 열어서 서로 덮어쓰지 않아요." />
                <SharedPoint title="바뀌면 바로 보여요" body="새로고침 없이 바뀐 내용과 지금 같이 보는 사람이 나타나요." />
                <SharedPoint title="코스는 AI에게 부탁해요" body="AI는 카드로 제안만 하고, 저장은 누른 사람이 해요." />
              </ul>
            </div>
            <SharedTripSample />
          </div>
        </section>

        {/* 어디서든 써요: 웹·데스크톱 앱·휴대폰. 걸리는 점도 같이 적는다 */}
        <section aria-labelledby="platforms" className="bg-[var(--ink-paper-2)]">
          <div className={`${C} py-16 md:py-24`}>
            <Platforms />
          </div>
        </section>

        {/* Google 데이터: OAuth 심사용으로 접지 않고 펼쳐 둔다 */}
        <section aria-labelledby="google">
          <div className={`${C} py-16 md:py-24`}>
            <GoogleDataNote />
          </div>
        </section>

        {/* 자주 묻는 질문 */}
        <section aria-labelledby="faq" className="bg-[var(--ink-paper-2)]">
          <div className={`${C} grid gap-8 py-16 md:py-24 lg:grid-cols-[minmax(0,320px)_1fr] lg:gap-16`}>
            <h2 id="faq" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
              자주 묻는 질문
            </h2>
            <Faq />
          </div>
        </section>

        {/* 끝 */}
        <section>
          <div className={`${C} flex flex-col items-start gap-5 py-16 md:flex-row md:items-center md:justify-between md:py-20`}>
            <AccountCta
              layout="closing"
              className={`${BTN} bg-[var(--ink-ink)] text-[var(--ink-paper)] hover:opacity-85`}
              signedOut={
                <p className={CLOSING}>
                  처음이면{" "}
                  <Link href="/signup" className="underline decoration-2 underline-offset-[6px] hover:opacity-70">
                    가입
                  </Link>
                  부터, 계정이 있으면 로그인해서 이어서 써요.
                </p>
              }
              signedIn={<p className={CLOSING}>오늘 할 일부터 이어서 봐요.</p>}
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--ink-rule)]">
        <div className={`${C} flex flex-wrap items-center justify-between gap-3 py-6 text-[14px] text-[var(--ink-muted)]`}>
          <span>나날</span>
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

function SharedPoint({ title, body }: { title: string; body: string }) {
  return (
    <li className="border-l-2 border-[var(--ink-rule)] pl-4">
      <p className="text-[16px] font-semibold text-[var(--ink-ink)]">{title}</p>
      <p className="mt-1 text-[15px] leading-[1.6]">{body}</p>
    </li>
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
    <div data-slot="product-preview" className={`${SURFACE} p-4`} aria-label="제안 카드 견본: 할 일 보고서 초안, 마감 12월 5일. 저장 버튼을 눌러야 저장돼요">
      <div className="flex items-center justify-between">
        <KindTag kind="task" />
        <span className="text-[13px] text-[var(--ink-muted)]">종류 바꾸기</span>
      </div>
      <p className="mt-3 text-[17px] font-semibold text-[var(--ink-ink)]">보고서 초안</p>
      <p className="mt-0.5 text-[14px] tabular text-[var(--ink-muted)]">마감 12월 5일 (금)</p>
      {/* 저장은 내가 누른다: 앱 제안 카드처럼 "저장"과 "고치기" 버튼을 보여 준다 (견본이라 눌리지 않는다) */}
      <div className="mt-4 flex items-center gap-2" aria-hidden>
        <span className="inline-flex h-8 items-center rounded-[8px] bg-[var(--ink-ink)] px-3.5 text-[13px] font-semibold text-[var(--ink-paper)]">저장</span>
        <span className="inline-flex h-8 items-center rounded-[8px] border border-[var(--ink-rule)] px-3 text-[13px] text-[var(--ink-ink)]">고치기</span>
      </div>
    </div>
  );
}

function NotificationSample() {
  return (
    <div data-slot="product-preview" className={`${SURFACE} flex items-start gap-3 p-4`} aria-label="알림 견본">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ink-ink)] text-[13px] font-bold text-[var(--ink-paper)]" aria-hidden>
        나
      </span>
      <div className="min-w-0">
        <p className="flex items-baseline justify-between gap-3 text-[13px] text-[var(--ink-muted)]">
          <span>나날</span>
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
