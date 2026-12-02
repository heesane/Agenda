"use client";
// 로그인 화면 왼쪽: 오늘 날짜와 지금 시각 언저리의 하루 흐름을 흐릿하게 보여 준다.
// 로그인 전이라 실제 항목은 없다. 블록은 글자 없는 모양만 두고 지어낸 일정 이름은 넣지 않는다.
//
// 움직임 (키프레임은 globals.css 의 login-*):
// 1. 블록이 위에서부터 차례로 떠오른다
// 2. 지금 선이 창 맨 위에서 현재 시각까지 내려온다. 선이 지나간 블록은 그 순간 흐려지고,
//    지나간 습관·할 일에는 체크가 그려진다
// 3. 그 뒤로는 지금 점이 천천히 숨 쉰다
// 이 한 바퀴를 CYCLE_MS 마다 되풀이하고, 화면에 MAX_MS 넘게 머물면 마지막 모습에서 멈춘다.
// 탭이 가려져 있을 때는 되풀이하지 않는다.
// 시스템의 "동작 줄이기"를 켜면 되풀이하지 않고 마지막 모습만 보인다 (.login-motion).
import { useEffect, useState, type CSSProperties } from "react";
import { koWeekday, parseDateKey, toDateKey, zonedParts } from "@shared/time.ts";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";

const HOURS = 8; // 보여 줄 시간 폭
const HOUR_PX = 64;

const ENTER_STAGGER = 70; // 블록끼리 떠오르는 간격(ms)
const SWEEP_DELAY = 650; // 블록이 다 뜬 뒤 선이 출발
const SWEEP_MS = 1500;
const SWEEP_EASE: [number, number, number, number] = [0.45, 0, 0.2, 1];
const SWEEP_END = SWEEP_DELAY + SWEEP_MS;

const CYCLE_MS = 10_000; // 한 바퀴 (연출 약 2.7초 + 숨 쉬는 시간)
const FADE_MS = 450; // 다음 바퀴 전에 사라지는 시간
const MAX_MS = 2 * 60_000; // 이만큼 머물면 멈춘다

type Kind = "event" | "task" | "habit";
// 창 시작에서 몇 시간 뒤(at), 얼마 동안(dur, 일정만), 폭(%)
const SHAPES: { kind: Kind; at: number; dur?: number; width: number }[] = [
  { kind: "event", at: 0.5, dur: 1, width: 72 },
  { kind: "habit", at: 2, width: 44 },
  { kind: "event", at: 2.75, dur: 1.5, width: 86 },
  { kind: "task", at: 4.75, width: 52 },
  { kind: "event", at: 5.5, dur: 1, width: 60 },
  { kind: "habit", at: 7.1, width: 38 },
];

/** cubic-bezier 이징에서 진행도가 progress 에 닿는 시간 비율 (선이 블록을 지나는 순간을 맞추려고) */
function timeAtProgress(progress: number, [x1, y1, x2, y2] = SWEEP_EASE): number {
  const bez = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bez(mid, y1, y2) < progress) lo = mid;
    else hi = mid;
  }
  return bez((lo + hi) / 2, x1, x2);
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 연출 되풀이: cycle 이 바뀌면 타임라인을 새로 그린다. MAX_MS 가 지나면 stopped */
function useLoop() {
  const [cycle, setCycle] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        // 다음 바퀴가 끝나기 전에 한도를 넘으면 지금 모습에서 멈춘다
        if (Date.now() - startedAt + CYCLE_MS > MAX_MS) return setStopped(true);
        if (document.hidden) return next();
        setLeaving(true);
        timer = setTimeout(() => {
          setCycle((c) => c + 1);
          setLeaving(false);
          next();
        }, FADE_MS);
      }, CYCLE_MS - FADE_MS);
    };
    next();
    return () => clearTimeout(timer);
  }, []);

  return { cycle, leaving, stopped };
}

export function LoginDayPreview() {
  const mounted = useMounted();
  return <div className="login-motion relative flex h-full flex-col px-10 py-12 lg:px-14">{mounted ? <Preview /> : null}</div>;
}

function Preview() {
  const now = useNow();
  const { cycle, leaving, stopped } = useLoop();
  const key = toDateKey(now);
  const { month, day } = parseDateKey(key);
  const { hour, minute } = zonedParts(now);

  return (
    <>
      <div className="animate-in fade-in slide-in-from-bottom-1 duration-500">
        <p className="text-[13px] font-semibold text-now">오늘</p>
        <p className="mt-1 text-[28px] font-semibold tracking-tight">
          {month}월 {day}일 <span className="text-muted-foreground">{koWeekday(key)}요일</span>
        </p>
      </div>

      <div
        className={cn("relative mt-10 flex-1 overflow-hidden transition-opacity [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_80%,transparent)]", leaving && "opacity-0")}
        style={{ transitionDuration: `${FADE_MS}ms` }}
        aria-hidden
      >
        <Timeline key={cycle} hour={hour} minute={minute} stopped={stopped} />
      </div>

      <ul className="mt-6 flex gap-5 text-xs text-muted-foreground animate-in fade-in fill-mode-both duration-700" style={{ animationDelay: `${SWEEP_END}ms` }}>
        <Legend className="bg-event" label="일정" />
        <Legend className="bg-task" label="할 일" />
        <Legend className="bg-habit" label="습관" />
      </ul>
    </>
  );
}

function Timeline({ hour, minute, stopped }: { hour: number; minute: number; stopped: boolean }) {
  const start = Math.max(0, Math.min(24 - HOURS, hour - 3));
  const nowTop = (hour - start + minute / 60) * HOUR_PX;
  // 이번 바퀴를 시작할 때 선이 내려간 거리. 도중에 30초 갱신으로 선이 움직여도 연출 타이밍은 이것 기준
  const [sweepTop] = useState(nowTop);

  /** 선이 이 높이(px)를 지나는 시각(ms). 연출 뒤에 지나간 것은 바로 */
  const passAt = (px: number) => (px <= sweepTop && sweepTop > 0 ? SWEEP_DELAY + SWEEP_MS * timeAtProgress(px / sweepTop) : 0);

  return (
    <div className="relative mx-auto max-w-md" style={{ height: HOURS * HOUR_PX }}>
      {Array.from({ length: HOURS + 1 }, (_, i) => (
        <div key={i} className="absolute inset-x-0 flex items-center gap-3" style={{ top: i * HOUR_PX }}>
          <span className="w-10 -translate-y-px text-right text-xs text-muted-foreground/70 tabular">{String(start + i).padStart(2, "0")}:00</span>
          <span className="h-px flex-1 bg-border" />
        </div>
      ))}

      <div className="absolute inset-y-0 right-0 left-[3.25rem]">
        {SHAPES.map((s, i) => {
          const end = (s.at + (s.dur ?? 0.5)) * HOUR_PX;
          return <Shape key={i} {...s} enterDelay={i * ENTER_STAGGER} past={end < nowTop} passAt={passAt(end)} />;
        })}
      </div>

      <div
        className="absolute inset-x-0 z-10 flex items-center gap-3 transition-[top] duration-1000"
        style={
          {
            top: nowTop,
            "--sweep-from": `${-sweepTop}px`,
            animation: `login-sweep ${SWEEP_MS}ms cubic-bezier(${SWEEP_EASE.join(",")}) ${SWEEP_DELAY}ms both`,
          } as CSSProperties
        }
      >
        <span className="w-10 -translate-y-px text-right text-[11px] font-semibold text-now tabular">
          {String(hour).padStart(2, "0")}:{String(minute).padStart(2, "0")}
        </span>
        <span className="relative h-px flex-1 bg-now">
          <span className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-now" />
          <span
            className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-now opacity-0"
            style={{ animation: stopped ? "none" : `login-pulse 2.8s ease-out ${SWEEP_END + 200}ms infinite` }}
          />
        </span>
      </div>
    </div>
  );
}

function Shape({ kind, at, dur, width, enterDelay, past, passAt }: { kind: Kind; at: number; dur?: number; width: number; enterDelay: number; past: boolean; passAt: number }) {
  // 바깥: 떠오르기. 안쪽: 선이 지나가면 흐려지기 (애니메이션 둘이 겹치지 않게 나눈다)
  const outer = "absolute left-1 animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500";
  const outerStyle = { top: at * HOUR_PX + 2, width: `${width}%`, animationDelay: `${enterDelay}ms` };
  const dim: CSSProperties | undefined = past ? { animation: `login-dim 500ms ease-out ${passAt}ms forwards` } : undefined;

  if (kind === "event") {
    return (
      <div className={outer} style={{ ...outerStyle, height: (dur ?? 1) * HOUR_PX - 4 }}>
        <div className="h-full rounded-lg border-l-[3px] border-event bg-event-soft px-3 py-2.5" style={dim}>
          <span className="block h-2 w-3/5 rounded-full bg-event/35" />
          <span className="mt-2 block h-1.5 w-1/4 rounded-full bg-event/20" />
        </div>
      </div>
    );
  }

  const task = kind === "task";
  return (
    <div className={outer} style={outerStyle}>
      <div className={cn("flex h-9 items-center gap-2.5 rounded-lg px-2.5", task ? "bg-task-soft" : "bg-habit-soft")} style={dim}>
        <span className={cn("relative size-4 shrink-0 border-2", task ? "rounded-[4px] border-task/70" : "rounded-full border-habit/70")}>
          {past && <Check task={task} delay={passAt} />}
        </span>
        <span className={cn("block h-2 flex-1 rounded-full", task ? "bg-task/30" : "bg-habit/30")} />
      </div>
    </div>
  );
}

/** 선이 지나갈 때 칸이 차오르고 체크가 그려진다 */
function Check({ task, delay }: { task: boolean; delay: number }) {
  return (
    <>
      <span
        className={cn("absolute -inset-[2px]", task ? "rounded-[4px] bg-task" : "rounded-full bg-habit")}
        style={{ animation: `login-fill 320ms cubic-bezier(0.3,1.4,0.5,1) ${Math.max(0, delay - 120)}ms both` }}
      />
      <svg viewBox="0 0 16 16" className="absolute -inset-[2px] size-4 text-background">
        <path
          d="M4.5 8.4l2.4 2.3 4.6-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          style={{ animation: `login-draw 280ms ease-out ${delay + 140}ms both` }}
        />
      </svg>
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cn("size-2 rounded-full", className)} />
      {label}
    </li>
  );
}
