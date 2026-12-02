"use client";
// 주간(데스크톱 7일·모바일 3일) 시간표. 일정만 보인다 — 습관은 캘린더에 섞지 않는다.
// 일정을 끌면 15분 단위로 시간·요일을 옮기고, 빈 칸을 누르면 그 시각으로 새 일정을 만든다.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { addDaysToKey, dayRangeUtc, formatTime, koWeekday, minutesOfTime, parseDateKey, toDateKey, toTimeKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { GoogleMark } from "@/components/common/google-mark";
import { useUpdateItem } from "@/lib/data/hooks";
import type { Snapshot } from "@/lib/data/repository";
import { layoutDay, selectEvents } from "@/lib/data/selectors";
import { cn } from "@/lib/utils";

const HOUR_PX = 48;
const SNAP_MIN = 15;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface DragState {
  item: Item;
  pointerId: number;
  startX: number;
  startY: number;
  columnWidth: number;
  dayDelta: number;
  minuteDelta: number;
  moved: boolean;
}

export function WeekView({
  startKey,
  days,
  snapshot,
  now,
  onOpen,
  onCreate,
}: {
  startKey: string;
  days: number;
  snapshot: Snapshot;
  now: Date;
  onOpen: (item: Item) => void;
  onCreate: (dateKey: string, time: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const deltas = (d: DragState, x: number, y: number, dayIndex: number) => {
    const dx = x - d.startX;
    const dy = y - d.startY;
    return {
      moved: d.moved || Math.abs(dx) > 4 || Math.abs(dy) > 4,
      minuteDelta: Math.round(((dy / HOUR_PX) * 60) / SNAP_MIN) * SNAP_MIN,
      dayDelta: Math.max(-dayIndex, Math.min(days - 1 - dayIndex, Math.round(dx / d.columnWidth))),
    };
  };
  const update = useUpdateItem();
  const today = toDateKey(now);
  const keys = useMemo(() => Array.from({ length: days }, (_, i) => addDaysToKey(startKey, i)), [startKey, days]);

  const events = useMemo(() => {
    const from = dayRangeUtc(keys[0]).start;
    const to = dayRangeUtc(keys[keys.length - 1]).end;
    return selectEvents(snapshot, from, to);
  }, [snapshot, keys]);

  const allDayByKey = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const e of events) {
      if (!e.all_day || !e.starts_at) continue;
      const k = toDateKey(new Date(e.starts_at));
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [events]);
  const hasAllDay = keys.some((k) => allDayByKey.has(k));

  // 처음 열 때 지금보다 조금 위(또는 아침 8시)로 스크롤
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nowMin = minutesOfTime(toTimeKey(new Date()));
    const target = keys.includes(toDateKey(new Date())) ? Math.max(0, nowMin - 120) : 8 * 60;
    el.scrollTop = (target / 60) * HOUR_PX;
    // 기간이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startKey, days]);

  const finishDrag = async (d: DragState) => {
    dragRef.current = null;
    setDrag(null);
    if (!d.moved) return onOpen(d.item);
    if (d.dayDelta === 0 && d.minuteDelta === 0) return;
    const shift = d.dayDelta * 86400_000 + d.minuteDelta * 60_000;
    const start = new Date(new Date(d.item.starts_at!).getTime() + shift);
    const end = d.item.ends_at ? new Date(new Date(d.item.ends_at).getTime() + shift) : null;
    try {
      await update.mutateAsync({ id: d.item.id, starts_at: isoWithOffset(start), ends_at: end ? isoWithOffset(end) : null });
      toast(`${d.item.title} → ${koWeekday(toDateKey(start))} ${formatTime(start.toISOString())}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "옮기지 못했어요");
    }
  };

  const nowMin = minutesOfTime(toTimeKey(now));
  const cols = `3.25rem repeat(${days}, minmax(0, 1fr))`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* 요일 머리는 스크롤 영역 안에 sticky 로 둬서, 스크롤바 폭이 있는 Windows 에서도 열이 어긋나지 않게 한다 */}
        <div className="sticky top-0 z-30 bg-background">
      {/* 요일 머리 */}
      <div className="grid border-b" style={{ gridTemplateColumns: cols }}>
        <div />
        {keys.map((k) => {
          const isToday = k === today;
          return (
            <div key={k} className="flex flex-col items-center gap-0.5 py-2">
              <span className={cn("text-[11px]", isToday ? "font-semibold text-now" : "text-muted-foreground")}>{koWeekday(k)}</span>
              <span className={cn("flex size-7 items-center justify-center rounded-full text-sm tabular", isToday ? "bg-now font-semibold text-white" : "")}>{parseDateKey(k).day}</span>
            </div>
          );
        })}
      </div>
      {hasAllDay && (
        <div className="grid border-b" style={{ gridTemplateColumns: cols }}>
          <div className="py-1 pr-2 text-right text-[10px] text-muted-foreground">종일</div>
          {keys.map((k) => (
            <div key={k} className="flex min-w-0 flex-col gap-0.5 border-l px-0.5 py-1">
              {(allDayByKey.get(k) ?? []).map((e) => (
                <button key={e.id} type="button" onClick={() => onOpen(e)} className="flex min-w-0 items-center gap-1 rounded bg-event-soft px-1.5 py-0.5 text-left text-[11px] font-medium text-event">
                  {e.source === "gcal" && <GoogleMark className="size-3" />}
                  <span className="truncate">{e.title}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

        </div>
        <div ref={gridRef} className="relative grid" style={{ gridTemplateColumns: cols, height: HOUR_PX * 24 }}>
          {/* 시각 눈금 */}
          <div className="relative">
            {HOURS.slice(1).map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground tabular" style={{ top: h * HOUR_PX }}>
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>

          {keys.map((k, dayIndex) => {
            const positioned = layoutDay(events.filter((e) => !e.all_day), k);
            const isToday = k === today;
            return (
              <div
                key={k}
                className={cn("relative border-l", isToday && "bg-now/[0.03]")}
                onClick={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const minute = Math.floor(((e.clientY - rect.top) / HOUR_PX) * 2) * 30;
                  const hh = String(Math.min(23, Math.floor(minute / 60))).padStart(2, "0");
                  onCreate(k, `${hh}:${minute % 60 === 0 ? "00" : "30"}`);
                }}
              >
                {HOURS.slice(1).map((h) => (
                  <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-border/60" style={{ top: h * HOUR_PX }} />
                ))}

                {positioned.map((p) => {
                  const dragging = drag?.item.id === p.item.id;
                  const height = Math.max(20, ((p.endMin - p.startMin) / 60) * HOUR_PX - 2);
                  const compact = height < 36;
                  return (
                    <button
                      key={p.item.id}
                      type="button"
                      aria-label={`${p.item.title} ${formatTime(p.item.starts_at!)}`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        const grid = gridRef.current;
                        const columnWidth = grid ? (grid.getBoundingClientRect().width - 52) / days : 100;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        const d = { item: p.item, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, columnWidth, dayDelta: 0, minuteDelta: 0, moved: false };
                        dragRef.current = d;
                        setDrag(d);
                      }}
                      onPointerMove={(e) => {
                        const d = dragRef.current;
                        if (!d || d.pointerId !== e.pointerId) return;
                        // Google 에서 가져온 일정은 여기서 못 옮긴다 (다음 동기화 때 Google 값으로 돌아가므로). 누르면 열기만
                        if (d.item.source === "gcal") return;
                        const next = { ...d, ...deltas(d, e.clientX, e.clientY, dayIndex) };
                        if (next.moved !== d.moved || next.minuteDelta !== d.minuteDelta || next.dayDelta !== d.dayDelta) {
                          dragRef.current = next;
                          setDrag(next);
                        }
                      }}
                      onPointerUp={(e) => {
                        const d = dragRef.current;
                        if (!d || d.pointerId !== e.pointerId) return;
                        // 마지막 move 이벤트를 믿지 않고 놓은 좌표로 다시 계산한다
                        void finishDrag({ ...d, ...deltas(d, e.clientX, e.clientY, dayIndex) });
                      }}
                      onPointerCancel={() => {
                        dragRef.current = null;
                        setDrag(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpen(p.item);
                        }
                      }}
                      className={cn(
                        "absolute touch-none overflow-hidden rounded-md border-l-[3px] border-event bg-event-soft px-1.5 text-left text-event transition-shadow select-none",
                        dragging && drag.moved ? "z-20 cursor-grabbing opacity-90 shadow-lg ring-1 ring-event/40" : p.item.source === "gcal" ? "cursor-pointer hover:shadow-sm" : "cursor-grab hover:shadow-sm",
                      )}
                      style={{
                        top: (p.startMin / 60) * HOUR_PX + 1,
                        height,
                        left: `calc(${(p.column / p.columns) * 100}% + 2px)`,
                        width: `calc(${100 / p.columns}% - 4px)`,
                        transform: dragging && drag.moved ? `translate(${drag.dayDelta * drag.columnWidth}px, ${(drag.minuteDelta / 60) * HOUR_PX}px)` : undefined,
                      }}
                    >
                      <span className={cn("block truncate text-xs font-medium text-foreground", compact ? "leading-[18px]" : "pt-1")}>
                        {p.item.source === "gcal" && <GoogleMark className="mr-1 size-3 align-[-2px]" />}
                        {compact && <span className="mr-1 text-event tabular">{formatTime(p.item.starts_at!)}</span>}
                        {p.item.title}
                      </span>
                      {!compact && (
                        <span className="block truncate text-[11px] tabular">
                          {dragging && drag.moved ? shiftedLabel(p.item, drag) : `${formatTime(p.item.starts_at!)}${p.item.ends_at ? `–${formatTime(p.item.ends_at)}` : ""}`}
                        </span>
                      )}
                    </button>
                  );
                })}

                {isToday && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (nowMin / 60) * HOUR_PX }} aria-hidden>
                    <span className="-ml-[5px] size-[9px] rounded-full bg-now" />
                    <span className="h-[1.5px] flex-1 bg-now" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function shiftedLabel(item: Item, d: DragState): string {
  const shift = d.dayDelta * 86400_000 + d.minuteDelta * 60_000;
  const start = new Date(new Date(item.starts_at!).getTime() + shift);
  return `${koWeekday(toDateKey(start))} ${formatTime(start.toISOString())}`;
}
