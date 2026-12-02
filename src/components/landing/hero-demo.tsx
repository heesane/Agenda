"use client";
// 소개 페이지 히어로 장면: ⌘K 빠른 추가에 "오늘 오후 3시 치과"를 치고 Enter → 글이 날아가 오늘 캘린더 15:00 칸에 들어간다.
// 앱의 실제 동작(quick-add-dialog: 날짜·시각 하이라이트, Enter 로 AI 없이 바로 저장)을 그대로 보여 주는 견본이다.
// - 한 번만 재생하고 "다시 보기" 버튼을 둔다 (끝없이 도는 움직임 금지)
// - prefers-reduced-motion 이면 움직이지 않고 끝난 화면만 보여 준다
// - 그림 부분은 aria-hidden, 내용은 sr-only 문장으로 전한다
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { koWeekday, parseDateKey, toDateKey } from "@shared/time.ts";
import { GoogleMark } from "@/components/common/google-mark";

const TEXT = "오늘 오후 3시 치과";
/** 빠른 추가 파서가 잡는 구간 (parse-ko 와 같은 결과): 날짜 "오늘", 시각 "오후 3시" */
const SPANS: { start: number; end: number }[] = [
  { start: 0, end: 2 },
  { start: 3, end: 8 },
];
const HOURS = [13, 14, 15, 16, 17];
const ROW = 40; // 한 시간 높이(px)
const TARGET_HOUR = 15;

type Phase = "idle" | "typing" | "ready" | "enter" | "flying" | "done";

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
/** 화면에 차례로 보일 문자열들 */
function typingFrames(text: string): string[] {
  const frames: string[] = [];
  let done = "";
  for (const ch of text) {
    for (const step of composeSteps(ch)) frames.push(done + step);
    done += ch;
  }
  return frames;
}
const FRAMES = typingFrames(TEXT);

const noopSubscribe = () => () => {};
let cachedLabel: string | null = null;
/** "12월 2일 (수)". 같은 문자열을 돌려줘야 useSyncExternalStore 가 다시 그리지 않는다 */
function todayLabel(): string {
  if (!cachedLabel) {
    const key = toDateKey(new Date());
    const { month, day } = parseDateKey(key);
    cachedLabel = `${month}월 ${day}일 (${koWeekday(key)})`;
  }
  return cachedLabel;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

export function HeroDemo({ replayLabel }: { replayLabel: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const today = useSyncExternalStore(noopSubscribe, todayLabel, () => null);
  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<AbortController | null>(null);

  /** 입력한 글 자리에서 15:00 칸까지 날아가는 유령 요소 (FLIP) */
  const fly = useCallback(async (signal: AbortSignal) => {
    const root = rootRef.current;
    const from = textRef.current;
    const to = slotRef.current;
    const ghost = ghostRef.current;
    if (!root || !from || !to || !ghost) return;
    const r = root.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    ghost.style.left = `${b.left - r.left}px`;
    ghost.style.top = `${b.top - r.top}px`;
    ghost.style.width = `${b.width}px`;
    ghost.style.height = `${b.height}px`;
    const sx = a.width / b.width;
    const sy = a.height / b.height;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    setPhase("flying");
    const anim = ghost.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 1, borderRadius: "6px" },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 28}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2})`, opacity: 1, offset: 0.45 },
        { transform: "translate(0, 0) scale(1, 1)", opacity: 1, borderRadius: "8px" },
      ],
      { duration: 680, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)", fill: "forwards" },
    );
    signal.addEventListener("abort", () => anim.cancel());
    await anim.finished;
    anim.cancel();
  }, []);

  const play = useCallback(async () => {
    runRef.current?.abort();
    const ctrl = new AbortController();
    runRef.current = ctrl;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setTyped("");
      setPhase("done");
      return;
    }
    try {
      setTyped("");
      setPhase("idle");
      await sleep(700, ctrl.signal);
      setPhase("typing");
      for (const frame of FRAMES) {
        setTyped(frame);
        // 띄어쓰기 뒤와 낱자 사이 간격을 조금씩 다르게 해서 사람이 치는 것처럼
        await sleep(frame.endsWith(" ") ? 170 : 55 + Math.random() * 70, ctrl.signal);
      }
      setPhase("ready");
      await sleep(650, ctrl.signal);
      setPhase("enter");
      await sleep(160, ctrl.signal);
      await fly(ctrl.signal);
      setTyped("");
      setPhase("done");
    } catch (err) {
      if ((err as Error).name !== "AbortError") throw err;
    }
  }, [fly]);

  useEffect(() => {
    // 화면에 보일 때 한 번 재생
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void play();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      runRef.current?.abort();
    };
  }, [play]);

  const landed = phase === "done";
  const typing = phase === "typing" || phase === "ready" || phase === "idle";

  return (
    <figure data-slot="product-preview" className="relative flex min-w-0 flex-col gap-4">
      <div ref={rootRef} aria-hidden className="relative rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] p-4 md:p-5">
        {/* 빠른 추가 입력창 */}
        <div className="flex h-12 items-center gap-2.5 rounded-[10px] border border-[var(--ink-rule)] bg-[var(--ink-paper)] px-3">
          <kbd className="shrink-0 rounded border border-[var(--ink-rule)] px-1.5 text-[12px] text-[var(--ink-muted)]">⌘K</kbd>
          <span className="relative min-w-0 flex-1 truncate text-[16px] text-[var(--ink-ink)]">
            <span ref={textRef} className={phase === "flying" ? "invisible" : undefined}>
              {typed ? <Highlighted text={typed} /> : !landed && phase !== "flying" ? null : null}
            </span>
            {typing && <span className="hero-caret ml-px inline-block h-[1.1em] w-px translate-y-[3px] bg-[var(--ink-ink)]" />}
            {!typed && phase !== "typing" && <span className="text-[var(--ink-muted)]">{landed ? "일정을 더 적어 보세요" : ""}</span>}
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

        {/* 오늘 캘린더 */}
        <div className="mt-4 rounded-[10px] border border-[var(--ink-rule)] bg-[var(--ink-paper)]">
          <div className="flex items-center justify-between border-b border-[var(--ink-rule)] px-3 py-2.5">
            <span className="text-[14px] font-semibold text-[var(--ink-ink)]">오늘</span>
            <span className="text-[13px] tabular text-[var(--ink-muted)]">{today ?? ""}</span>
          </div>
          <div className="relative px-3 py-2" style={{ height: HOURS.length * ROW + 16 }}>
            {HOURS.map((h, i) => (
              <div key={h} className="absolute inset-x-3 flex items-start gap-2" style={{ top: 8 + i * ROW }}>
                <span className="w-10 shrink-0 -translate-y-2 text-right text-[12px] tabular text-[var(--ink-muted)]">{h}:00</span>
                <span className="flex-1 border-t border-[var(--ink-rule-2)]" />
              </div>
            ))}
            {/* 원래 있던 Google 일정 */}
            <Block top={8 + 0 * ROW} height={ROW - 4} title="팀 회의" time="13:00–14:00" google />
            {/* 들어갈 자리 */}
            <div ref={slotRef} className="absolute right-3 left-[3.75rem]" style={{ top: 8 + (TARGET_HOUR - HOURS[0]) * ROW + 2, height: ROW - 4 }}>
              {landed && <Block title="치과" time="15:00–16:00" settle />}
            </div>
          </div>
        </div>

        {/* 날아가는 유령 */}
        <div
          ref={ghostRef}
          className={`pointer-events-none absolute flex origin-top-left items-center overflow-hidden border-l-[3px] border-event bg-event-soft px-2 text-[13px] font-medium text-[var(--ink-ink)] ${phase === "flying" ? "" : "invisible"}`}
        >
          치과
        </div>
      </div>

      <figcaption className="sr-only">
        빠른 추가 창에 “오늘 오후 3시 치과”를 적고 Enter 를 누르면, 오늘 캘린더 15시 칸에 치과 일정이 바로 들어가요.
      </figcaption>
      <button
        type="button"
        onClick={() => void play()}
        className={`inline-flex min-h-11 items-center gap-1.5 self-end rounded-[10px] px-3 text-[14px] text-[var(--ink-muted)] transition-opacity duration-200 hover:text-[var(--ink-ink)] ${landed ? "opacity-100" : "pointer-events-none opacity-0"}`}
        tabIndex={landed ? 0 : -1}
      >
        <RotateCcw className="size-4" aria-hidden /> {replayLabel}
      </button>
    </figure>
  );
}

function Highlighted({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let i = 0;
  for (const s of SPANS) {
    if (i < s.start) out.push(text.slice(i, Math.min(s.start, text.length)));
    if (text.length <= s.start) break;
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
    i = s.end;
  }
  if (i < text.length) out.push(text.slice(i));
  return <>{out}</>;
}

function Block({ title, time, google, settle, top, height }: { title: string; time: string; google?: boolean; settle?: boolean; top?: number; height?: number }) {
  const positioned = top !== undefined;
  return (
    <div
      className={`${positioned ? "absolute right-3 left-[3.75rem]" : "h-full"} flex items-center gap-1.5 overflow-hidden rounded-lg border-l-[3px] border-event bg-event-soft px-2 ${settle ? "hero-settle" : ""}`}
      style={positioned ? { top: top + 2, height } : undefined}
    >
      {google && <GoogleMark className="size-3" title="Google 캘린더 일정" />}
      <span className="truncate text-[13px] font-medium text-[var(--ink-ink)]">{title}</span>
      <span className="ml-auto shrink-0 text-[12px] tabular text-event">{time}</span>
    </div>
  );
}
