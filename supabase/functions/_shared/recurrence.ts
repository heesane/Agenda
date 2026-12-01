// 습관 반복 규칙. RFC 5545 RRULE 중 개인 습관에 필요한 부분만 지원한다.
// FREQ=DAILY|WEEKLY|MONTHLY, INTERVAL, BYDAY(주간), BYMONTHDAY(월간)
// 범위를 좁혀 두면 AI 가 이상한 규칙을 만들어도 검증에서 걸린다.

import type { HabitRule } from "./types.ts";
import { addDaysToKey, diffDays, parseDateKey, weekdayOfKey } from "./time.ts";

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY";

export interface ParsedRule {
  freq: Freq;
  interval: number;
  /** 0=일 ... 6=토 */
  byDay: number[];
  byMonthDay: number[];
}

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export class RRuleError extends Error {}

export function parseRRule(input: string): ParsedRule {
  const body = input.trim().replace(/^RRULE:/i, "");
  if (!body) throw new RRuleError("빈 반복 규칙");
  const fields = new Map<string, string>();
  for (const part of body.split(";")) {
    const [k, v] = part.split("=");
    if (!k || v === undefined) throw new RRuleError(`잘못된 조각: ${part}`);
    fields.set(k.toUpperCase(), v.toUpperCase());
  }
  const freq = fields.get("FREQ");
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY") {
    throw new RRuleError(`지원하지 않는 FREQ: ${freq ?? "(없음)"}`);
  }
  for (const key of fields.keys()) {
    if (!["FREQ", "INTERVAL", "BYDAY", "BYMONTHDAY"].includes(key)) {
      throw new RRuleError(`지원하지 않는 필드: ${key}`);
    }
  }
  const interval = fields.has("INTERVAL") ? Number(fields.get("INTERVAL")) : 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
    throw new RRuleError("INTERVAL 은 1~365");
  }
  const byDay = (fields.get("BYDAY") ?? "")
    .split(",")
    .filter(Boolean)
    .map((code) => {
      const idx = DAY_CODES.indexOf(code);
      if (idx < 0) throw new RRuleError(`잘못된 BYDAY: ${code}`);
      return idx;
    });
  const byMonthDay = (fields.get("BYMONTHDAY") ?? "")
    .split(",")
    .filter(Boolean)
    .map((v) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 31) throw new RRuleError(`잘못된 BYMONTHDAY: ${v}`);
      return n;
    });
  if (byDay.length && freq !== "WEEKLY") throw new RRuleError("BYDAY 는 WEEKLY 에서만");
  if (byMonthDay.length && freq !== "MONTHLY") throw new RRuleError("BYMONTHDAY 는 MONTHLY 에서만");
  return { freq, interval, byDay, byMonthDay };
}

export function isValidRRule(input: string): boolean {
  try {
    parseRRule(input);
    return true;
  } catch {
    return false;
  }
}

/** 그 날짜에 습관을 해야 하는지 */
export function occursOn(rule: Pick<HabitRule, "rrule" | "start_date" | "end_date">, dateKey: string): boolean {
  if (dateKey < rule.start_date) return false;
  if (rule.end_date && dateKey > rule.end_date) return false;
  const r = parseRRule(rule.rrule);
  const days = diffDays(rule.start_date, dateKey);
  switch (r.freq) {
    case "DAILY":
      return days % r.interval === 0;
    case "WEEKLY": {
      const weekday = weekdayOfKey(dateKey);
      const targetDays = r.byDay.length ? r.byDay : [weekdayOfKey(rule.start_date)];
      if (!targetDays.includes(weekday)) return false;
      // 주 번호는 시작일이 속한 주(월요일 시작) 기준
      const startMonday = mondayOf(rule.start_date);
      const weeks = Math.floor(diffDays(startMonday, dateKey) / 7);
      return weeks % r.interval === 0;
    }
    case "MONTHLY": {
      const s = parseDateKey(rule.start_date);
      const d = parseDateKey(dateKey);
      const months = (d.year - s.year) * 12 + (d.month - s.month);
      if (months % r.interval !== 0) return false;
      const targets = r.byMonthDay.length ? r.byMonthDay : [s.day];
      return targets.includes(d.day);
    }
  }
}

function mondayOf(key: string): string {
  const wd = weekdayOfKey(key);
  return addDaysToKey(key, wd === 0 ? -6 : 1 - wd);
}

/** from 부터 days 일 동안 해야 하는 날짜들 */
export function occurrencesBetween(
  rule: Pick<HabitRule, "rrule" | "start_date" | "end_date">,
  fromKey: string,
  days: number,
): string[] {
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const key = addDaysToKey(fromKey, i);
    if (occursOn(rule, key)) out.push(key);
  }
  return out;
}

/**
 * 연속 기록. 오늘 해야 하는데 아직 안 했으면 끊긴 걸로 치지 않고 어제부터 센다.
 * 해야 하는 날만 세므로 주 3회 습관도 자연스럽게 이어진다.
 */
export function computeStreak(
  rule: Pick<HabitRule, "rrule" | "start_date" | "end_date">,
  doneDates: ReadonlySet<string>,
  todayKey: string,
  maxLookbackDays = 400,
): number {
  let streak = 0;
  for (let i = 0; i < maxLookbackDays; i++) {
    const key = addDaysToKey(todayKey, -i);
    if (key < rule.start_date) break;
    if (!occursOn(rule, key)) continue;
    if (doneDates.has(key)) {
      streak++;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

const KO_DAY = ["일", "월", "화", "수", "목", "금", "토"];

/** "매일", "평일", "월·수·금", "2일마다", "매월 1일" */
export function describeRRule(input: string): string {
  let r: ParsedRule;
  try {
    r = parseRRule(input);
  } catch {
    return input;
  }
  if (r.freq === "DAILY") return r.interval === 1 ? "매일" : `${r.interval}일마다`;
  if (r.freq === "WEEKLY") {
    const sorted = [...r.byDay].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    let days = sorted.map((d) => KO_DAY[d]).join("·");
    if (sorted.join() === "1,2,3,4,5") days = "평일";
    if (sorted.join() === "6,0") days = "주말";
    if (sorted.length === 7) days = "매일";
    const prefix = r.interval === 1 ? "매주" : `${r.interval}주마다`;
    return days ? (r.interval === 1 && (days === "평일" || days === "주말" || days === "매일") ? days : `${prefix} ${days}`) : prefix;
  }
  const prefix = r.interval === 1 ? "매월" : `${r.interval}개월마다`;
  return r.byMonthDay.length ? `${prefix} ${r.byMonthDay.join("·")}일` : prefix;
}
