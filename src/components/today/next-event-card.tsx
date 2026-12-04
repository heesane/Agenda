"use client";
import { formatTime, relativeDayLabel, toDateKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { GoogleMark } from "@/components/common/google-mark";

function untilLabel(start: Date, end: Date | null, now: Date): string {
  const diffMin = Math.round((start.getTime() - now.getTime()) / 60000);
  if (diffMin <= 0) return end && end > now ? "진행 중" : "지금";
  if (diffMin < 60) return `${diffMin}분 뒤`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `${h}시간 ${diffMin % 60 ? `${diffMin % 60}분 ` : ""}뒤`;
  return `${Math.round(h / 24)}일 뒤`;
}

export function NextEventCard({ event, now, onOpen }: { event: Item | null; now: Date; onOpen: (item: Item) => void }) {
  if (!event?.starts_at) return null;
  const start = new Date(event.starts_at);
  const end = event.ends_at ? new Date(event.ends_at) : null;
  const today = toDateKey(now);
  const day = toDateKey(start);
  const live = start <= now && (!end || end > now);
  return (
    <button
      type="button"
      data-tour="today-next"
      onClick={() => onOpen(event)}
      className="flex w-full items-center gap-4 rounded-xl bg-event-soft/70 px-4 py-3 text-left transition-colors hover:bg-event-soft"
    >
      <div className="flex w-14 shrink-0 flex-col">
        <span className="text-[11px] font-medium text-event">{day === today ? "다음 일정" : relativeDayLabel(day, today)}</span>
        <span className="text-lg font-semibold text-event tabular">{formatTime(event.starts_at)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-medium">
          {event.source === "gcal" && <GoogleMark />}
          <span className="truncate">{event.title}</span>
        </p>
        {event.notes && (
          <p className="truncate text-xs text-muted-foreground">{event.notes}</p>
        )}
      </div>
      <span className={live ? "shrink-0 rounded-full bg-now px-2 py-0.5 text-xs font-medium text-white" : "shrink-0 text-xs text-muted-foreground tabular"}>{untilLabel(start, end, now)}</span>
    </button>
  );
}
