"use client";
// 오늘 하루 타임라인 (Structured 참고): 일정과 습관 시각을 시간축 하나에 세로로 잇는다.
import { formatTime, minutesOfTime, toTimeKey } from "@shared/time.ts";
import type { HabitRule, Item } from "@shared/types.ts";
import type { TodayView } from "@/lib/data/selectors";
import { cn } from "@/lib/utils";
import { GoogleMark } from "@/components/common/google-mark";

interface Row {
  key: string;
  minute: number;
  time: string;
  title: string;
  kind: "event" | "habit";
  done?: boolean;
  item: Item;
  end?: string;
}

export function DayTimeline({ view, now, onOpen, onCreateAt }: { view: TodayView; rules: Map<string, HabitRule>; now: Date; onOpen: (item: Item) => void; onCreateAt: (time: string) => void }) {
  const rows: Row[] = [];
  for (const e of view.todayEvents) {
    if (e.all_day || !e.starts_at) continue;
    const t = formatTime(e.starts_at);
    rows.push({ key: e.id, minute: minutesOfTime(t), time: t, title: e.title, kind: "event", item: e, end: e.ends_at ? formatTime(e.ends_at) : undefined });
  }
  for (const h of view.habits) {
    for (const t of h.times) rows.push({ key: `${h.item.id}-${t}`, minute: minutesOfTime(t), time: t, title: h.item.title, kind: "habit", done: h.done, item: h.item });
  }
  rows.sort((a, b) => a.minute - b.minute);
  const nowMin = minutesOfTime(toTimeKey(now));
  const allDay = view.todayEvents.filter((e) => e.all_day);
  const nowIndex = rows.findIndex((r) => r.minute > nowMin);

  return (
    <div>
      <h2 className="mb-3 text-[13px] font-semibold text-muted-foreground">하루 흐름</h2>
      {allDay.map((e) => (
        <button key={e.id} type="button" onClick={() => onOpen(e)} className="mb-2 flex w-full min-w-0 items-center gap-1 rounded-md bg-event-soft px-2 py-1 text-left text-xs font-medium text-event">
          {e.source === "gcal" && <GoogleMark className="size-3" />}
          <span className="truncate">종일 · {e.title}</span>
        </button>
      ))}
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">오늘은 시간이 정해진 게 없어요.</p>
      ) : (
        <ol className="relative ml-[3.25rem] border-l border-border">
          {rows.map((r, i) => (
            <li key={r.key} className="relative">
              {i === nowIndex && <NowMarker time={toTimeKey(now)} />}
              <button type="button" onClick={() => onOpen(r.item)} className="group flex w-full items-start gap-3 py-2 pl-4 text-left">
                <span className="absolute -left-[3.25rem] w-10 pt-px text-right text-xs text-muted-foreground tabular">{r.time}</span>
                <span className={cn("absolute top-[13px] -left-[5px] size-[9px] rounded-full border-2 border-background", r.kind === "event" ? "bg-event" : r.done ? "bg-habit" : "bg-habit/40")} />
                <span className="min-w-0">
                  <span className={cn("flex min-w-0 items-center gap-1.5 text-sm group-hover:underline", r.done && "text-muted-foreground line-through")}>
                    {r.item.source === "gcal" && <GoogleMark className="size-3" />}
                    <span className="truncate">{r.title}</span>
                  </span>
                  {r.end && <span className="text-xs text-muted-foreground tabular">~ {r.end}</span>}
                </span>
              </button>
            </li>
          ))}
          {nowIndex === -1 && (
            <li className="relative">
              <NowMarker time={toTimeKey(now)} />
            </li>
          )}
        </ol>
      )}
      <button type="button" onClick={() => onCreateAt(`${String(Math.min(23, Math.floor(nowMin / 60) + 1)).padStart(2, "0")}:00`)} className="mt-4 text-xs text-muted-foreground hover:text-foreground">
        + 일정 추가
      </button>
    </div>
  );
}

function NowMarker({ time }: { time: string }) {
  return (
    <div className="relative flex h-3 items-center" aria-label={`지금 ${time}`}>
      <span className="absolute -left-[3.25rem] w-10 text-right text-[10px] font-semibold text-now tabular" title={`지금 ${time} (KST)`}>{time}</span>
      <span className="absolute -left-[4px] size-[7px] rounded-full bg-now" />
      <span className="ml-1 h-px flex-1 bg-now/60" />
    </div>
  );
}
