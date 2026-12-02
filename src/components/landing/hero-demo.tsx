"use client";
// 소개 페이지 히어로 장면. 앱의 실제 ⌘K 빠른 추가 흐름 다섯 가지를 차례로 보여 주고 처음으로 돌아간다.
//  1) "매일 아침 8시 영양제"          → 습관. 오늘 화면 하루 흐름 08:00 에 들어가고, 체크하면 연속 기록이 붙는다
//  2) "화목 저녁 7시 헬스"            → 습관. 목록 › 습관에 "매주 화·목 · 19:00"
//  3) "금요일까지 자격증 1과목 정리"  → 할 일. 목록 › 할 일에 마감과 함께
//  4) "오늘 오후 3시 치과"            → 일정. 캘린더 오늘 15:00 칸
//  5) "12/25 여자친구와 데이트"       → 종류가 애매해서(parse-ko ambiguous) AI 가 종일 일정 카드로 제안 → 만들기 → 월 달력 25일 칸
// 종류가 분명한 문장은 바로 들어가고, 애매한 문장만 AI 를 거친다 (quick-add-dialog 와 같은 규칙).
// 여러 날에 걸친 일정은 앱이 아직 시작일 칸에만 보여 줘서 예시에 넣지 않았다 (2026-12-02).
// - 타이핑 중 하이라이트는 실제 파서(parseKoreanInput)를 매 글자 돌려서 칠한다. 색도 빠른 추가와 같다
// - 화면 밖이거나 탭이 가려지면 멈추고, 다시 보이면 멈췄던 예시부터 다시 돈다
// - prefers-reduced-motion 이면 움직이지 않고 첫 예시의 완성 화면만 보여 준다
// - 그림 부분은 aria-hidden, 내용은 sr-only 문장으로 전한다
import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { describeRRule } from "@shared/recurrence.ts";
import { parseKoreanInput, type SpanType } from "@shared/parse-ko.ts";
import { addDaysToKey, koWeekday, parseDateKey, relativeDayLabel, toDateKey, weekdayOfKey } from "@shared/time.ts";
import { isAbort, sleep, typingFrames } from "@/components/common/typing";
import { Block, FlowRow, GroupTitle, HabitLine, MonthChip, Tabs, TaskLine } from "./app-bits";

type View = "today" | "habits" | "tasks" | "day" | "month";
type Kind = "event" | "task" | "habit";
interface Scene {
  text: string;
  view: View;
  kind: Kind;
  /** 칸에 날아가 앉는 이름 */
  label: string;
  /** AI 를 거치는지 (애매한 문장) */
  viaAi: boolean;
}
const SCENES: Scene[] = [
  { text: "매일 아침 8시 영양제", view: "today", kind: "habit", label: "영양제", viaAi: false },
  { text: "화목 저녁 7시 헬스", view: "habits", kind: "habit", label: "헬스", viaAi: false },
  { text: "금요일까지 자격증 1과목 정리", view: "tasks", kind: "task", label: "자격증 1과목 정리", viaAi: false },
  { text: "오늘 오후 3시 치과", view: "day", kind: "event", label: "치과", viaAi: false },
  { text: "12/25 여자친구와 데이트", view: "month", kind: "event", label: "데이트", viaAi: true },
];

const HOURS = [13, 14, 15, 16, 17, 18];
const ROW = 40;
const TARGET_HOUR = 15;
const BODY_H = HOURS.length * ROW + 16; // 보기마다 높이를 같게 해서 바꿀 때 흔들리지 않게
const SHOW_RESULT_MS = 2500;

/** 빠른 추가 하이라이트 색 (quick-add-dialog SPAN_CLASS 와 같게) */
const SPAN_CLASS: Record<SpanType, string> = {
  date: "bg-event-soft text-event",
  time: "bg-event-soft text-event",
  repeat: "bg-habit-soft text-habit",
  deadline: "bg-task-soft text-task",
  duration: "bg-[var(--ink-paper-3)] text-[var(--ink-ink)]",
  remind: "bg-[var(--ink-paper-3)] text-[var(--ink-ink)]",
};
const GHOST_CLASS: Record<Kind, string> = {
  event: "border-event bg-event-soft",
  habit: "border-habit bg-habit-soft",
  task: "border-task bg-task-soft",
};

type Phase = "idle" | "typing" | "ready" | "enter" | "thinking" | "card" | "confirm" | "flying" | "landed";

// ── 날짜 (브라우저에서만 계산, 서버 렌더에선 비움) ────────────────────────────
interface Dates {
  todayKey: string;
  todayLabel: string;
  /** 오늘이 화·목이면 헬스가 오늘 하는 날 */
  gymToday: boolean;
  gymRule: string;
  /** "금요일까지" 마감 날짜와 목록에 보이는 글 */
  dueKey: string;
  dueLabel: string;
  /** 다가오는 12월 25일 */
  xmasKey: string;
  xmasLabel: string;
  monthTitle: string;
  /** 월 달력 칸 (앞뒤 빈칸은 null) */
  cells: (string | null)[];
}
const noopSubscribe = () => () => {};
let cachedDates: Dates | null = null;
function getDates(): Dates {
  if (cachedDates) return cachedDates;
  const now = new Date();
  const todayKey = toDateKey(now);
  const t = parseDateKey(todayKey);
  const year = t.month === 12 && t.day > 25 ? t.year + 1 : t.year;
  const xmasKey = `${year}-12-25`;
  const first = `${year}-12-01`;
  // 월요일 시작 달력
  const firstDow = (new Date(`${first}T12:00:00+09:00`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: firstDow }, () => null);
  for (let d = 0; d < 31; d++) cells.push(addDaysToKey(first, d));
  while (cells.length % 7) cells.push(null);
  const gym = parseKoreanInput(SCENES[1].text, now);
  const task = parseKoreanInput(SCENES[2].text, now);
  const dueKey = task.dateKey ?? todayKey;
  const dow = weekdayOfKey(todayKey);
  cachedDates = {
    todayKey,
    todayLabel: `${t.month}월 ${t.day}일 (${koWeekday(todayKey)})`,
    gymToday: dow === 2 || dow === 4,
    gymRule: `${describeRRule(gym.rrule ?? "FREQ=WEEKLY;BYDAY=TU,TH")} · ${gym.times.join(" · ")}`,
    dueKey,
    // lists-screen dueLabel 과 같은 글 (23:59 마감은 시각을 안 쓴다)
    dueLabel: `${relativeDayLabel(dueKey, todayKey)}까지`,
    xmasKey,
    xmasLabel: `12월 25일 (${koWeekday(xmasKey)})`,
    monthTitle: `${year}년 12월`,
    cells,
  };
  return cachedDates;
}

export function HeroDemo() {
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [landed, setLanded] = useState(false);
  /** 영양제를 오늘 체크했는지 (장면 1 끝에서 체크, 다음 장면들에도 이어진다) */
  const [checked, setChecked] = useState(false);
  const dates = useSyncExternalStore(noopSubscribe, getDates, () => null);

  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ label: string; kind: Kind }>({ label: "", kind: "event" });
  const runRef = useRef<AbortController | null>(null);
  /** 멈췄다 다시 돌 때 이어 갈 예시 */
  const sceneRef = useRef(0);

  /** from 자리에서 to 자리로 유령 요소를 날린다 (FLIP) */
  const fly = useCallback(async (from: HTMLElement, to: HTMLElement, label: string, kind: Kind, signal: AbortSignal) => {
    const root = rootRef.current;
    const el = ghostRef.current;
    if (!root || !el) return;
    setGhost({ label, kind });
    const r = root.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    Object.assign(el.style, { left: `${b.left - r.left}px`, top: `${b.top - r.top}px`, width: `${b.width}px`, height: `${b.height}px` });
    const sx = a.width / b.width;
    const sy = a.height / b.height;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    setPhase("flying");
    const anim = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.4 - 28}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2})`, opacity: 1, offset: 0.45 },
        { transform: "translate(0, 0) scale(1, 1)", opacity: 1 },
      ],
      { duration: 700, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)", fill: "forwards" },
    );
    signal.addEventListener("abort", () => anim.cancel());
    await anim.finished;
    anim.cancel();
  }, []);

  const typeOut = useCallback(async (text: string, signal: AbortSignal) => {
    setPhase("typing");
    for (const frame of typingFrames(text)) {
      setTyped(frame);
      // 한 글자(낱자 한 번) 60~90ms. 조금씩 달라서 사람이 치는 것처럼 보인다
      await sleep(60 + Math.random() * 30, signal);
    }
  }, []);

  const play = useCallback(async () => {
    runRef.current?.abort();
    const ctrl = new AbortController();
    runRef.current = ctrl;
    const s = ctrl.signal;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setScene(0);
      setTyped(SCENES[0].text);
      setLanded(true);
      setChecked(true);
      setPhase("landed");
      return;
    }
    try {
      // 멈출 때까지 다섯 장면을 돈다
      for (let i = sceneRef.current; ; i = (i + 1) % SCENES.length) {
        sceneRef.current = i;
        const sc = SCENES[i];
        // 처음으로 돌아오면 체크도 처음 상태로
        if (i === 0) setChecked(false);
        setScene(i);
        setTyped("");
        setLanded(false);
        setPhase("idle");
        await sleep(600, s);
        await typeOut(sc.text, s);
        setPhase("ready");
        await sleep(500, s);
        setPhase("enter");
        await sleep(160, s);
        if (sc.viaAi) {
          // 애매한 문장: AI 가 카드로 제안 → 만들기
          setPhase("thinking");
          await sleep(900, s);
          setPhase("card");
          await sleep(1100, s);
          setPhase("confirm");
          await sleep(220, s);
          if (cardRef.current && slotRef.current) await fly(cardRef.current, slotRef.current, sc.label, sc.kind, s);
        } else if (textRef.current && slotRef.current) {
          await fly(textRef.current, slotRef.current, sc.label, sc.kind, s);
        }
        setTyped("");
        setLanded(true);
        setPhase("landed");
        if (i === 0) {
          // 오늘 화면에서 체크하면 연속 기록이 붙는다
          await sleep(700, s);
          setChecked(true);
          await sleep(SHOW_RESULT_MS - 700, s);
        } else {
          await sleep(SHOW_RESULT_MS, s);
        }
      }
    } catch (err) {
      if (!isAbort(err)) throw err;
    }
  }, [fly, typeOut]);

  // 보일 때만 돈다: 화면에 들어오면 멈췄던 예시부터, 나가거나 탭이 가려지면 멈춘다
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let visible = false;
    const sync = () => {
      const on = visible && document.visibilityState === "visible";
      if (on && !runRef.current) void play();
      if (!on && runRef.current) {
        runRef.current.abort();
        runRef.current = null;
      }
    };
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((e) => e.isIntersecting);
        sync();
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      runRef.current?.abort();
      runRef.current = null;
    };
  }, [play]);

  const cur = SCENES[scene];
  const caret = phase === "idle" || phase === "typing" || phase === "ready";
  const showCard = phase === "card" || phase === "confirm";
  const head = viewHead(cur.view, dates, landed, checked);

  return (
    <figure data-slot="product-preview" className="relative min-w-0">
      <div ref={rootRef} aria-hidden className="relative rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] p-4 md:p-5">
        {/* 빠른 추가 입력창 */}
        <div className="flex h-12 items-center gap-2.5 rounded-[10px] border border-[var(--ink-rule)] bg-[var(--ink-paper)] px-3">
          <kbd className="shrink-0 rounded border border-[var(--ink-rule)] px-1.5 text-[12px] text-[var(--ink-muted)]">⌘K</kbd>
          <span className="relative min-w-0 flex-1 truncate text-[16px] text-[var(--ink-ink)]">
            {phase === "thinking" ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Sparkles className="hero-pulse size-4" /> AI가 정리하는 중
              </span>
            ) : (
              <>
                <span ref={textRef} className={phase === "flying" && !cur.viaAi ? "invisible" : undefined}>
                  {typed && !showCard && <Highlighted text={typed} />}
                </span>
                {caret && <span className="hero-caret ml-px inline-block h-[1.1em] w-px translate-y-[3px] bg-[var(--ink-ink)]" />}
              </>
            )}
          </span>
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[12px] font-semibold transition-[transform,background-color,color] duration-150 ${
              phase === "enter"
                ? "translate-y-px border-[var(--ink-ink)] bg-[var(--ink-ink)] text-[var(--ink-paper)]"
                : phase === "ready"
                  ? "border-[var(--ink-ink)] text-[var(--ink-ink)]"
                  : "border-[var(--ink-rule)] text-[var(--ink-muted)]"
            }`}
          >
            Enter
          </span>
        </div>

        {/* AI 제안 카드 (애매한 문장). 떠 있는 것이라 그림자를 쓴다 */}
        <div
          ref={cardRef}
          className={`absolute inset-x-4 top-[4.25rem] z-10 rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper)] p-3.5 shadow-[0_20px_40px_oklch(20%_0_0/0.16)] transition-[opacity,transform] duration-200 md:inset-x-5 md:top-[4.75rem] ${
            showCard ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 items-center rounded-md bg-event-soft px-1.5 text-[12px] font-semibold text-event">종일 일정</span>
            <span className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)]">
              <Sparkles className="size-3" /> AI 제안
            </span>
          </div>
          <p className="mt-2 text-[16px] font-semibold text-[var(--ink-ink)]">여자친구와 데이트</p>
          <p className="mt-0.5 text-[13px] tabular text-[var(--ink-muted)]">{dates?.xmasLabel ?? "12월 25일"} · 종일</p>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`inline-flex h-8 items-center rounded-[10px] px-3 text-[13px] font-semibold transition-[transform,opacity] duration-150 ${
                phase === "confirm" ? "translate-y-px bg-[var(--ink-ink)] text-[var(--ink-paper)] opacity-80" : "bg-[var(--ink-ink)] text-[var(--ink-paper)]"
              }`}
            >
              만들기
            </span>
            <span className="inline-flex h-8 items-center rounded-[10px] border border-[var(--ink-rule)] px-3 text-[13px] text-[var(--ink-ink)]">고치기</span>
          </div>
        </div>

        {/* 결과 화면: 오늘 / 목록(습관·할 일) / 캘린더 일 / 월 */}
        <div className="mt-4 overflow-hidden rounded-[10px] border border-[var(--ink-rule)] bg-[var(--ink-paper)]">
          <div className="flex items-center justify-between border-b border-[var(--ink-rule)] px-3 py-2.5">
            <span className="text-[14px] font-semibold text-[var(--ink-ink)]">{head.title}</span>
            <span className="text-[13px] tabular text-[var(--ink-muted)]">{head.sub}</span>
          </div>
          <div className="relative" style={{ height: BODY_H }}>
            <div key={cur.view} className="hero-fade absolute inset-0">
              {cur.view === "today" && <TodayView slotRef={slotRef} landed={landed} checked={checked} />}
              {cur.view === "habits" && <HabitsView dates={dates} slotRef={slotRef} landed={landed} checked={checked} />}
              {cur.view === "tasks" && <TasksView dates={dates} slotRef={slotRef} landed={landed} checked={checked} />}
              {cur.view === "day" && <DayView slotRef={slotRef} landed={landed} />}
              {cur.view === "month" && <MonthView dates={dates} slotRef={slotRef} landed={landed} />}
            </div>
          </div>
        </div>

        {/* 날아가는 유령 */}
        <div
          ref={ghostRef}
          className={`pointer-events-none absolute z-20 flex origin-top-left items-center overflow-hidden rounded-md border-l-[3px] px-1.5 text-[12px] font-medium text-[var(--ink-ink)] ${GHOST_CLASS[ghost.kind]} ${phase === "flying" ? "" : "invisible"}`}
        >
          <span className="truncate">{ghost.label}</span>
        </div>
      </div>

      <figcaption className="sr-only">
        빠른 추가 창에 말하듯 적고 Enter를 누르면 바로 들어가요. “매일 아침 8시 영양제”는 습관이 되어 오늘 하루 흐름 8시에 들어가고 체크하면 연속 기록이 쌓여요. “화목 저녁 7시
        헬스”는 화요일과 목요일 저녁 7시 습관, “금요일까지 자격증 1과목 정리”는 금요일 마감 할 일, “오늘 오후 3시 치과”는 오늘 15시 일정이 돼요. “12/25 여자친구와 데이트”처럼 종류가
        애매한 문장은 AI가 종일 일정 카드로 제안하고, 만들기를 누르면 12월 달력의 25일 칸에 들어가요.
      </figcaption>
    </figure>
  );
}

function viewHead(view: View, dates: Dates | null, landed: boolean, checked: boolean): { title: string; sub: string } {
  if (view === "today") return { title: "오늘", sub: dates?.todayLabel ?? "" };
  if (view === "habits") return { title: "목록", sub: `습관 ${landed ? 4 : 3}개` };
  if (view === "tasks") {
    // lists-screen 의 "남은 할 일" = 남은 할 일 + 오늘 아직 안 한 습관
    const open = 1 + (landed ? 1 : 0) + (checked ? 0 : 1) + (dates?.gymToday ? 1 : 0);
    return { title: "목록", sub: `남은 할 일 ${open}개` };
  }
  if (view === "day") return { title: "오늘", sub: dates?.todayLabel ?? "" };
  return { title: dates?.monthTitle ?? "12월", sub: "월" };
}

/** 입력 중인 글을 실제 파서로 읽어 날짜·시각·반복·마감을 칠한다 (빠른 추가와 같은 방식) */
function Highlighted({ text }: { text: string }) {
  const parsed = parseKoreanInput(text, new Date());
  const out: React.ReactNode[] = [];
  let i = 0;
  for (const s of parsed.spans) {
    // 파서 구간은 뒤 띄어쓰기까지 잡기도 해서, 칠할 때는 글자만
    const end = s.start + text.slice(s.start, s.end).trimEnd().length;
    if (s.start > i) out.push(text.slice(i, s.start));
    out.push(
      <mark key={s.start} className={`rounded px-0.5 ${SPAN_CLASS[s.type]}`}>
        {text.slice(s.start, end)}
      </mark>,
    );
    i = end;
  }
  if (i < text.length) out.push(text.slice(i));
  return <>{out}</>;
}

type SlotRef = React.RefObject<HTMLDivElement | null>;

/** 장면 1: 오늘 화면 (습관 묶음 + 하루 흐름) */
function TodayView({ slotRef, landed, checked }: { slotRef: SlotRef; landed: boolean; checked: boolean }) {
  return (
    <div className="flex h-full flex-col gap-3 px-3 py-2.5">
      <div>
        <GroupTitle title="습관" count={landed ? 1 : 0} />
        {landed ? (
          <div className="hero-settle">
            <HabitLine title="영양제" meta="08:00" done={checked} streak={checked ? 1 : 0} />
          </div>
        ) : (
          <p className="flex min-h-10 items-center text-[13px] text-[var(--ink-muted)]">오늘 할 습관이 없어요</p>
        )}
      </div>
      <div>
        <GroupTitle title="하루 흐름" />
        <div className="relative mt-1.5 ml-12 border-l border-[var(--ink-rule)]">
          <div ref={slotRef} className="h-[34px]">
            {landed && (
              <div className="hero-settle">
                <FlowRow time="08:00" title="영양제" kind="habit" done={checked} />
              </div>
            )}
          </div>
          <FlowRow time="13:00" title="팀 회의" kind="event" google end="14:00" />
          <FlowRow time="19:30" title="저녁 약속" kind="event" end="21:00" />
          <FlowRow time="22:30" title="스트레칭" kind="habit" />
        </div>
      </div>
    </div>
  );
}

/** 장면 2: 목록 › 습관 */
function HabitsView({ dates, slotRef, landed, checked }: { dates: Dates | null; slotRef: SlotRef; landed: boolean; checked: boolean }) {
  return (
    <div className="flex h-full flex-col gap-2 px-3 py-2.5">
      <Tabs active="habit" />
      <div>
        <HabitLine variant="list" title="영양제" meta="매일 · 08:00" done={checked} streak={checked ? 1 : 0} />
        <HabitLine variant="list" title="책 20쪽" meta="평일 · 21:00" streak={6} />
        <HabitLine variant="list" title="스트레칭" meta="매일 · 22:30" streak={12} />
        <div ref={slotRef} className="min-h-10">
          {landed && (
            <div className="hero-settle">
              <HabitLine variant="list" title="헬스" meta={dates?.gymRule ?? "매주 화·목 · 19:00"} rest={!dates?.gymToday} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 장면 3: 목록 › 할 일 (오늘 묶음엔 오늘 할 습관이 같이 들어간다) */
function TasksView({ dates, slotRef, landed, checked }: { dates: Dates | null; slotRef: SlotRef; landed: boolean; checked: boolean }) {
  const dueToday = dates ? dates.dueKey === dates.todayKey : false;
  const task = (
    <div ref={slotRef} className="min-h-10">
      {landed && (
        <div className="hero-settle">
          <TaskLine title="자격증 1과목 정리" due={dates?.dueLabel ?? "금요일까지"} />
        </div>
      )}
    </div>
  );
  return (
    <div className="flex h-full flex-col gap-2 px-3 py-2.5">
      <Tabs active="task" />
      <div>
        <GroupTitle title="오늘" count={1 + (dates?.gymToday ? 1 : 0) + (dueToday && landed ? 1 : 0)} />
        <HabitLine variant="compact" title="영양제" meta="08:00" done={checked} streak={checked ? 1 : 0} />
        {dates?.gymToday && <HabitLine variant="compact" title="헬스" meta="19:00" />}
        {dueToday && task}
      </div>
      {/* 앞으로 묶음엔 원래 있던 할 일이 하나 있어서, 빈 칸 없이 새 할 일이 그 위에 들어온다 */}
      <div>
        <GroupTitle title="앞으로" count={1 + (!dueToday && landed ? 1 : 0)} />
        {!dueToday && task}
        <TaskLine title="여행 숙소 예약" due="다음 주까지" />
      </div>
    </div>
  );
}

/** 장면 4: 캘린더 오늘 (일 보기) */
function DayView({ slotRef, landed }: { slotRef: SlotRef; landed: boolean }) {
  return (
    <div className="relative h-full px-3 py-2">
      {HOURS.map((h, i) => (
        <div key={h} className="absolute inset-x-3 flex items-start gap-2" style={{ top: 8 + i * ROW }}>
          <span className="w-10 shrink-0 -translate-y-2 text-right text-[12px] tabular text-[var(--ink-muted)]">{h}:00</span>
          <span className="flex-1 border-t border-[var(--ink-rule-2)]" />
        </div>
      ))}
      <Block style={{ top: 10, height: ROW - 4 }} title="팀 회의" time="13:00–14:00" google />
      <Block style={{ top: 8 + (17 - HOURS[0]) * ROW + 2, height: ROW * 1.5 - 4 }} title="디자인 리뷰" time="17:00–18:30" google />
      <div ref={slotRef} className="absolute right-3 left-[3.75rem]" style={{ top: 8 + (TARGET_HOUR - HOURS[0]) * ROW + 2, height: ROW - 4 }}>
        {landed && <Block title="치과" time="15:00–16:00" settle />}
      </div>
    </div>
  );
}

/** 장면 5: 월 달력 */
function MonthView({ dates, slotRef, landed }: { dates: Dates | null; slotRef: SlotRef; landed: boolean }) {
  const weeks = dates ? dates.cells.length / 7 : 5;
  return (
    <div className="flex h-full flex-col px-2 pt-1.5 pb-2">
      <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-[var(--ink-muted)]">
        {["월", "화", "수", "목", "금", "토", "일"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7 gap-px overflow-hidden rounded-md bg-[var(--ink-rule-2)]" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {(dates?.cells ?? Array.from({ length: 35 }, () => null)).map((key, i) => {
          const day = key ? parseDateKey(key).day : null;
          const isToday = key === dates?.todayKey;
          const isTarget = key === dates?.xmasKey;
          return (
            <div key={i} className="relative min-w-0 bg-[var(--ink-paper)] px-1 pt-0.5">
              {day && (
                <span
                  className={`inline-flex size-[18px] items-center justify-center rounded-full text-[11px] tabular ${isToday ? "bg-now font-semibold text-white" : "text-[var(--ink-ink-2)]"}`}
                >
                  {day}
                </span>
              )}
              {isTarget && (
                <div ref={slotRef} className="absolute inset-x-0.5 bottom-0.5 h-[15px]">
                  {landed && <MonthChip title="데이트" settle />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
