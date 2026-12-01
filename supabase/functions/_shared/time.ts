// 시간대 도우미. 저장은 전부 UTC(timestamptz), 표시·계산은 사용자 시간대(기본 Asia/Seoul).
// 외부 라이브러리 없이 Intl 로만 계산해 Deno 와 브라우저에서 똑같이 돈다.

import { DEFAULT_TIMEZONE } from "./types.ts";

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  /** 0=일 ... 6=토 */
  weekday: number;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    formatterCache.set(tz, f);
  }
  return f;
}

export function zonedParts(date: Date, tz = DEFAULT_TIMEZONE): ZonedParts {
  const parts: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(date)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    weekday: WEEKDAYS[parts.weekday] ?? 0,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 그 시각이 사용자 시간대로 며칠인지 "YYYY-MM-DD" */
export function toDateKey(date: Date, tz = DEFAULT_TIMEZONE): string {
  const p = zonedParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** "HH:mm" (사용자 시간대) */
export function toTimeKey(date: Date, tz = DEFAULT_TIMEZONE): string {
  const p = zonedParts(date, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

/** 시간대 오프셋(분). 서울은 +540 */
function offsetMinutes(utc: Date, tz: string): number {
  const p = zonedParts(utc, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(utc.getTime() / 60000) * 60000) / 60000);
}

/** 사용자 시간대의 날짜·시각을 UTC Date 로 */
export function zonedToUtc(dateKey: string, time = "00:00", tz = DEFAULT_TIMEZONE): Date {
  const { year, month, day } = parseDateKey(dateKey);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(year, month - 1, day, hh, mm));
  // 두 번 보정하면 DST 경계에서도 맞는다 (서울은 DST 가 없지만 일반화해 둔다)
  let result = new Date(guess.getTime() - offsetMinutes(guess, tz) * 60000);
  result = new Date(guess.getTime() - offsetMinutes(result, tz) * 60000);
  return result;
}

export function addDaysToKey(key: string, days: number): string {
  const { year, month, day } = parseDateKey(key);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 0=일 ... 6=토 */
export function weekdayOfKey(key: string): number {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86400000,
  );
}

/** 하루의 [시작, 끝) UTC 범위 */
export function dayRangeUtc(key: string, tz = DEFAULT_TIMEZONE): { start: Date; end: Date } {
  return { start: zonedToUtc(key, "00:00", tz), end: zonedToUtc(addDaysToKey(key, 1), "00:00", tz) };
}

/** 그 주 월요일 */
export function startOfWeekKey(key: string): string {
  const wd = weekdayOfKey(key);
  return addDaysToKey(key, wd === 0 ? -6 : 1 - wd);
}

export function minutesOfTime(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** 알림 금지 시간대 안인지. from > to 면 자정을 넘는 구간(예: 23:00~07:00) */
export function isInQuietHours(date: Date, from: string, to: string, tz = DEFAULT_TIMEZONE): boolean {
  const p = zonedParts(date, tz);
  const now = p.hour * 60 + p.minute;
  const f = minutesOfTime(from);
  const t = minutesOfTime(to);
  if (f === t) return false;
  return f < t ? now >= f && now < t : now >= f || now < t;
}

const KO_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function koWeekday(key: string): string {
  return KO_WEEKDAYS[weekdayOfKey(key)];
}

/** "12월 1일 (월)" */
export function formatKoDate(key: string): string {
  const { month, day } = parseDateKey(key);
  return `${month}월 ${day}일 (${koWeekday(key)})`;
}

/** "오후 3:00" 대신 "15:00" — 앱 전체에서 24시간 표기를 쓴다 */
export function formatTime(iso: string, tz = DEFAULT_TIMEZONE): string {
  return toTimeKey(new Date(iso), tz);
}

/** 사람이 읽는 상대 날짜: 오늘/내일/모레/12월 4일 (목) */
export function relativeDayLabel(key: string, todayKey: string): string {
  const d = diffDays(todayKey, key);
  if (d === 0) return "오늘";
  if (d === 1) return "내일";
  if (d === 2) return "모레";
  if (d === -1) return "어제";
  return formatKoDate(key);
}
