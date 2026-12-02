// 소개 페이지 견본에 쓰는 앱 화면 조각. 히어로 장면(hero-demo)과 사용 사례 카드가 같이 쓴다.
// 실제 앱 컴포넌트(today-screen·lists-screen·day-timeline·week/month view)의 모양을 그대로 따라 그린 정적 버전이다.
// 버튼이 아니라 그림이라 포커스가 가지 않는다. 색은 .landing 토큰(ink-*)과 종류 색(event·task·habit)만 쓴다.
import { Check } from "lucide-react";
import { GoogleMark } from "@/components/common/google-mark";

/** 습관 체크 링 (today/streak-check 와 같은 모양) */
export function Ring({ done, size = 24 }: { done: boolean; size?: number }) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={2} className="stroke-[var(--ink-rule)]" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={done ? 0 : c}
          className="stroke-habit transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className={`absolute inset-[4px] flex items-center justify-center rounded-full transition-colors ${done ? "bg-habit text-[var(--ink-paper)]" : ""}`}>
        <Check className={`size-3 stroke-[3] transition-opacity ${done ? "opacity-100" : "opacity-0"}`} />
      </span>
    </span>
  );
}

/** 연속 기록 ("12일 연속"). 오늘 체크했으면 숫자를 습관 색으로 */
export function Streak({ days, done }: { days: number; done: boolean }) {
  if (days <= 0) return null;
  return (
    <span className="shrink-0 text-[12px] tabular text-[var(--ink-muted)]">
      <span className={`font-semibold ${done ? "text-habit" : "text-[var(--ink-ink)]"}`}>{days}</span>일 연속
    </span>
  );
}

/**
 * 습관 한 줄.
 * - today: 오늘 화면의 습관 줄 (제목 옆에 시각)
 * - list: 목록 › 습관 줄 (두 줄. 오늘 하는 날이 아니면 링 대신 점과 "오늘은 쉬는 날")
 * - compact: 목록 › 할 일 › 오늘 묶음에 끼운 습관 ("습관 · 08:00")
 */
export function HabitLine({
  title,
  meta,
  done = false,
  streak = 0,
  variant = "today",
  rest = false,
}: {
  title: string;
  meta: string;
  done?: boolean;
  streak?: number;
  variant?: "today" | "list" | "compact";
  rest?: boolean;
}) {
  return (
    <div className="flex min-h-10 items-center gap-2.5 border-b border-[var(--ink-rule-2)] last:border-b-0">
      {rest ? (
        <span className="flex size-6 shrink-0 items-center justify-center">
          <span className="size-1.5 rounded-full bg-[var(--ink-muted)] opacity-50" />
        </span>
      ) : (
        <Ring done={done} />
      )}
      {variant === "list" ? (
        <span className="flex min-w-0 flex-1 flex-col py-1.5">
          <span className="truncate text-[14px] text-[var(--ink-ink)]">{title}</span>
          <span className="truncate text-[12px] tabular text-[var(--ink-muted)]">
            {meta}
            {rest && " · 오늘은 쉬는 날"}
          </span>
        </span>
      ) : (
        <span className="flex min-w-0 flex-1 items-baseline gap-2 py-2">
          <span className={`truncate text-[14px] transition-colors ${done ? "text-[var(--ink-muted)]" : "text-[var(--ink-ink)]"}`}>{title}</span>
          <span className="shrink-0 text-[12px] tabular text-[var(--ink-muted)]">{variant === "compact" ? `습관 · ${meta}` : meta}</span>
        </span>
      )}
      <Streak days={streak} done={done} />
    </div>
  );
}

/** 할 일 한 줄 (목록·오늘 화면의 할 일 줄) */
export function TaskLine({ title, due }: { title: string; due: string }) {
  return (
    <div className="flex min-h-10 items-center gap-2.5 border-b border-[var(--ink-rule-2)] last:border-b-0">
      <span className="flex w-6 justify-center">
        <span className="size-[18px] shrink-0 rounded-[6px] border-[1.5px] border-[var(--ink-muted)] opacity-70" />
      </span>
      <span className="flex min-w-0 flex-1 items-baseline gap-2 py-2">
        <span className="truncate text-[14px] text-[var(--ink-ink)]">{title}</span>
        <span className="shrink-0 text-[12px] tabular text-[var(--ink-muted)]">{due}</span>
      </span>
    </div>
  );
}

/** 오늘 화면 "하루 흐름"의 한 줄. 부모는 border-l 이 있는 상자 (ml-12) */
export function FlowRow({ time, title, kind, done = false, google = false, end }: { time: string; title: string; kind: "event" | "habit"; done?: boolean; google?: boolean; end?: string }) {
  return (
    <div className="relative flex flex-col justify-center py-1.5 pl-4">
      <span className="absolute top-[9px] -left-12 w-9 text-right text-[12px] tabular text-[var(--ink-muted)]">{time}</span>
      <span
        className={`absolute top-[12px] -left-[5px] size-[9px] rounded-full ring-2 ring-[var(--ink-paper)] transition-colors ${kind === "event" ? "bg-event" : done ? "bg-habit" : "bg-habit-soft"}`}
      />
      <span className={`flex min-w-0 items-center gap-1.5 text-[14px] ${done ? "text-[var(--ink-muted)] line-through" : "text-[var(--ink-ink)]"}`}>
        {google && <GoogleMark className="size-3" />}
        <span className="truncate">{title}</span>
      </span>
      {end && <span className="text-[12px] tabular text-[var(--ink-muted)]">~ {end}</span>}
    </div>
  );
}

/** 캘린더 일·주 보기의 일정 칸 */
export function Block({ title, time, google, settle, style }: { title: string; time: string; google?: boolean; settle?: boolean; style?: React.CSSProperties }) {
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

/** 월 달력 칸 안의 종일 일정 */
export function MonthChip({ title, settle }: { title: string; settle?: boolean }) {
  return (
    <div className={`flex h-full items-center overflow-hidden rounded-[4px] border-l-2 border-event bg-event-soft px-1 text-[10px] font-medium text-[var(--ink-ink)] ${settle ? "hero-settle" : ""}`}>
      <span className="truncate">{title}</span>
    </div>
  );
}

/** 목록 화면 위의 할 일/습관 전환 (common/segmented 모양) */
export function Tabs({ active }: { active: "task" | "habit" }) {
  return (
    <span className="inline-flex rounded-lg bg-[var(--ink-paper-3)] p-0.5 text-[12px]">
      {(["task", "habit"] as const).map((t) => (
        <span
          key={t}
          className={`rounded-md px-2.5 py-0.5 font-medium ${t === active ? "bg-[var(--ink-paper)] text-[var(--ink-ink)] shadow-[0_1px_2px_oklch(20%_0_0/0.08)]" : "text-[var(--ink-muted)]"}`}
        >
          {t === "task" ? "할 일" : "습관"}
        </span>
      ))}
    </span>
  );
}

/** 오늘·목록 화면의 작은 묶음 제목 ("습관 1", "앞으로 1") */
export function GroupTitle({ title, count }: { title: string; count?: number }) {
  return (
    <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
      {title} {count ? <span className="ml-0.5 font-normal tabular">{count}</span> : null}
    </p>
  );
}
