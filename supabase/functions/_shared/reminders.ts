// 알림 큐 규칙.
// - 정해진 시각 알림(fixed): Ted 가 만든 항목에서 바로 계산한다.
// - 준비 알림(prep): planner 가 제안하고, 여기 안전장치를 통과한 것만 저장한다.

import { occursOn } from "./recurrence.ts";
import { addDaysToKey, formatTime, isInQuietHours, toDateKey, zonedToUtc } from "./time.ts";
import type { HabitRule, Item, Reminder } from "./types.ts";
import { DEFAULT_TIMEZONE } from "./types.ts";

export type NewReminder = Pick<Reminder, "item_id" | "kind" | "body" | "created_by" | "fire_at">;

export const DEFAULT_EVENT_LEAD_MIN = 10;
export const TASK_DUE_MORNING = "09:00";

export interface FixedReminderOptions {
  now: Date;
  /** 일정 시작 몇 분 전에 알릴지 */
  remindBeforeMin?: number;
  tz?: string;
}

/** 항목 하나에서 정해진 시각 알림들을 만든다. 습관은 오늘·내일치만 만든다. */
export function buildFixedReminders(
  item: Pick<Item, "id" | "kind" | "title" | "starts_at" | "due_at" | "all_day" | "done_at">,
  habit: Pick<HabitRule, "rrule" | "times" | "start_date" | "end_date"> | null,
  opts: FixedReminderOptions,
): NewReminder[] {
  const tz = opts.tz ?? DEFAULT_TIMEZONE;
  const out: NewReminder[] = [];
  const nowMs = opts.now.getTime();

  if (item.kind === "event" && item.starts_at) {
    const lead = opts.remindBeforeMin ?? DEFAULT_EVENT_LEAD_MIN;
    const start = new Date(item.starts_at);
    const fire = item.all_day
      ? zonedToUtc(toDateKey(start, tz), TASK_DUE_MORNING, tz)
      : new Date(start.getTime() - lead * 60000);
    if (fire.getTime() > nowMs) {
      const when = item.all_day ? "오늘" : lead === 0 ? "지금" : `${lead}분 뒤 (${formatTime(item.starts_at, tz)})`;
      out.push({ item_id: item.id, kind: "fixed", created_by: "user", fire_at: fire.toISOString(), body: `${item.title} — ${when}` });
    }
  }

  if (item.kind === "task" && item.due_at && !item.done_at) {
    const dueKey = toDateKey(new Date(item.due_at), tz);
    const fire = zonedToUtc(dueKey, TASK_DUE_MORNING, tz);
    if (fire.getTime() > nowMs) {
      out.push({ item_id: item.id, kind: "fixed", created_by: "user", fire_at: fire.toISOString(), body: `오늘 마감: ${item.title}` });
    }
  }

  if (item.kind === "habit" && habit) {
    const today = toDateKey(opts.now, tz);
    for (const key of [today, addDaysToKey(today, 1)]) {
      if (!occursOn(habit, key)) continue;
      for (const time of habit.times) {
        const fire = zonedToUtc(key, time, tz);
        if (fire.getTime() > nowMs) {
          out.push({ item_id: item.id, kind: "fixed", created_by: "user", fire_at: fire.toISOString(), body: `${item.title} 할 시간이야` });
        }
      }
    }
  }

  return out;
}

export const PREP_LIMITS = {
  perDay: 5,
  perItem: 2,
  horizonHours: 48,
} as const;

export interface PrepCandidate {
  item_id?: string;
  body: string;
  fire_at: string;
}

export interface PrepFilterContext {
  now: Date;
  quietFrom: string;
  quietTo: string;
  /** 이미 큐에 있는(취소되지 않은) 준비 알림 */
  existing: Pick<Reminder, "item_id" | "fire_at" | "body">[];
  /** 존재하는 항목 id. 없는 항목을 가리키는 제안은 버린다 */
  itemIds: ReadonlySet<string>;
  tz?: string;
}

export interface PrepFilterResult {
  accepted: PrepCandidate[];
  rejected: { candidate: PrepCandidate; reason: string }[];
}

/** 준비 알림 안전장치: 하루 5개, 방해 금지 시간 안 됨, 같은 항목 2개까지, 48시간 안, 중복 안 됨 */
export function filterPrepCandidates(candidates: PrepCandidate[], ctx: PrepFilterContext): PrepFilterResult {
  const tz = ctx.tz ?? DEFAULT_TIMEZONE;
  const perDay = new Map<string, number>();
  const perItem = new Map<string, number>();
  const seen = new Set<string>();
  for (const r of ctx.existing) {
    const day = toDateKey(new Date(r.fire_at), tz);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (r.item_id) perItem.set(r.item_id, (perItem.get(r.item_id) ?? 0) + 1);
    seen.add(`${r.item_id ?? ""}|${r.body.trim()}`);
  }

  const result: PrepFilterResult = { accepted: [], rejected: [] };
  const horizon = ctx.now.getTime() + PREP_LIMITS.horizonHours * 3600_000;
  const sorted = [...candidates].sort((a, b) => a.fire_at.localeCompare(b.fire_at));

  for (const c of sorted) {
    const fire = new Date(c.fire_at);
    const reject = (reason: string) => result.rejected.push({ candidate: c, reason });
    if (Number.isNaN(fire.getTime())) { reject("시각이 잘못됨"); continue; }
    if (fire.getTime() <= ctx.now.getTime()) { reject("이미 지난 시각"); continue; }
    if (fire.getTime() > horizon) { reject("48시간 밖"); continue; }
    if (isInQuietHours(fire, ctx.quietFrom, ctx.quietTo, tz)) { reject("방해 금지 시간"); continue; }
    if (c.item_id && !ctx.itemIds.has(c.item_id)) { reject("없는 항목"); continue; }
    const key = `${c.item_id ?? ""}|${c.body.trim()}`;
    if (seen.has(key)) { reject("같은 알림이 이미 있음"); continue; }
    const day = toDateKey(fire, tz);
    if ((perDay.get(day) ?? 0) >= PREP_LIMITS.perDay) { reject("하루 한도 초과"); continue; }
    if (c.item_id && (perItem.get(c.item_id) ?? 0) >= PREP_LIMITS.perItem) { reject("항목당 한도 초과"); continue; }

    seen.add(key);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (c.item_id) perItem.set(c.item_id, (perItem.get(c.item_id) ?? 0) + 1);
    result.accepted.push(c);
  }
  return result;
}

/** planner 입력 해시. 항목이 바뀌지 않았으면 Claude 를 부르지 않는다 */
export async function hashPlannerInput(payload: unknown): Promise<string> {
  const text = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
