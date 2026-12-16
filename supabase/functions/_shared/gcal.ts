// Google Calendar 읽기·쓰기 도우미 — 웹(데모 모드 가짜 데이터)과 Edge Function(gcal-sync)이 같이 쓴다. zod 만 의존한다.
// 응답 형식: https://developers.google.com/calendar/api/v3/reference/events/list
import { z } from "zod";
import { addDaysToKey, toDateKey, zonedToUtc } from "./time.ts";
import type { Item } from "./types.ts";

export interface ExternalEvent {
  /** Google 이벤트 id (items.external_id) */
  id: string;
  title: string;
  /** ISO. 종일이면 그날 00:00 (Asia/Seoul) */
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  notes: string | null;
  /** Google Calendar 웹에서 그 일정을 여는 주소. Google 주소가 아니면 null */
  url: string | null;
}

export interface ImportResult {
  added: number;
  updated: number;
  removed: number;
}

/** 가져오는 기간: 지난 1주 ~ 앞으로 60일 */
export const GCAL_PAST_DAYS = 7;
export const GCAL_FUTURE_DAYS = 60;

const eventTime = z.object({ dateTime: z.string().optional(), date: z.string().optional(), timeZone: z.string().optional() });
export const googleEvent = z.object({
  id: z.string(),
  etag: z.string().optional(),
  status: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  htmlLink: z.string().optional(),
  start: eventTime,
  end: eventTime.optional(),
});
export const googleEventsResponse = z.object({ items: z.array(googleEvent).default([]), nextPageToken: z.string().optional() });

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
  return { id: e.id, title: (e.summary ?? "(제목 없음)").slice(0, 200), startsAt, endsAt, allDay, notes, url: safeGoogleUrl(e.htmlLink) };
}

/** 화면에 링크로 거는 값이라 Google Calendar 의 https 주소만 받는다 */
export function safeGoogleUrl(raw: string | undefined): string | null {
  if (!raw || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && (u.hostname === "www.google.com" || u.hostname === "calendar.google.com") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** htmlLink 가 아직 없는 항목(예전 동기화분)에 쓰는 대신 주소: 그날의 Google Calendar 일 보기 */
export function googleDayUrl(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return `https://calendar.google.com/calendar/r/day/${y}/${m}/${d}`;
}

export class GoogleAuthError extends Error {}
/** 토큰은 살아 있는데 Calendar 권한이 없다. 동의 화면에서 캘린더 체크박스를 빼고 넘어간 경우 */
export class GoogleScopeError extends Error {}

/** primary 캘린더의 기간 안 이벤트를 전부 읽는다 (페이지 10장까지) */
export async function fetchGoogleEvents(accessToken: string, from: Date, to: Date, fetchImpl: typeof fetch = fetch): Promise<ExternalEvent[]> {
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
    const res = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    // 401 만 연결이 끊긴 것으로 본다. 403 은 Calendar API 를 안 켰거나 쿼터 문제일 때도 와서 토큰을 지우면 안 된다
    if (res.status === 401) throw new GoogleAuthError("Google Calendar 권한 없음 (401)");
    if (!res.ok) {
      const reason = await res.text().then((t) => t.match(/"reason":\s*"([^"]+)"/)?.[1] ?? "").catch(() => "");
      // 403 중 권한 부족만 따로 본다. 다른 403(API 꺼짐·쿼터)은 다시 연결해도 안 낫는다
      if (res.status === 403 && (reason === "insufficientPermissions" || reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
        throw new GoogleScopeError("Google Calendar 읽기 권한이 없음 (403)");
      }
      throw new Error(`Google Calendar 오류 (${res.status}${reason ? ` ${reason}` : ""})`);
    }
    const body = googleEventsResponse.parse(await res.json());
    for (const e of body.items) {
      const mapped = mapGoogleEvent(e);
      if (mapped) out.push(mapped);
    }
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export interface ImportPlan {
  toAdd: ExternalEvent[];
  toUpdate: { item: Item; event: ExternalEvent }[];
  toRemove: Item[];
}

/** 시각 비교는 문자열이 아니라 실제 시각으로. DB 는 "…+00:00", Google 변환값은 "….000Z" 로 와서 글자가 다르다 */
const sameInstant = (a: string | null, b: string | null) => (a === null || b === null ? a === b : new Date(a).getTime() === new Date(b).getTime());

/** 앱에 저장된 gcal 항목이 Google 의 지금 값과 다른가 (동기화 갱신 대상, 쓰기 전 충돌 확인) */
export function eventDiffers(item: Item, e: ExternalEvent): boolean {
  return (
    item.title !== e.title ||
    !sameInstant(item.starts_at, e.startsAt) ||
    !sameInstant(item.ends_at, e.endsAt) ||
    item.all_day !== e.allDay ||
    (item.notes ?? null) !== e.notes ||
    (item.external_url ?? null) !== e.url
  );
}

/** 외부 일정과 앱의 gcal 항목을 비교해 무엇을 더하고 고치고 뺄지 정한다 (순수 함수) */
export function planImport(existing: Item[], events: ExternalEvent[], from: Date, to: Date): ImportPlan {
  const mine = existing.filter((i) => i.source === "gcal" && i.external_id);
  const byExternal = new Map(mine.map((i) => [i.external_id!, i]));
  const seen = new Set<string>();
  const plan: ImportPlan = { toAdd: [], toUpdate: [], toRemove: [] };
  for (const e of events) {
    seen.add(e.id);
    const item = byExternal.get(e.id);
    if (!item) plan.toAdd.push(e);
    else if (eventDiffers(item, e)) plan.toUpdate.push({ item, event: e });
  }
  // 가져온 기간 안에 있었는데 이번 목록에 없으면 원본에서 지워진 것
  for (const item of mine) {
    if (seen.has(item.external_id!) || !item.starts_at) continue;
    const s = new Date(item.starts_at);
    if (s >= from && s < to) plan.toRemove.push(item);
  }
  return plan;
}

export function itemFieldsFromEvent(e: ExternalEvent) {
  return { kind: "event" as const, title: e.title, starts_at: e.startsAt, ends_at: e.endsAt, all_day: e.allDay, notes: e.notes, source: "gcal" as const, external_id: e.id, external_url: e.url };
}

/** 앱에서 고친 값. 시각은 ISO, 종일이면 starts_at 은 첫날 00:00, ends_at 은 마지막 날 23:59 (Asia/Seoul) */
export interface GoogleEdit {
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
}

/**
 * Google events.patch 본문. 앱의 메모는 "장소\n설명"을 합친 것이라(mapGoogleEvent) 장소 줄은 떼고 설명만 보낸다.
 * 메모를 안 고쳤으면 description 을 건드리지 않는다. 종일↔시각 전환은 반대쪽 필드를 null 로 비워야 Google 이 받는다.
 */
export function googlePatchBody(event: GoogleEvent, edit: GoogleEdit): Record<string, unknown> {
  const body: Record<string, unknown> = { summary: edit.title };
  const currentNotes = mapGoogleEvent(event)?.notes ?? null;
  if ((edit.notes ?? null) !== currentNotes) {
    const notes = edit.notes ?? "";
    const loc = event.location;
    body.description = loc && notes === loc ? "" : loc && notes.startsWith(`${loc}\n`) ? notes.slice(loc.length + 1) : notes;
  }
  const start = new Date(edit.starts_at);
  if (edit.all_day) {
    const first = toDateKey(start);
    const last = edit.ends_at ? toDateKey(new Date(edit.ends_at)) : first;
    // Google 종일 일정의 end.date 는 다음 날(배타)
    body.start = { date: first, dateTime: null, timeZone: null };
    body.end = { date: addDaysToKey(last < first ? first : last, 1), dateTime: null, timeZone: null };
  } else {
    const end = edit.ends_at ? new Date(edit.ends_at) : new Date(start.getTime() + 3600_000);
    const tz = event.start.timeZone ?? "Asia/Seoul";
    body.start = { dateTime: start.toISOString(), timeZone: tz, date: null };
    body.end = { dateTime: end.toISOString(), timeZone: event.end?.timeZone ?? tz, date: null };
  }
  return body;
}

/**
 * 나날에서 만든 일정을 Google 에 새로 넣을 때 쓰는 이벤트 id. 항목 id(UUID)에서 하이픈만 뺀다.
 * Google 이벤트 id 는 base32hex(0-9a-v) 5~1024자라 UUID 의 16진수 글자가 그대로 들어간다.
 * 같은 항목은 늘 같은 id 라, 응답을 못 받고 다시 보내도 Google 에 두 개가 생기지 않는다 (두 번째는 409)
 */
export const googleEventIdForItem = (itemId: string) => itemId.replace(/-/g, "").toLowerCase();

/** events.insert 본문. 메모는 설명으로, 시간대는 항목의 시간대로 보낸다 */
export function googleInsertBody(item: Pick<Item, "id" | "title" | "notes" | "starts_at" | "ends_at" | "all_day" | "timezone">): Record<string, unknown> {
  if (!item.starts_at) throw new Error("시작 시각이 없는 일정");
  const start = new Date(item.starts_at);
  const body: Record<string, unknown> = { id: googleEventIdForItem(item.id), summary: item.title };
  if (item.notes) body.description = item.notes;
  if (item.all_day) {
    const first = toDateKey(start);
    const last = item.ends_at ? toDateKey(new Date(item.ends_at)) : first;
    body.start = { date: first };
    body.end = { date: addDaysToKey(last < first ? first : last, 1) };
  } else {
    const end = item.ends_at ? new Date(item.ends_at) : new Date(start.getTime() + 3600_000);
    const tz = item.timezone || "Asia/Seoul";
    body.start = { dateTime: start.toISOString(), timeZone: tz };
    body.end = { dateTime: end.toISOString(), timeZone: tz };
  }
  return body;
}

/** singleEvents=true 로 펴서 가져온 반복 일정의 한 회차 id 는 "원본id_20261204T033000Z" 꼴이다 */
export const isRecurringInstanceId = (id: string | null | undefined) => Boolean(id && /_\d{8}(T\d{6}Z)?$/.test(id));
