// 실제 Google Calendar API (읽기 전용). Supabase Auth 의 Google 로그인으로 받은 provider_token 을 쓴다.
// 응답 형식: https://developers.google.com/calendar/api/v3/reference/events/list
import { z } from "zod";
import { zonedToUtc } from "@shared/time.ts";
import type { CalendarSource, ExternalEvent } from "./types";

const eventTime = z.object({ dateTime: z.string().optional(), date: z.string().optional(), timeZone: z.string().optional() });
const googleEvent = z.object({
  id: z.string(),
  status: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  start: eventTime,
  end: eventTime.optional(),
});
const eventsResponse = z.object({ items: z.array(googleEvent).default([]), nextPageToken: z.string().optional() });

export type GoogleEvent = z.infer<typeof googleEvent>;

/** Google 이벤트 하나를 앱 형식으로. 취소됐거나 시각이 없으면 null */
export function mapGoogleEvent(e: GoogleEvent): ExternalEvent | null {
  if (e.status === "cancelled") return null;
  const allDay = Boolean(e.start.date && !e.start.dateTime);
  const startsAt = allDay ? zonedToUtc(e.start.date!, "00:00").toISOString() : e.start.dateTime ? new Date(e.start.dateTime).toISOString() : null;
  if (!startsAt) return null;
  // Google 종일 이벤트의 end.date 는 다음 날(배타)이므로 1분 빼서 그날 안에 둔다
  const endsAt = allDay
    ? e.end?.date
      ? new Date(zonedToUtc(e.end.date, "00:00").getTime() - 60_000).toISOString()
      : null
    : e.end?.dateTime
      ? new Date(e.end.dateTime).toISOString()
      : null;
  const notes = [e.location, e.description].filter(Boolean).join("\n").slice(0, 2000) || null;
  return { id: e.id, title: (e.summary ?? "(제목 없음)").slice(0, 200), startsAt, endsAt, allDay, notes };
}

export class GoogleCalendarSource implements CalendarSource {
  readonly kind = "google" as const;
  readonly label = "Google Calendar";
  constructor(
    private readonly accessToken: string,
    private readonly calendarId = "primary",
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async listEvents(from: Date, to: Date): Promise<ExternalEvent[]> {
    const out: ExternalEvent[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const params = new URLSearchParams({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const res = await this.fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(this.calendarId)}/events?${params}`, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (res.status === 401) throw new Error("Google 연결이 만료됐어요. 다시 연결해 주세요.");
      if (!res.ok) throw new Error(`Google Calendar 오류 (${res.status})`);
      const body = eventsResponse.parse(await res.json());
      for (const e of body.items) {
        const mapped = mapGoogleEvent(e);
        if (mapped) out.push(mapped);
      }
      pageToken = body.nextPageToken;
      if (!pageToken) break;
    }
    return out;
  }
}
