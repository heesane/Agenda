// 가짜 Google Calendar. 실제 연결 전에도 "기존 일정이 같이 보이는" 흐름을 확인할 수 있게 한다.
import { addDaysToKey, toDateKey, zonedToUtc } from "@shared/time.ts";
import type { CalendarSource, ExternalEvent } from "./types";

export class FakeCalendarSource implements CalendarSource {
  readonly kind = "fake" as const;
  readonly label = "Google Calendar (가짜 데이터)";
  constructor(private readonly now: () => Date = () => new Date()) {}

  async listEvents(from: Date, to: Date): Promise<ExternalEvent[]> {
    const today = toDateKey(this.now());
    const at = (offset: number, time: string) => zonedToUtc(addDaysToKey(today, offset), time).toISOString();
    const all: ExternalEvent[] = [
      { id: "fake-standup", title: "[구글] 스탠드업", startsAt: at(1, "09:30"), endsAt: at(1, "09:45"), allDay: false, notes: null, url: null },
      { id: "fake-lunch", title: "[구글] 점심 약속", startsAt: at(2, "12:00"), endsAt: at(2, "13:00"), allDay: false, notes: "회사 앞", url: null },
      { id: "fake-birthday", title: "[구글] 엄마 생신", startsAt: at(4, "00:00"), endsAt: at(4, "23:59"), allDay: true, notes: null, url: null },
      { id: "fake-review", title: "[구글] 분기 리뷰", startsAt: at(5, "15:00"), endsAt: at(5, "16:30"), allDay: false, notes: null, url: null },
    ];
    return all.filter((e) => new Date(e.startsAt) < to && new Date(e.endsAt ?? e.startsAt) >= from);
  }
}
