"use client";
// 주간(데스크톱 7일·모바일 3일) 시간표. 일정만 보인다 — 습관은 캘린더에 섞지 않는다.
// 일정을 끌면 15분 단위로 시간·요일을 옮기고, 빈 칸을 누르면 그 시각으로 새 일정을 만든다.
// 빈 칸을 마우스로 위아래로 끌면 그 시간대(15분 단위)가 칠해지고, 놓으면 그 범위로 새 일정을 만든다.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { addDaysToKey, dayRangeUtc, formatTime, koWeekday, minutesOfTime, parseDateKey, toDateKey, toTimeKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { GoogleMark } from "@/components/common/google-mark";
import { useUpdateItem } from "@/lib/data/hooks";
import { RepoError, type Snapshot } from "@/lib/data/repository";
import { connectGoogle } from "@/lib/gcal/connect";
import { eventDays, isSharedItem, layoutDay, selectEvents } from "@/lib/data/selectors";
import { SharedMark } from "@/components/common/shared-mark";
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

/** 빈 칸 끌어서 시간대 고르기. 분은 그날 0시부터 */
interface RangeState {
  key: string;
  pointerId: number;
  startY: number;
  anchorMin: number;
  currentMin: number;
  moved: boolean;
}

const DAY_END_MIN = 24 * 60;
const clampMin = (m: number) => Math.max(0, Math.min(DAY_END_MIN, m));
const minToTime = (m: number) => (m >= DAY_END_MIN ? "23:59" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
/** 끈 범위를 15분 칸에 맞춘다. 위로 끌어도 되고, 최소 15분 */
function rangeOf(r: RangeState): { start: number; end: number } {
  const lo = Math.min(r.anchorMin, r.currentMin);
  const hi = Math.max(r.anchorMin, r.currentMin);
  const start = Math.floor(lo / SNAP_MIN) * SNAP_MIN;
  const end = Math.max(start + SNAP_MIN, Math.ceil(hi / SNAP_MIN) * SNAP_MIN);
  return { start, end: Math.min(DAY_END_MIN, end) };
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
  onCreate: (dateKey: string, time: string, endTime?: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [range, setRange] = useState<RangeState | null>(null);
  const rangeRef = useRef<RangeState | null>(null);
  /** 마우스로 누른 건 pointerup 에서 처리했으니 뒤따르는 click 은 건너뛴다 (터치는 click 으로 만든다) */
  const handledByPointer = useRef(false);
  const minuteAt = (el: HTMLElement, clientY: number) => clampMin(((clientY - el.getBoundingClientRect().top) / HOUR_PX) * 60);
  const createAtClick = (k: string, el: HTMLElement, clientY: number) => {
    const minute = Math.floor((minuteAt(el, clientY) / 60) * 2) * 30;
    onCreate(k, minToTime(Math.min(minute, 23 * 60 + 30)));
  };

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
      // 여러 날 종일 일정은 걸친 날마다
      for (const k of eventDays(e)) map.set(k, [...(map.get(k) ?? []), e]);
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
      // 읽기 권한으로 연결한 Google 일정: 다시 동의하면 옮길 수 있다
      if (err instanceof RepoError && err.code === "write_scope_missing") {
        return toast.error("Google 일정을 옮기려면 권한을 다시 받아야 해요", { action: { label: "다시 연결", onClick: () => void connectGoogle().catch(() => toast.error("Google 연결을 시작하지 못했어요")) } });
      }
      toast.error(err instanceof Error ? err.message : "옮기지 못했어요");
    }
  };

  const nowMin = minutesOfTime(toTimeKey(now));
  const cols = `3.25rem repeat(${days}, minmax(0, 1fr))`;

  return (
    <div data-tour="calendar-grid" className="flex min-h-0 flex-1 flex-col">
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
                  {isSharedItem(snapshot, e) && <SharedMark className="size-3" />}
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
                className={cn("relative border-l select-none", isToday && "bg-now/[0.03]")}
                onPointerDown={(e) => {
                  // 빈 칸에서 마우스(펜)만. 터치는 스크롤과 겹치므로 탭(click)으로만 만든다
                  if (e.target !== e.currentTarget || e.button !== 0 || e.pointerType === "touch") return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handledByPointer.current = true;
                  const m = minuteAt(e.currentTarget, e.clientY);
                  const r = { key: k, pointerId: e.pointerId, startY: e.clientY, anchorMin: m, currentMin: m, moved: false };
                  rangeRef.current = r;
                  setRange(r);
                }}
                onPointerMove={(e) => {
                  const r = rangeRef.current;
                  if (!r || r.pointerId !== e.pointerId) return;
                  const next = { ...r, currentMin: minuteAt(e.currentTarget, e.clientY), moved: r.moved || Math.abs(e.clientY - r.startY) > 4 };
                  rangeRef.current = next;
                  setRange(next);
                }}
                onPointerUp={(e) => {
                  const r = rangeRef.current;
                  if (!r || r.pointerId !== e.pointerId) return;
                  rangeRef.current = null;
                  setRange(null);
                  // 거의 안 끌었으면 예전처럼 그 30분 칸에서 1시간짜리
                  if (!r.moved) return createAtClick(k, e.currentTarget, e.clientY);
                  const { start, end } = rangeOf({ ...r, currentMin: minuteAt(e.currentTarget, e.clientY) });
                  onCreate(k, minToTime(start), minToTime(end));
                }}
                onPointerCancel={() => {
                  rangeRef.current = null;
                  setRange(null);
                }}
                onClick={(e) => {
                  if (handledByPointer.current) {
                    handledByPointer.current = false;
                    return;
                  }
                  if (e.target !== e.currentTarget) return;
                  createAtClick(k, e.currentTarget, e.clientY);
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
                        // 공유 여행의 세부 일정은 잠금·버전 확인을 거치도록 여행 화면에서만 고친다. 누르면 열기만
                        // (Google 일정은 옮기면 저장소가 Google Calendar 에 바로 쓴다)
                        if (d.item.parent_id) return;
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
                        dragging && drag.moved ? "z-20 cursor-grabbing opacity-90 shadow-lg ring-1 ring-event/40" : p.item.parent_id ? "cursor-pointer hover:shadow-sm" : "cursor-grab hover:shadow-sm",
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
                        {isSharedItem(snapshot, p.item) && <SharedMark className="mr-1 size-3 align-[-2px]" />}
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

                {range?.key === k && range.moved && (() => {
                  const { start, end } = rangeOf(range);
                  return (
                    <div
                      className="pointer-events-none absolute inset-x-0.5 z-20 flex flex-col overflow-hidden rounded-md border border-event/60 bg-event-soft/80 px-1.5 text-[11px] text-event tabular"
                      style={{ top: (start / 60) * HOUR_PX + 1, height: Math.max(12, ((end - start) / 60) * HOUR_PX - 2) }}
                      aria-hidden
                    >
                      <span className="pt-0.5 font-medium">
                        {minToTime(start)}–{minToTime(end)}
                      </span>
                    </div>
                  );
                })()}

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
