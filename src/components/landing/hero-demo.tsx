"use client";
// 소개 페이지 히어로 장면. 앱의 실제 ⌘K 빠른 추가 흐름 두 가지를 차례로 보여 준다.
//  1) "오늘 오후 3시 치과"   → 날짜·시각을 규칙으로 읽어 바로 저장 → 오늘 일정표 15:00 칸으로 날아간다
//  2) "12/25일 여자친구와 데이트" → 종류가 애매해서(parse-ko ambiguous) AI 가 종일 일정 카드로 제안 → 만들기 → 월 달력 25일 칸으로
// - 두 장면이 끝나면 잠깐 멈췄다가 처음부터 반복한다 (2026-12-02 Ted). 화면 밖이거나 탭이 가려지면 멈춘다
// - prefers-reduced-motion 이면 움직이지 않고 마지막 화면만 보여 준다
// - 그림 부분은 aria-hidden, 내용은 sr-only 문장으로 전한다
import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { addDaysToKey, koWeekday, parseDateKey, toDateKey } from "@shared/time.ts";
import { GoogleMark } from "@/components/common/google-mark";

interface Scene {
  text: string;
  /** 빠른 추가 파서가 날짜·시각으로 잡는 구간 (parse-ko 결과와 같게) */
  spans: { start: number; end: number }[];
  view: "day" | "month";
  /** AI 를 거치는지 (애매한 문장) */
  viaAi: boolean;
}
const SCENES: Scene[] = [
  { text: "오늘 오후 3시 치과", spans: [{ start: 0, end: 2 }, { start: 3, end: 8 }], view: "day", viaAi: false },
  { text: "12/25일 여자친구와 데이트", spans: [{ start: 0, end: 6 }], view: "month", viaAi: true },
];

const HOURS = [13, 14, 15, 16, 17];
const ROW = 40;
const TARGET_HOUR = 15;
const BODY_H = HOURS.length * ROW + 16; // 일·월 보기 높이를 같게 해서 바꿀 때 흔들리지 않게

type Phase = "idle" | "typing" | "ready" | "enter" | "thinking" | "card" | "confirm" | "flying" | "landed";

// ── 한글 조합 단계: "늘" → ["ㄴ", "느", "늘"] ──────────────────────────────
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function composeSteps(ch: string): string[] {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return [ch];
  const t = code % 28;
  const v = Math.floor(code / 28) % 21;
  const l = Math.floor(code / 28 / 21);
  const open = String.fromCharCode(0xac00 + (l * 21 + v) * 28);
  return t ? [CHO[l], open, ch] : [CHO[l], ch];
}
function typingFrames(text: string): string[] {
  const frames: string[] = [];
  let done = "";
  for (const ch of text) {
    for (const step of composeSteps(ch)) frames.push(done + step);
    done += ch;
  }
  return frames;
}

// ── 날짜 (브라우저에서만 계산, 서버 렌더에선 비움) ────────────────────────────
interface Dates {
  todayLabel: string;
  /** 다가오는 12월 25일 */
  xmasKey: string;
  xmasLabel: string;
  monthTitle: string;
  /** 월 달력 칸 (앞뒤 빈칸은 null) */
  cells: (string | null)[];
  todayKey: string;
}
const noopSubscribe = () => () => {};
let cachedDates: Dates | null = null;
function getDates(): Dates {
  if (cachedDates) return cachedDates;
  const todayKey = toDateKey(new Date());
  const t = parseDateKey(todayKey);
  const year = t.month === 12 && t.day > 25 ? t.year + 1 : t.year;
  const xmasKey = `${year}-12-25`;
  const first = `${year}-12-01`;
  // 월요일 시작 달력
  const firstDow = (new Date(`${first}T12:00:00+09:00`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: firstDow }, () => null);
  for (let d = 0; d < 31; d++) cells.push(addDaysToKey(first, d));
  while (cells.length % 7) cells.push(null);
  cachedDates = {
    todayKey,
    todayLabel: `${t.month}월 ${t.day}일 (${koWeekday(todayKey)})`,
    xmasKey,
    xmasLabel: `12월 25일 (${koWeekday(xmasKey)})`,
    monthTitle: `${year}년 12월`,
    cells,
  };
  return cachedDates;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

export function HeroDemo() {
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [landed, setLanded] = useState<[boolean, boolean]>([false, false]);
  const [finished, setFinished] = useState(false);
  const dates = useSyncExternalStore(noopSubscribe, getDates, () => null);

  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const daySlotRef = useRef<HTMLDivElement>(null);
  const monthSlotRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const [ghostLabel, setGhostLabel] = useState("");
  const runRef = useRef<AbortController | null>(null);

  /** from 자리에서 to 자리로 유령 요소를 날린다 (FLIP) */
  const fly = useCallback(async (from: HTMLElement, to: HTMLElement, label: string, signal: AbortSignal) => {
    const root = rootRef.current;
    const ghost = ghostRef.current;
    if (!root || !ghost) return;
    setGhostLabel(label);
    const r = root.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    Object.assign(ghost.style, { left: `${b.left - r.left}px`, top: `${b.top - r.top}px`, width: `${b.width}px`, height: `${b.height}px` });
    const sx = a.width / b.width;
    const sy = a.height / b.height;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    setPhase("flying");
    const anim = ghost.animate(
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
      // 띄어쓰기 뒤와 낱자 사이 간격을 조금씩 다르게 해서 사람이 치는 것처럼
      await sleep(frame.endsWith(" ") ? 170 : 50 + Math.random() * 65, signal);
    }
  }, []);

  const play = useCallback(async () => {
    runRef.current?.abort();
    const ctrl = new AbortController();
    runRef.current = ctrl;
    const s = ctrl.signal;
    setFinished(false);
    setTyped("");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setScene(1);
      setLanded([true, true]);
      setPhase("landed");
      setFinished(true);
      return;
    }
    try {
      // 멈출 때까지 두 장면을 반복한다
      for (;;) {
        // ── 장면 1: 규칙으로 바로 저장
        setFinished(false);
        setTyped("");
        setScene(0);
        setLanded([false, false]);
        setPhase("idle");
        await sleep(700, s);
        await typeOut(SCENES[0].text, s);
        setPhase("ready");
        await sleep(600, s);
        setPhase("enter");
        await sleep(160, s);
        if (textRef.current && daySlotRef.current) await fly(textRef.current, daySlotRef.current, "치과", s);
        setTyped("");
        setLanded([true, false]);
        setPhase("landed");
        await sleep(1500, s);

        // ── 장면 2: 애매한 문장 → AI 카드 → 만들기 → 월 달력
        setScene(1);
        setPhase("idle");
        await sleep(450, s);
        await typeOut(SCENES[1].text, s);
        setPhase("ready");
        await sleep(600, s);
        setPhase("enter");
        await sleep(160, s);
        setPhase("thinking");
        await sleep(900, s);
        setPhase("card");
        await sleep(1100, s);
        setPhase("confirm");
        await sleep(220, s);
        if (cardRef.current && monthSlotRef.current) await fly(cardRef.current, monthSlotRef.current, "데이트", s);
        setTyped("");
        setLanded([true, true]);
        setPhase("landed");
        setFinished(true);
        await sleep(2800, s);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") throw err;
    }
  }, [fly, typeOut]);

  // 보일 때만 돈다: 화면에 들어오면 처음부터, 나가거나 탭이 가려지면 멈춘다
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
                  {typed && phase !== "card" && phase !== "confirm" && <Highlighted text={typed} spans={cur.spans} />}
                </span>
                {caret && <span className="hero-caret ml-px inline-block h-[1.1em] w-px translate-y-[3px] bg-[var(--ink-ink)]" />}
                {finished && <span className="text-[var(--ink-muted)]">일정을 더 적어 보세요</span>}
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

        {/* AI 제안 카드 (장면 2). 떠 있는 것이라 그림자를 쓴다 */}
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

        {/* 캘린더: 장면 1 은 오늘 일정표, 장면 2 는 월 달력 */}
        <div className="mt-4 overflow-hidden rounded-[10px] border border-[var(--ink-rule)] bg-[var(--ink-paper)]">
          <div className="flex items-center justify-between border-b border-[var(--ink-rule)] px-3 py-2.5">
            <span className="text-[14px] font-semibold text-[var(--ink-ink)]">{cur.view === "day" ? "오늘" : (dates?.monthTitle ?? "12월")}</span>
            <span className="text-[13px] tabular text-[var(--ink-muted)]">{cur.view === "day" ? (dates?.todayLabel ?? "") : "월"}</span>
          </div>
          <div className="relative" style={{ height: BODY_H }}>
            <div key={cur.view} className="hero-fade absolute inset-0">
              {cur.view === "day" ? (
                <DayView slotRef={daySlotRef} landed={landed[0]} />
              ) : (
                <MonthView dates={dates} slotRef={monthSlotRef} landed={landed[1]} />
              )}
            </div>
          </div>
        </div>

        {/* 날아가는 유령 */}
        <div
          ref={ghostRef}
          className={`pointer-events-none absolute z-20 flex origin-top-left items-center overflow-hidden rounded-md border-l-[3px] border-event bg-event-soft px-1.5 text-[12px] font-medium text-[var(--ink-ink)] ${phase === "flying" ? "" : "invisible"}`}
        >
          <span className="truncate">{ghostLabel}</span>
        </div>
      </div>

      <figcaption className="sr-only">
        빠른 추가 창에 “오늘 오후 3시 치과”를 적고 Enter 를 누르면 오늘 일정표 15시 칸에 바로 들어가요. “12/25일 여자친구와 데이트”처럼 종류가 애매한 문장은 AI 가 종일 일정
        카드로 제안하고, 만들기를 누르면 12월 달력의 25일 칸에 들어가요.
      </figcaption>
    </figure>
  );
}

function Highlighted({ text, spans }: { text: string; spans: Scene["spans"] }) {
  const out: React.ReactNode[] = [];
  let i = 0;
  for (const s of spans) {
    if (text.length <= s.start) break;
    if (i < s.start) out.push(text.slice(i, s.start));
    const part = text.slice(s.start, Math.min(s.end, text.length));
    // 구간을 다 친 뒤에만 인식된 것으로 칠한다 (실제 파서처럼)
    out.push(
      text.length >= s.end ? (
        <mark key={s.start} className="rounded bg-event-soft px-0.5 text-event">
          {part}
        </mark>
      ) : (
        part
      ),
    );
    i = Math.min(s.end, text.length);
  }
  if (i < text.length) out.push(text.slice(i));
  return <>{out}</>;
}

function DayView({ slotRef, landed }: { slotRef: React.RefObject<HTMLDivElement | null>; landed: boolean }) {
  return (
    <div className="relative h-full px-3 py-2">
      {HOURS.map((h, i) => (
        <div key={h} className="absolute inset-x-3 flex items-start gap-2" style={{ top: 8 + i * ROW }}>
          <span className="w-10 shrink-0 -translate-y-2 text-right text-[12px] tabular text-[var(--ink-muted)]">{h}:00</span>
          <span className="flex-1 border-t border-[var(--ink-rule-2)]" />
        </div>
      ))}
      <Block style={{ top: 10, height: ROW - 4 }} title="팀 회의" time="13:00–14:00" google />
      <div ref={slotRef} className="absolute right-3 left-[3.75rem]" style={{ top: 8 + (TARGET_HOUR - HOURS[0]) * ROW + 2, height: ROW - 4 }}>
        {landed && <Block title="치과" time="15:00–16:00" settle />}
      </div>
    </div>
  );
}

function MonthView({ dates, slotRef, landed }: { dates: Dates | null; slotRef: React.RefObject<HTMLDivElement | null>; landed: boolean }) {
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
                  {landed && (
                    <div className="hero-settle flex h-full items-center overflow-hidden rounded-[4px] border-l-2 border-event bg-event-soft px-1 text-[10px] font-medium text-[var(--ink-ink)]">
                      <span className="truncate">데이트</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Block({ title, time, google, settle, style }: { title: string; time: string; google?: boolean; settle?: boolean; style?: React.CSSProperties }) {
  return (
    <div
      className={`${style ? "absolute right-3 left-[3.75rem]" : "h-full"} flex items-center gap-1.5 overflow-hidden rounded-lg border-l-[3px] border-event bg-event-soft px-2 ${settle ? "hero-settle" : ""}`}
      style={style}
    >
      {google && <GoogleMark className="size-3" title="Google 캘린더 일정" />}
      <span className="truncate text-[13px] font-medium text-[var(--ink-ink)]">{title}</span>
      <span className="ml-auto shrink-0 text-[12px] tabular text-event">{time}</span>
    </div>
  );
}
