"use client";
// 로그인 화면 왼쪽: ⌘K 빠른 추가로 무엇을 할 수 있는지 네 장면으로 보여 준다 (랜딩 히어로와 같은 타이핑 연출).
//  1) 일정  "오늘 밤 10시 엄마한테 전화" → 오늘 하루 흐름의 그 시각 칸으로 날아간다 (시각은 지금 기준 한 시간 뒤)
//  2) 할 일 "내일까지 보고서 보내기"     → 할 일 목록에 한 줄 들어가고 체크된다
//  3) 습관  "매일 아침 7시 물 한 잔"      → 습관 목록에 들어가고 링이 차오르며 연속 기록이 1일이 된다
//  4) AI    "다음 주에 치과 예약 잡아야 하는데" → 애매한 문장이라 AI 가 할 일 카드로 제안 → 만들기
// - 네 장면을 되풀이하다 MAX_MS 넘게 머물면 마지막 모습에서 멈춘다. 안 보이거나(모바일·탭 숨김) 하면 쉰다
// - prefers-reduced-motion 이면 움직이지 않고 첫 장면의 끝난 모습만 보여 준다
// - 그림은 aria-hidden 이고 내용은 sr-only 문장으로 전한다
import { Check, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { addDaysToKey, formatKoDate, koWeekday, parseDateKey, toDateKey, weekdayOfKey, zonedParts } from "@shared/time.ts";
import { Highlighted, isAbort, sleep, typingDelay, typingFrames, type Span } from "@/components/common/typing";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";

const MAX_MS = 2 * 60_000; // 이만큼 머물면 멈춘다

const HOURS = 7; // 하루 흐름에 보여 줄 시간 폭
const HOUR_PX = 60;
const STAGE_H = HOURS * HOUR_PX; // 네 장면 높이를 같게 해서 바꿀 때 흔들리지 않게

type Kind = "event" | "task" | "habit" | "ai";
type Phase = "idle" | "typing" | "ready" | "enter" | "thinking" | "card" | "confirm" | "flying" | "landed" | "done";

interface Scene {
  kind: Kind;
  text: string;
  spans: Span[];
  title: string;
  /** 칸에 함께 적는 보조 글 (시각, 마감, 반복) */
  meta: string;
}

const MARK: Record<Kind, string> = {
  event: "rounded bg-event-soft px-0.5 text-event",
  task: "rounded bg-task-soft px-0.5 text-task",
  habit: "rounded bg-habit-soft px-0.5 text-habit",
  ai: "rounded bg-event-soft px-0.5 text-event",
};

const TABS: { kind: Kind; label: string; dot: string }[] = [
  { kind: "event", label: "일정", dot: "bg-event" },
  { kind: "task", label: "할 일", dot: "bg-task" },
  { kind: "habit", label: "습관", dot: "bg-habit" },
  { kind: "ai", label: "AI 제안", dot: "bg-foreground/60" },
];

const pad = (n: number) => String(n).padStart(2, "0");

function periodLabel(h: number) {
  const word = h < 6 ? "새벽" : h < 12 ? "오전" : h < 18 ? "오후" : h < 21 ? "저녁" : "밤";
  return `${word} ${h % 12 || 12}시`;
}

/** 지금 시각으로 장면 문장과 하루 흐름 창을 정한다 (브라우저에서만) */
function buildScenes(now: Date) {
  const { hour, minute } = zonedParts(now);
  const todayKey = toDateKey(now);
  const target = Math.min(hour + 1, 23);
  const when = periodLabel(target);
  const wd = weekdayOfKey(todayKey);
  const nextMonday = addDaysToKey(todayKey, (8 - wd) % 7 || 7);

  const scenes: Scene[] = [
    { kind: "event", text: `오늘 ${when} 엄마한테 전화`, spans: [{ start: 0, end: 2 }, { start: 3, end: 3 + when.length }], title: "엄마한테 전화", meta: `${pad(target)}:00` },
    { kind: "task", text: "내일까지 보고서 보내기", spans: [{ start: 0, end: 4 }], title: "보고서 보내기", meta: "내일" },
    { kind: "habit", text: "매일 아침 7시 물 한 잔", spans: [{ start: 0, end: 8 }], title: "물 한 잔", meta: "매일 07:00" },
    { kind: "ai", text: "다음 주에 치과 예약 잡아야 하는데", spans: [{ start: 0, end: 4 }], title: "치과 예약하기", meta: `${formatKoDate(nextMonday)}까지` },
  ];
  const start = Math.max(0, Math.min(24 - HOURS, hour - 3));
  return { scenes, todayKey, hour, minute, start, target };
}

type Built = ReturnType<typeof buildScenes>;

export function LoginDayPreview() {
  const mounted = useMounted();
  return <div className="login-motion relative flex h-full flex-col px-10 py-12 lg:px-14 xl:px-20">{mounted ? <Demo built={buildScenes(new Date())} /> : null}</div>;
}

function Demo({ built: initial }: { built: Built }) {
  // 장면 문장·시각은 한 바퀴를 시작할 때마다 지금 기준으로 다시 정한다
  const [built, setBuilt] = useState(initial);
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [stopped, setStopped] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const { scenes, todayKey } = built;
  const cur = scenes[scene];
  const { month, day } = parseDateKey(todayKey);

  /** 입력창 글자 자리에서 목록 칸으로 유령을 날린다 (FLIP, 히어로와 같은 궤적) */
  const fly = useCallback(async (signal: AbortSignal) => {
    const root = rootRef.current;
    const ghost = ghostRef.current;
    const from = textRef.current;
    const to = slotRef.current;
    if (!root || !ghost || !from || !to) return;
    const r = root.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    Object.assign(ghost.style, { left: `${b.left - r.left}px`, top: `${b.top - r.top}px`, width: `${b.width}px`, height: `${b.height}px` });
    const sx = Math.max(a.width, 40) / b.width;
    const sy = a.height / b.height;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    setPhase("flying");
    const anim = ghost.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.4 - 24}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2})`, offset: 0.45 },
        { transform: "translate(0, 0) scale(1, 1)" },
      ],
      { duration: 700, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)", fill: "forwards" },
    );
    signal.addEventListener("abort", () => anim.cancel());
    await anim.finished;
    anim.cancel();
  }, []);

  const play = useCallback(async () => {
    runRef.current?.abort();
    const ctrl = new AbortController();
    runRef.current = ctrl;
    const s = ctrl.signal;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setScene(0);
      setTyped("");
      setPhase("done");
      return;
    }
    startedAtRef.current ??= Date.now();
    const startedAt = startedAtRef.current;
    try {
      for (;;) {
        const fresh = buildScenes(new Date());
        setBuilt(fresh);
        for (let i = 0; i < fresh.scenes.length; i++) {
          // 한도를 넘었으면 지금 모습(앞 장면의 끝)에서 멈춘다
          if (Date.now() - startedAt > MAX_MS) {
            setStopped(true);
            runRef.current = null;
            return;
          }
          const sc = fresh.scenes[i];
          setScene(i);
          setTyped("");
          setPhase("idle");
          await sleep(550, s);
          setPhase("typing");
          for (const frame of typingFrames(sc.text)) {
            setTyped(frame);
            await sleep(typingDelay(frame), s);
          }
          setPhase("ready");
          await sleep(550, s);
          setPhase("enter");
          await sleep(160, s);
          if (sc.kind === "ai") {
            setPhase("thinking");
            await sleep(1000, s);
            setTyped("");
            setPhase("card");
            await sleep(1300, s);
            setPhase("confirm");
            await sleep(260, s);
            setPhase("landed");
            await sleep(2200, s);
          } else {
            await fly(s);
            setTyped("");
            setPhase("landed");
            await sleep(sc.kind === "event" ? 1900 : 750, s);
            if (sc.kind !== "event") {
              setPhase("done"); // 할 일은 체크, 습관은 링이 차고 연속 기록이 오른다
              await sleep(1700, s);
            }
          }
        }
      }
    } catch (err) {
      if (!isAbort(err)) throw err;
    }
  }, [fly]);

  // 보일 때만 돈다: 화면에 들어오면 처음부터, 안 보이거나 탭이 가려지면 쉰다. 멈춘 뒤엔 다시 돌지 않는다
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let visible = false;
    const sync = () => {
      const on = visible && document.visibilityState === "visible";
      if (on && !runRef.current && !stopped) void play();
      if (!on && runRef.current) {
        runRef.current.abort();
        runRef.current = null;
      }
    };
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      runRef.current?.abort();
      runRef.current = null;
    };
  }, [play, stopped]);

  const caret = !stopped && (phase === "idle" || phase === "typing" || phase === "ready");
  const landed = phase === "landed" || phase === "done";
  const ghostTone = cur.kind === "task" ? "bg-task-soft" : cur.kind === "habit" ? "bg-habit-soft" : "border-l-[3px] border-event bg-event-soft";

  return (
    <div ref={rootRef} className="relative flex flex-1 flex-col">
      <div className="animate-in fade-in slide-in-from-bottom-1 duration-500">
        <p className="text-[13px] font-semibold text-now">오늘</p>
        <p className="mt-1 text-[28px] font-semibold tracking-tight xl:text-[34px]">
          {month}월 {day}일 <span className="text-muted-foreground">{koWeekday(todayKey)}요일</span>
        </p>
      </div>

      <div className="my-auto flex w-full max-w-xl flex-col py-10 xl:max-w-2xl 2xl:max-w-3xl" aria-hidden>
        {/* ⌘K 빠른 추가 입력창 */}
        <div className="flex h-14 items-center gap-3 rounded-xl border bg-background px-4 shadow-xs">
          <kbd className="shrink-0 rounded border px-1.5 font-sans text-[13px] text-muted-foreground">⌘K</kbd>
          <span className="relative min-w-0 flex-1 truncate text-[17px]">
            {phase === "thinking" ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Sparkles className="hero-pulse size-4" /> AI가 정리하는 중
              </span>
            ) : (
              <>
                <span ref={textRef} className={phase === "flying" ? "invisible" : undefined}>
                  {typed && <Highlighted text={typed} spans={cur.spans} markClassName={MARK[cur.kind]} />}
                </span>
                {caret && <span className="hero-caret ml-px inline-block h-[1.1em] w-px translate-y-[3px] bg-foreground" />}
                {!typed && !caret && <span className="text-muted-foreground">무엇이든 적어 보세요</span>}
              </>
            )}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-md border px-2 py-0.5 text-[13px] font-semibold transition-[transform,background-color,color] duration-150",
              phase === "enter" ? "translate-y-px border-foreground bg-foreground text-background" : phase === "ready" ? "border-foreground text-foreground" : "text-muted-foreground",
            )}
          >
            Enter
          </span>
        </div>

        {/* 장면마다 바뀌는 화면 */}
        <div className="relative mt-6" style={{ height: STAGE_H }}>
          <div key={`${cur.kind}`} className="hero-fade absolute inset-0">
            {cur.kind === "event" && <EventView built={built} scene={cur} slotRef={slotRef} landed={landed} stopped={stopped} />}
            {cur.kind === "task" && <TaskView scene={cur} slotRef={slotRef} landed={landed} done={phase === "done"} />}
            {cur.kind === "habit" && <HabitView scene={cur} slotRef={slotRef} landed={landed} done={phase === "done"} />}
            {cur.kind === "ai" && <AiView scene={cur} phase={phase} />}
          </div>
        </div>

        {/* 지금 어떤 쓰임새인지 */}
        <ul className="mt-8 flex gap-6 text-[13px]">
          {TABS.map((t) => (
            <li key={t.kind} className={cn("flex items-center gap-1.5 transition-colors duration-300", t.kind === cur.kind ? "font-semibold text-foreground" : "text-muted-foreground/70")}>
              <span className={cn("size-2 rounded-full transition-opacity duration-300", t.dot, t.kind !== cur.kind && "opacity-40")} />
              {t.label}
            </li>
          ))}
        </ul>
      </div>

      {/* 날아가는 유령 */}
      <div
        ref={ghostRef}
        aria-hidden
        className={cn("pointer-events-none absolute z-20 flex origin-top-left items-center overflow-hidden rounded-lg px-3.5 text-[15px] font-medium", ghostTone, phase === "flying" ? "" : "invisible")}
      >
        <span className="truncate">{cur.title}</span>
      </div>

      <p className="sr-only">
        빠른 추가 창에 문장을 적으면 일정·할 일·습관으로 정리돼요. “오늘 밤 10시 엄마한테 전화”는 오늘 일정표의 그 시각에, “내일까지 보고서 보내기”는 할 일 목록에, “매일 아침 7시 물
        한 잔”은 습관 목록에 들어가요. “다음 주에 치과 예약 잡아야 하는데”처럼 애매한 문장은 AI 가 할 일로 정리해 제안해요.
      </p>
    </div>
  );
}

// ── 1) 일정: 오늘 하루 흐름 ───────────────────────────────────────────────
// 창 시작에서 몇 시간 뒤(at), 얼마 동안(dur, 일정만), 폭(%). 글자 없는 모양만 둔다
const SHAPES: { kind: "event" | "task" | "habit"; at: number; dur?: number; width: number }[] = [
  { kind: "event", at: 0.3, dur: 1, width: 70 },
  { kind: "habit", at: 1.6, width: 44 },
  { kind: "event", at: 2.3, dur: 1.2, width: 84 },
  { kind: "event", at: 4.1, dur: 0.9, width: 58 },
  { kind: "task", at: 5.3, width: 50 },
  { kind: "habit", at: 6.2, width: 38 },
];

function EventView({ built, scene, slotRef, landed, stopped }: { built: Built; scene: Scene; slotRef: RefObject<HTMLDivElement | null>; landed: boolean; stopped: boolean }) {
  const { start, hour, minute, target } = built;
  const nowTop = (hour - start + minute / 60) * HOUR_PX;
  const slotAt = target - start;
  // 새 일정 칸과 겹치는 모양은 뺀다
  const shapes = SHAPES.filter((s) => s.at + (s.dur ?? 0.7) <= slotAt || s.at >= slotAt + 1);

  return (
    <div className="relative h-full overflow-hidden [mask-image:linear-gradient(to_bottom,black_88%,transparent)]">
      {Array.from({ length: HOURS + 1 }, (_, i) => (
        <div key={i} className="absolute inset-x-0 flex items-center gap-3" style={{ top: i * HOUR_PX }}>
          <span className="w-12 -translate-y-px text-right text-[13px] text-muted-foreground/70 tabular">{pad(start + i)}:00</span>
          <span className="h-px flex-1 bg-border" />
        </div>
      ))}

      <div className="absolute inset-y-0 right-0 left-[3.75rem]">
        {shapes.map((s, i) => {
          const past = (s.at + (s.dur ?? 0.7)) * HOUR_PX < nowTop;
          return <Shape key={i} {...s} delay={i * 60} past={past} />;
        })}
        <div ref={slotRef} className="absolute right-0 left-1" style={{ top: slotAt * HOUR_PX + 2, height: HOUR_PX - 4 }}>
          {landed && (
            <div className="hero-settle flex h-full items-center gap-2 rounded-lg border-l-[3px] border-event bg-event-soft px-3.5 shadow-xs">
              <span className="truncate text-[15px] font-medium">{scene.title}</span>
              <span className="ml-auto shrink-0 text-[13px] text-event tabular">{scene.meta}</span>
            </div>
          )}
        </div>
      </div>

      <div className="absolute inset-x-0 z-10 flex items-center gap-3" style={{ top: nowTop }}>
        <span className="w-12 -translate-y-px text-right text-[12px] font-semibold text-now tabular">
          {pad(hour)}:{pad(minute)}
        </span>
        <span className="relative h-px flex-1 bg-now">
          <span className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-now" />
          <span className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-now opacity-0" style={{ animation: stopped ? "none" : "login-pulse 2.8s ease-out 400ms infinite" }} />
        </span>
      </div>
    </div>
  );
}

function Shape({ kind, at, dur, width, delay, past }: { kind: "event" | "task" | "habit"; at: number; dur?: number; width: number; delay: number; past: boolean }) {
  const style: CSSProperties = { top: at * HOUR_PX + 2, width: `${width}%`, animationDelay: `${delay}ms` };
  const outer = cn("absolute left-1 animate-in fade-in slide-in-from-bottom-1 fill-mode-both duration-500", past && "opacity-45");
  if (kind === "event") {
    return (
      <div className={cn(outer, "rounded-lg border-l-[3px] border-event bg-event-soft px-3 py-2")} style={{ ...style, height: (dur ?? 1) * HOUR_PX - 4 }}>
        <span className="block h-2 w-3/5 rounded-full bg-event/30" />
      </div>
    );
  }
  const task = kind === "task";
  return (
    <div className={cn(outer, "flex h-10 items-center gap-3 rounded-lg px-3", task ? "bg-task-soft" : "bg-habit-soft")} style={style}>
      <span className={cn("size-4 shrink-0 border-2", task ? "rounded-[4px] border-task/60" : "rounded-full border-habit/60")} />
      <span className={cn("block h-2 flex-1 rounded-full", task ? "bg-task/25" : "bg-habit/25")} />
    </div>
  );
}

// ── 2) 할 일 목록 ────────────────────────────────────────────────────────
function TaskView({ scene, slotRef, landed, done }: { scene: Scene; slotRef: RefObject<HTMLDivElement | null>; landed: boolean; done: boolean }) {
  return (
    <ListCard title="할 일">
      <GhostRow tone="task" width="62%" />
      <GhostRow tone="task" width="45%" checked />
      <div ref={slotRef} className="h-14">
        {landed && (
          <div className="hero-settle flex h-full items-center gap-3.5 rounded-xl bg-task-soft/60 px-4">
            <CheckBox tone="task" checked={done} />
            <span className={cn("truncate text-[16px] transition-colors duration-300", done && "text-muted-foreground line-through")}>{scene.title}</span>
            <span className="ml-auto shrink-0 rounded-md bg-task-soft px-2 py-0.5 text-[12px] font-semibold text-task">{scene.meta}</span>
          </div>
        )}
      </div>
      {done && <p className="hero-fade pt-1 text-[13px] text-muted-foreground">끝낸 일은 아래로 접어 둬요</p>}
    </ListCard>
  );
}

// ── 3) 습관 ─────────────────────────────────────────────────────────────
function HabitView({ scene, slotRef, landed, done }: { scene: Scene; slotRef: RefObject<HTMLDivElement | null>; landed: boolean; done: boolean }) {
  return (
    <ListCard title="습관">
      <GhostRow tone="habit" width="50%" checked />
      <div ref={slotRef} className="h-[4.5rem]">
        {landed && (
          <div className="hero-settle flex h-full items-center gap-3.5 rounded-xl bg-habit-soft/60 px-4">
            <CheckBox tone="habit" checked={done} big />
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-medium">{scene.title}</span>
              <span className="block text-[13px] text-muted-foreground tabular">{scene.meta}</span>
            </span>
            <span className="ml-auto flex shrink-0 items-baseline gap-0.5 text-habit">
              <span key={done ? 1 : 0} className="inline-block text-[24px] font-semibold tabular animate-in fade-in slide-in-from-bottom-2 duration-300">
                {done ? 1 : 0}
              </span>
              <span className="text-[13px]">일 연속</span>
            </span>
          </div>
        )}
      </div>
      <GhostRow tone="habit" width="38%" />
    </ListCard>
  );
}

// ── 4) AI 제안 ──────────────────────────────────────────────────────────
function AiView({ scene, phase }: { scene: Scene; phase: Phase }) {
  const showCard = phase === "card" || phase === "confirm" || phase === "landed" || phase === "done";
  const added = phase === "landed" || phase === "done";
  const sent = phase === "thinking" || showCard;
  return (
    <div className="h-full">
      {sent ? (
        <div className="hero-fade flex justify-end">
          <p className="max-w-[80%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 text-[16px]">{scene.text}</p>
        </div>
      ) : (
        <p className="pt-2 text-[14px] text-muted-foreground">애매하게 적어도 AI가 정리해 줘요</p>
      )}
      {phase === "thinking" && (
        <p className="hero-fade mt-5 inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <Sparkles className="hero-pulse size-3.5" /> 정리하는 중
        </p>
      )}
      {showCard && (
        <div className="hero-fade mt-5 max-w-[85%] rounded-xl border bg-background p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 items-center rounded-md bg-task-soft px-1.5 text-[12px] font-semibold text-task">할 일</span>
            <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
              <Sparkles className="size-3" /> AI 제안
            </span>
          </div>
          <p className="mt-2.5 text-[18px] font-semibold">{scene.title}</p>
          <p className="mt-0.5 text-[14px] text-muted-foreground tabular">{scene.meta}</p>
          <div className="mt-4 flex h-9 items-center gap-2">
            {added ? (
              <span className="hero-settle inline-flex items-center gap-1.5 text-[14px] font-medium text-habit">
                <Check className="size-4" /> 할 일에 추가했어요
              </span>
            ) : (
              <>
                <span
                  className={cn(
                    "inline-flex h-9 items-center rounded-lg bg-foreground px-4 text-[14px] font-semibold text-background transition-[transform,opacity] duration-150",
                    phase === "confirm" && "translate-y-px opacity-80",
                  )}
                >
                  만들기
                </span>
                <span className="inline-flex h-9 items-center rounded-lg border px-4 text-[14px]">고치기</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── 목록 공용 조각 ───────────────────────────────────────────────────────
function ListCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="mb-1 text-[14px] font-semibold text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function GhostRow({ tone, width, checked }: { tone: "task" | "habit"; width: string; checked?: boolean }) {
  return (
    <div className={cn("flex h-14 items-center gap-3.5 px-4", checked && "opacity-50")}>
      <CheckBox tone={tone} checked={!!checked} still />
      <span className={cn("block h-2.5 rounded-full", tone === "task" ? "bg-task/25" : "bg-habit/25")} style={{ width }} />
    </div>
  );
}

/** 체크 칸. checked 가 되면 칸이 차오르고 체크가 그려진다 (still 이면 처음부터 그 모습) */
function CheckBox({ tone, checked, big, still }: { tone: "task" | "habit"; checked: boolean; big?: boolean; still?: boolean }) {
  const task = tone === "task";
  return (
    <span className={cn("relative shrink-0 border-2", big ? "size-7" : "size-5", task ? "rounded-[5px] border-task/70" : "rounded-full border-habit/70")}>
      {checked && (
        <>
          <span className={cn("absolute -inset-[2px]", task ? "rounded-[5px] bg-task" : "rounded-full bg-habit")} style={still ? undefined : { animation: "login-fill 320ms cubic-bezier(0.3,1.4,0.5,1) both" }} />
          <svg viewBox="0 0 16 16" className="absolute -inset-[2px] size-[calc(100%+4px)] text-background">
            <path
              d="M4.5 8.4l2.4 2.3 4.6-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray={1}
              style={still ? { strokeDashoffset: 0 } : { animation: "login-draw 280ms ease-out 180ms both" }}
            />
          </svg>
        </>
      )}
    </span>
  );
}
