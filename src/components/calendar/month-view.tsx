"use client";
// 월간 보기. 칸마다 일정 세 개까지, 나머지는 "+N". 날짜를 누르면 그 주로 가고, 칸의 빈 곳을 두 번 누르면 그날 일정을 만든다.
import { useMemo } from "react";
import { addDaysToKey, dayRangeUtc, formatTime, parseDateKey, startOfWeekKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import type { Snapshot } from "@/lib/data/repository";
import { eventDays, isSharedItem, selectEvents } from "@/lib/data/selectors";
import { SharedMark } from "@/components/common/shared-mark";
import { cn } from "@/lib/utils";
import { GoogleMark } from "@/components/common/google-mark";

const WEEK_HEAD = ["월", "화", "수", "목", "금", "토", "일"];
const MAX_PER_CELL = 3;

export function MonthView({
  monthKey,
  snapshot,
  today,
  onOpen,
  onCreate,
  onPickDay,
}: {
  monthKey: string;
  snapshot: Snapshot;
  today: string;
  onOpen: (item: Item) => void;
  onCreate: (dateKey: string) => void;
  onPickDay: (key: string) => void;
}) {
  const { month } = parseDateKey(monthKey);
  const gridStart = startOfWeekKey(monthKey);
  const cells = useMemo(() => Array.from({ length: 42 }, (_, i) => addDaysToKey(gridStart, i)), [gridStart]);
  // 마지막 줄이 통째로 다음 달이면 5줄만 그린다
  const rows = parseDateKey(cells[35]).month !== month ? 5 : 6;

  const byDay = useMemo(() => {
    const events = selectEvents(snapshot, dayRangeUtc(cells[0]).start, dayRangeUtc(cells[41]).end);
    const map = new Map<string, Item[]>();
    // 여러 날 종일 일정은 걸친 날마다 넣는다. 종일 일정을 먼저 두어 날마다 같은 줄에 오게 한다
    const ordered = [...events].sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at!.localeCompare(b.starts_at!));
    for (const e of ordered) {
      for (const k of eventDays(e)) map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [snapshot, cells]);

  return (
    <div data-tour="calendar-grid" className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7 border-b">
        {WEEK_HEAD.map((d, i) => (
          <div key={d} className={cn("py-2 text-center text-[11px] text-muted-foreground", i === 6 && "text-now/80")}>
            {d}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {cells.slice(0, rows * 7).map((k) => {
          const { day, month: m } = parseDateKey(k);
          const inMonth = m === month;
          const list = byDay.get(k) ?? [];
          const isToday = k === today;
          return (
            <div
              key={k}
              // 버튼(날짜·일정·+N) 위의 더블클릭은 그 버튼 몫이라 건너뛴다
              onDoubleClick={(ev) => {
                if ((ev.target as HTMLElement).closest("button")) return;
                onCreate(k);
              }}
              title="두 번 눌러 일정 추가"
              className={cn("flex min-h-20 cursor-default select-none min-w-0 flex-col gap-0.5 border-r border-b p-1 last:border-r-0 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-muted/30")}
            >
              <button
                type="button"
                onClick={() => onPickDay(k)}
                className={cn(
                  "flex size-6 items-center justify-center self-start rounded-full text-xs tabular hover:bg-muted",
                  isToday && "bg-now font-semibold text-white hover:bg-now",
                  !inMonth && !isToday && "text-muted-foreground",
                )}
                aria-label={`${m}월 ${day}일 주간 보기`}
              >
                {day}
              </button>
              {list.slice(0, MAX_PER_CELL).map((e) => {
                const days = eventDays(e);
                const multi = days.length > 1;
                const shared = isSharedItem(snapshot, e);
                return multi ? (
                  // 여러 날 종일 일정: 걸친 날마다 같은 색 막대. 이어지는 쪽 모서리는 각지게
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onOpen(e)}
                    className={cn(
                      "flex min-w-0 items-center gap-1 bg-event-soft px-1 text-left text-[11px] font-medium text-event hover:brightness-95",
                      k === days[0] ? "rounded-l" : "-ml-1",
                      k === days.at(-1) ? "rounded-r" : "-mr-1",
                    )}
                    title={`${e.title} · ${days.length}일`}
                  >
                    {/* 제목과 공유 표시는 첫날·매주 월요일·매달 1일 칸에만 (나머지 칸은 막대만 잇는다) */}
                    {(k === days[0] || parseDateKey(k).day === 1 || new Date(`${k}T12:00:00+09:00`).getUTCDay() === 1) ? (
                      <>
                        {shared && <SharedMark className="size-3" />}
                        <span className="truncate">{e.title}</span>
                      </>
                    ) : (
                      <span className="truncate">&nbsp;</span>
                    )}
                  </button>
                ) : (
                  <button key={e.id} type="button" onClick={() => onOpen(e)} className="flex min-w-0 items-center gap-1 rounded px-1 text-left text-[11px] hover:bg-muted">
                    {e.source === "gcal" ? <GoogleMark className="size-3" /> : shared ? <SharedMark className="size-3 text-event" /> : <span className="size-1.5 shrink-0 rounded-full bg-event" aria-hidden />}
                    {!e.all_day && <span className="hidden shrink-0 text-muted-foreground tabular sm:inline">{formatTime(e.starts_at!)}</span>}
                    <span className="truncate">{e.title}</span>
                  </button>
                );
              })}
              {list.length > MAX_PER_CELL && (
                <button type="button" onClick={() => onPickDay(k)} className="px-1 text-left text-[11px] text-muted-foreground hover:text-foreground">
                  +{list.length - MAX_PER_CELL}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
