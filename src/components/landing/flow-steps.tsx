"use client";
// 소개 페이지 "하루를 적고 챙기는 순서" 네 단계. 화면 폭과 상관없이 옆으로 넘기는 카드다 (2026-12-15 Ted: PC 도 같은 방식).
// - 위의 단계 칸을 누르거나, 밀거나(휴대폰·트랙패드), 넓은 화면에선 앞뒤 화살표로 넘긴다. 다음 카드 끝이 살짝 보인다
// - 1024px 아래는 견본 위·설명 아래 한 칸, 그 위로는 설명 왼쪽·견본 오른쪽 두 칸 카드. 단계 칸 이름도 1024px 부터 제목 그대로
// - 저절로 넘어가지 않는다 (읽는 중에 내용이 사라지면 안 돼서)
// - 카드가 화면에 들어오면 그 견본만 한 번 움직인다: 타이핑 → 하이라이트, 저장 누르기 → 저장됨, 알림 내려오기, 체크 → 연속 기록 +1.
//   같은 카드로 돌아오면 다시 한 번. 반복 재생은 없다
// - prefers-reduced-motion 이면 움직이지 않고 끝난 모습만, 넘길 때도 바로 이동한다
// - 서버 렌더와 JS 전에는 끝난 모습이 보인다
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleMark } from "@/components/common/google-mark";
import { Highlighted, isAbort, sleep, typingFrames } from "@/components/common/typing";
import { Ring } from "./app-bits";

interface StepDef {
  /** 휴대폰 단계 칸에 쓰는 짧은 이름 */
  tab: string;
  title: string;
  body: string;
  Sample: (props: { play: number }) => React.ReactNode;
}

const STEPS: StepDef[] = [
  {
    tab: "적기",
    title: "한 줄로 적어요",
    body: "채팅 창이나 빠른 추가에 말하듯 적어요. 컴퓨터에선 ⌘K, 휴대폰에선 오른쪽 아래 + 버튼으로 열어요. 적는 동안 날짜와 시각을 색으로 짚어 줘요.",
    Sample: QuickAddSample,
  },
  {
    tab: "저장",
    title: "카드를 보고 저장해요",
    body: "AI는 종류와 시간을 골라 카드로 보여 주기만 해요. 종류를 바꾸거나 고친 뒤 내가 눌러야 저장해요.",
    Sample: KindSample,
  },
  {
    tab: "알림",
    title: "정한 시각에 알림이 와요",
    body: "일정 전, 마감일 아침, 습관 시각에 휴대폰과 데스크톱으로 알려 줘요. AI가 잡아 주는 준비 알림은 설정에서 정한 방해 금지 시간(처음엔 밤 11시~아침 7시)을 피해요.",
    Sample: NotificationSample,
  },
  {
    tab: "체크",
    title: "오늘 화면에서 체크해요",
    body: "오늘 할 일과 습관을 체크하고, 하루 흐름을 시간 순서로 봐요. 습관은 연속 기록이 쌓여요.",
    Sample: StreakSample,
  },
];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function FlowSteps() {
  const [active, setActive] = useState(0);
  /** 카드마다 재생 횟수. 0 이면 끝난 모습으로 멈춰 있다 */
  const [plays, setPlays] = useState<number[]>(() => STEPS.map(() => 0));
  const trackRef = useRef<HTMLOListElement>(null);
  const seen = useRef({ active: 0, inView: false });

  /** 지금 카드나 화면 안 여부가 바뀌면, 보이는 카드의 견본을 한 번 재생 */
  const update = useCallback((patch: Partial<{ active: number; inView: boolean }>) => {
    const prev = seen.current;
    const next = { ...prev, ...patch };
    seen.current = next;
    if (next.active !== prev.active) setActive(next.active);
    const changed = next.active !== prev.active || (next.inView && !prev.inView);
    if (!changed || !next.inView || reducedMotion()) return;
    setPlays((p) => p.map((n, i) => (i === next.active ? n + 1 : n)));
  }, []);

  // 섹션이 화면에 들어왔는지
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => update({ inView: e.isIntersecting }), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [update]);

  // 밀어서 넘긴 위치로 지금 카드를 정한다
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const items = el.children as HTMLCollectionOf<HTMLElement>;
        if (items.length < 2) return;
        const stride = items[1].offsetLeft - items[0].offsetLeft;
        if (stride <= 0) return;
        update({ active: Math.max(0, Math.min(STEPS.length - 1, Math.round(el.scrollLeft / stride))) });
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [update]);

  const goTo = useCallback((i: number) => {
    const el = trackRef.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    const first = el.children[0] as HTMLElement;
    el.scrollTo({ left: item.offsetLeft - first.offsetLeft, behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);

  return (
    <>
      {/* 단계 칸: 네 단계를 한눈에 보여 주고, 누르면 그 카드로. 좁으면 짧은 이름, 넓으면 제목 그대로. 768px 부터 앞뒤 화살표 */}
      <div className="mt-6 flex items-end gap-4 md:mt-10">
        <div className="grid flex-1 grid-cols-4 gap-2 md:gap-4">
          {STEPS.map((s, i) => (
            <button
              key={s.tab}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`${i + 1}단계 ${s.title}`}
              aria-current={i === active ? "step" : undefined}
              className={`group flex min-h-11 flex-col justify-end gap-1.5 rounded-md text-left text-[13px] transition-colors motion-reduce:transition-none md:gap-2.5 md:text-[15px] ${
                i === active ? "font-semibold text-[var(--ink-ink)]" : "text-[var(--ink-muted)] hover:text-[var(--ink-ink)]"
              }`}
            >
              <span className={`h-[3px] w-full rounded-full transition-colors motion-reduce:transition-none ${i <= active ? "bg-[var(--ink-ink)]" : "bg-[var(--ink-rule)]"}`} aria-hidden />
              <span>
                <span className="tabular">{i + 1}</span> <span className="lg:hidden">{s.tab}</span>
                <span className="hidden lg:inline">{s.title}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="hidden shrink-0 gap-2 md:flex">
          <ArrowButton dir="prev" disabled={active === 0} onClick={() => goTo(active - 1)} />
          <ArrowButton dir="next" disabled={active === STEPS.length - 1} onClick={() => goTo(active + 1)} />
        </div>
      </div>

      <ol
        ref={trackRef}
        className="-mx-5 mt-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto overscroll-x-contain px-5 pb-1 [scrollbar-width:none] md:mx-0 md:mt-8 md:scroll-px-0 md:gap-6 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {STEPS.map((s, i) => (
          <li
            key={s.tab}
            aria-current={i === active ? "step" : undefined}
            className="flex w-[calc(100%-28px)] shrink-0 snap-start flex-col gap-5 md:w-[calc(100%-72px)] md:gap-8 md:rounded-[16px] md:border md:border-[var(--ink-rule)] md:p-10 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-center lg:gap-16 lg:p-12"
          >
            <div className="min-w-0 lg:order-2">
              {/* 견본 높이를 맞춰서 넘길 때 글이 오르내리지 않게 */}
              <div className="flex min-h-[236px] flex-col justify-center md:min-h-[268px]">
                <s.Sample play={plays[i]} />
              </div>
            </div>
            <div className="min-w-0 lg:order-1">
              <h3 className="text-[19px] leading-[1.3] font-bold tracking-[-0.02em] text-[var(--ink-ink)] md:text-[24px]">
                <span className="mr-2 tabular text-[var(--ink-muted)]">{i + 1}.</span>
                {s.title}
              </h3>
              <p className="mt-2 max-w-[28rem] text-[15px] leading-[1.6] md:mt-4 md:text-[17px]">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function ArrowButton({ dir, disabled, onClick }: { dir: "prev" | "next"; disabled: boolean; onClick: () => void }) {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "prev" ? "이전 단계" : "다음 단계"}
      className="flex size-11 items-center justify-center rounded-full border border-[var(--ink-rule)] text-[var(--ink-ink)] transition-colors hover:bg-[var(--ink-paper-3)] disabled:opacity-35 disabled:hover:bg-transparent motion-reduce:transition-none"
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

/**
 * play 가 바뀔 때마다 장면을 한 번 돌린다. play 가 0 이면 돌리지 않는다.
 * 장면 함수가 끝나거나 끊기면(카드를 넘김) done 을 불러 끝난 모습으로 둔다.
 */
function useScene(play: number, scene: (signal: AbortSignal) => Promise<void>, done: () => void) {
  const sceneRef = useRef(scene);
  const doneRef = useRef(done);
  useEffect(() => {
    sceneRef.current = scene;
    doneRef.current = done;
  });
  useEffect(() => {
    if (!play) return;
    const ctrl = new AbortController();
    sceneRef
      .current(ctrl.signal)
      .catch((e) => {
        if (!isAbort(e)) throw e;
      })
      .finally(() => {
        if (!ctrl.signal.aborted) doneRef.current();
      });
    return () => {
      ctrl.abort();
      doneRef.current();
    };
  }, [play]);
}

/* ── 견본들 (예시 데이터). 앱 화면의 실제 모양을 따라 그린 것 ───────────────────────────── */
// 다시 재생할 때는 바로 감추고, 나타날 때만 천천히 보인다 (사라지는 모습이 보이면 어색해서)

const SURFACE = "rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper)]";

function KindTag({ kind }: { kind: "event" | "task" | "habit" }) {
  const label = { event: "일정", task: "할 일", habit: "습관" }[kind];
  const cls = { event: "bg-event-soft text-event", task: "bg-task-soft text-task", habit: "bg-habit-soft text-habit" }[kind];
  return <span className={`inline-flex h-5 items-center rounded-md px-1.5 text-[12px] font-semibold ${cls}`}>{label}</span>;
}

const QUICK_TEXT = "금요일 7시 저녁 약속";
const QUICK_SPANS = [
  { start: 0, end: 3 },
  { start: 4, end: 6 },
];

function QuickAddSample({ play }: { play: number }) {
  const [typed, setTyped] = useState(QUICK_TEXT);
  const [typing, setTyping] = useState(false);

  useScene(
    play,
    async (signal) => {
      setTyped("");
      setTyping(true);
      await sleep(350, signal);
      for (const frame of typingFrames(QUICK_TEXT)) {
        setTyped(frame);
        await sleep(frame.endsWith(" ") ? 150 : 70 + Math.random() * 30, signal);
      }
    },
    () => {
      setTyped(QUICK_TEXT);
      setTyping(false);
    },
  );

  const full = typed === QUICK_TEXT;
  return (
    <div data-slot="product-preview" className={`${SURFACE} p-4`} role="img" aria-label="빠른 추가 견본: 금요일 7시 저녁 약속을 적으면 금요일과 7시가 칠해지고, 일정 금 19:00 ~ 20:00 으로 읽어요">
      <div className="flex min-h-7 items-center gap-2 border-b border-[var(--ink-rule)] pb-3 text-[16px] text-[var(--ink-ink)]">
        <kbd className="rounded border border-[var(--ink-rule)] px-1.5 text-[12px] text-[var(--ink-muted)]">⌘K</kbd>
        <span className="min-w-0">
          <Highlighted text={typed} spans={QUICK_SPANS} />
          {typing && !full && <span className="hero-caret ml-px inline-block h-[1.1em] w-px translate-y-[0.15em] bg-[var(--ink-ink)]" />}
        </span>
      </div>
      <p className={`pt-3 text-[14px] text-[var(--ink-muted)] ${full ? "opacity-100 transition-opacity duration-300 motion-reduce:transition-none" : "opacity-0"}`}>
        <KindTag kind="event" /> <span className="ml-1 tabular">금 19:00 ~ 20:00</span>
      </p>
    </div>
  );
}

function KindSample({ play }: { play: number }) {
  /** shown: 카드가 막 나타남 · pressed: 저장을 누르는 중 · saved: 저장됨 */
  const [state, setState] = useState<"rest" | "hidden" | "shown" | "pressed" | "saved">("rest");

  useScene(
    play,
    async (signal) => {
      setState("hidden");
      await sleep(250, signal);
      setState("shown");
      await sleep(1300, signal);
      setState("pressed");
      await sleep(220, signal);
      setState("saved");
    },
    // 끊기면 저장됨, 끝까지 봐도 저장됨. 처음(서버 렌더·데스크톱)만 두 버튼
    () => setState((s) => (s === "rest" ? "rest" : "saved")),
  );

  return (
    <div
      data-slot="product-preview"
      className={`${SURFACE} p-4 ${state === "hidden" ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100 transition-[opacity,transform] duration-300 motion-reduce:transition-none"}`}
      aria-label="제안 카드 견본: 할 일 보고서 초안, 마감 12월 5일. 저장 버튼을 눌러야 저장돼요"
    >
      <div className="flex items-center justify-between">
        <KindTag kind="task" />
        <span className="text-[13px] text-[var(--ink-muted)]">종류 바꾸기</span>
      </div>
      <p className="mt-3 text-[17px] font-semibold text-[var(--ink-ink)]">보고서 초안</p>
      <p className="mt-0.5 text-[14px] tabular text-[var(--ink-muted)]">마감 12월 5일 (금)</p>
      {/* 저장은 내가 누른다: 앱 제안 카드처럼 "저장"과 "고치기" 버튼, 누른 뒤엔 앱처럼 "저장됨" (견본이라 눌리지 않는다) */}
      <div className="mt-4 flex h-8 items-center gap-2" aria-hidden>
        {state === "saved" ? (
          <span className="hero-fade inline-flex items-center gap-1 text-[13px] font-semibold text-habit">
            <Check className="size-4" /> 저장됨
          </span>
        ) : (
          <>
            <span
              className={`inline-flex h-8 items-center rounded-[8px] bg-[var(--ink-ink)] px-3.5 text-[13px] font-semibold text-[var(--ink-paper)] transition-transform duration-150 ${state === "pressed" ? "scale-95 opacity-80" : ""}`}
            >
              저장
            </span>
            <span className="inline-flex h-8 items-center rounded-[8px] border border-[var(--ink-rule)] px-3 text-[13px] text-[var(--ink-ink)]">고치기</span>
          </>
        )}
      </div>
    </div>
  );
}

function NotificationSample({ play }: { play: number }) {
  const [shown, setShown] = useState(true);

  useScene(
    play,
    async (signal) => {
      setShown(false);
      await sleep(400, signal);
      setShown(true);
    },
    () => setShown(true),
  );

  return (
    <div
      data-slot="product-preview"
      className={`${SURFACE} flex items-start gap-3 p-4 ${shown ? "translate-y-0 opacity-100 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none" : "-translate-y-4 opacity-0"}`}
      aria-label="알림 견본"
    >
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

function StreakSample({ play }: { play: number }) {
  const [done, setDone] = useState(true);

  useScene(
    play,
    async (signal) => {
      setDone(false);
      await sleep(900, signal);
      setDone(true);
    },
    () => setDone(true),
  );

  const rows: { time: string; title: string; dot: string; google?: boolean; done?: boolean }[] = [
    { time: "08:00", title: "영양제", dot: "bg-habit", done },
    { time: "10:00", title: "팀 회의", dot: "bg-event", google: true },
    { time: "15:00", title: "치과", dot: "bg-event" },
    { time: "21:00", title: "스트레칭", dot: "bg-habit" },
  ];
  return (
    <div data-slot="product-preview" className={`${SURFACE} p-4`} aria-label="오늘 화면 견본">
      <div className="flex items-center gap-2.5 border-b border-[var(--ink-rule)] pb-3">
        <Ring done={done} />
        <span className="flex-1 text-[15px] font-semibold text-[var(--ink-ink)]">영양제</span>
        <span className="text-[13px] tabular text-[var(--ink-muted)]">
          <span key={done ? "on" : "off"} className={`inline-block font-semibold ${done ? "hero-settle text-habit" : "text-[var(--ink-ink)]"}`}>
            {done ? 12 : 11}
          </span>
          일 연속
        </span>
      </div>
      <ol className="relative mt-3 ml-12 border-l border-[var(--ink-rule)]">
        {rows.map((r) => (
          <li key={r.time} className="relative flex items-center gap-2 py-2 pl-4 text-[15px]">
            <span className="absolute -left-12 w-9 text-right text-[13px] tabular text-[var(--ink-muted)]">{r.time}</span>
            <span className={`absolute -left-[5px] size-[9px] rounded-full ring-2 ring-[var(--ink-paper)] ${r.dot}`} />
            {r.google && <GoogleMark className="size-3.5" />}
            <span className={`transition-colors duration-300 motion-reduce:transition-none ${r.done ? "text-[var(--ink-muted)] line-through" : "text-[var(--ink-ink)]"}`}>{r.title}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
