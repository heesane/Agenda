"use client";
// 오늘 하루 타임라인 (Structured 참고): 일정과 습관 시각을 시간축 하나에 세로로 잇는다.
// 시간축은 받은 높이를 꽉 채우고, 각 항목은 시각에 비례한 자리에 놓인다.
import { useLayoutEffect, useRef, useState } from "react";
import { formatTime, minutesOfTime, toTimeKey } from "@shared/time.ts";
import type { HabitRule, Item } from "@shared/types.ts";
import type { TodayView } from "@/lib/data/selectors";
import { cn } from "@/lib/utils";
import { GoogleMark } from "@/components/common/google-mark";

interface Row {
  key: string;
  minute: number;
  endMinute?: number;
  time: string;
  title: string;
  kind: "event" | "habit";
  done?: boolean;
  item: Item;
  end?: string;
}

/** 항목 한 줄이 차지하는 최소 높이(px). 이보다 가까우면 아래로 밀어 겹치지 않게 한다. */
const ROW_GAP = 30;
const ROW_GAP_WITH_END = 44;
/** 축에 보여 줄 최소 시간 폭(분). 항목이 하나뿐이어도 너무 늘어지지 않게. */
const MIN_SPAN = 6 * 60;

export function DayTimeline({ view, now, onOpen, onCreateAt }: { view: TodayView; rules: Map<string, HabitRule>; now: Date; onOpen: (item: Item) => void; onCreateAt: (time: string) => void }) {
  const rows: Row[] = [];
  for (const e of view.todayEvents) {
    if (e.all_day || !e.starts_at) continue;
    const t = formatTime(e.starts_at);
    const end = e.ends_at ? formatTime(e.ends_at) : undefined;
    const minute = minutesOfTime(t);
    // 자정을 넘기는 일정은 오늘 끝(24:00)까지만 그린다.
    const endMinute = end ? (minutesOfTime(end) > minute ? minutesOfTime(end) : 24 * 60) : undefined;
    rows.push({ key: e.id, minute, endMinute, time: t, title: e.title, kind: "event", item: e, end });
  }
  for (const h of view.habits) {
    for (const t of h.times) rows.push({ key: `${h.item.id}-${t}`, minute: minutesOfTime(t), time: t, title: h.item.title, kind: "habit", done: h.done, item: h.item });
  }
  rows.sort((a, b) => a.minute - b.minute);
  const nowKey = toTimeKey(now);
  const nowMin = minutesOfTime(nowKey);
  const allDay = view.todayEvents.filter((e) => e.all_day);

  const axisRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const hasRows = rows.length > 0;
  useLayoutEffect(() => {
    const el = axisRef.current;
    if (!el) return;
    const update = () => setHeight(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasRows]);

  const { start, span } = axisRange(rows, nowMin);
  const yOf = (minute: number) => ((minute - start) / span) * height;
  const tops = spreadRows(rows.map((r) => yOf(r.minute)), rows.map((r) => (r.end ? ROW_GAP_WITH_END : ROW_GAP)), height);
  const nowTop = placeNow(rows, tops, rows.map((r) => (r.end ? ROW_GAP_WITH_END : ROW_GAP)), yOf(nowMin), nowMin, height);
  const hours: number[] = [];
  for (let m = Math.ceil(start / 60) * 60; m <= start + span; m += 60) hours.push(m);

  return (
    <div className="flex h-full min-h-0 flex-col">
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
        <div ref={axisRef} className="relative mt-3 ml-[3.25rem] min-h-40 flex-1 border-l border-border">
          {height > 0 && (
            <>
              {hours.map((m) => (
                <span key={m} aria-hidden className="absolute -left-[3px] h-px w-[5px] bg-border" style={{ top: yOf(m) }} />
              ))}
              {rows.map(
                (r) =>
                  r.kind === "event" &&
                  r.endMinute !== undefined && (
                    <span key={`${r.key}-span`} aria-hidden className="absolute -left-[2px] w-[3px] rounded-full bg-event/30" style={{ top: yOf(r.minute), height: Math.max(0, yOf(Math.min(r.endMinute, start + span)) - yOf(r.minute)) }} />
                  ),
              )}
              <ol>
                {rows.map((r, i) => (
                  <li key={r.key} className="absolute inset-x-0" style={{ top: tops[i] }}>
                    <button type="button" onClick={() => onOpen(r.item)} className="group relative flex w-full -translate-y-[9px] items-start gap-3 pl-4 text-left">
                      <span className="absolute -left-[3.25rem] w-10 pt-px text-right text-xs text-muted-foreground tabular">{r.time}</span>
                      <span className={cn("absolute top-[5px] -left-[5px] size-[9px] rounded-full border-2 border-background", r.kind === "event" ? "bg-event" : r.done ? "bg-habit" : "bg-habit/40")} />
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
              </ol>
              <NowMarker time={nowKey} top={nowTop} />
            </>
          )}
        </div>
      )}
      <button type="button" onClick={() => onCreateAt(`${String(Math.min(23, Math.floor(nowMin / 60) + 1)).padStart(2, "0")}:00`)} className="mt-4 self-start text-xs text-muted-foreground hover:text-foreground">
        + 일정 추가
      </button>
    </div>
  );
}

/** 첫 항목·지금·마지막 항목(끝 시각 포함)을 다 담는 범위를 정시 단위로, 앞뒤 한 시간씩 여유를 두고 잡는다. */
function axisRange(rows: Row[], nowMin: number): { start: number; span: number } {
  const first = Math.min(nowMin, ...rows.map((r) => r.minute));
  const last = Math.max(nowMin, ...rows.map((r) => r.endMinute ?? r.minute));
  let start = Math.max(0, Math.floor(first / 60) * 60 - 60);
  let end = Math.min(24 * 60, Math.ceil(last / 60) * 60 + 60);
  if (end - start < MIN_SPAN) {
    const extra = MIN_SPAN - (end - start);
    start = Math.max(0, start - Math.floor(extra / 2 / 60) * 60);
    end = Math.min(24 * 60, start + MIN_SPAN);
    start = Math.max(0, end - MIN_SPAN);
  }
  return { start, span: end - start };
}

/** 비례 위치를 지키되, 붙어 있는 항목은 아래로 밀고 축을 넘치면 위로 당긴다. */
function spreadRows(ideal: number[], gaps: number[], height: number): number[] {
  const tops = [...ideal];
  for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i], tops[i - 1] + gaps[i - 1]);
  const bottom = height - (gaps.at(-1) ?? 0) + 9;
  if (tops.length && tops[tops.length - 1] > bottom) {
    tops[tops.length - 1] = bottom;
    for (let i = tops.length - 2; i >= 0; i--) tops[i] = Math.min(tops[i], tops[i + 1] - gaps[i]);
  }
  return tops;
}

/** 지금 선은 비례 위치에 두되, 항목이 밀려 내려갔으면 앞뒤 항목 사이로 옮겨 겹치지 않게 한다. */
function placeNow(rows: Row[], tops: number[], gaps: number[], ideal: number, nowMin: number, height: number): number {
  const next = rows.findIndex((r) => r.minute > nowMin);
  const prev = (next === -1 ? rows.length : next) - 1;
  const lo = prev >= 0 ? tops[prev] + gaps[prev] - 12 : 0;
  const hi = next >= 0 ? tops[next] - 14 : height;
  return lo <= hi ? Math.min(hi, Math.max(lo, ideal)) : (lo + hi) / 2;
}

function NowMarker({ time, top }: { time: string; top: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 flex h-3 -translate-y-1/2 items-center" style={{ top }} aria-label={`지금 ${time}`}>
      <span className="absolute -left-[3.25rem] w-10 text-right text-[10px] font-semibold text-now tabular" title={`지금 ${time} (KST)`}>{time}</span>
      <span className="absolute -left-[4px] size-[7px] rounded-full bg-now" />
      <span className="ml-1 h-px flex-1 bg-now/60" />
    </div>
  );
}
