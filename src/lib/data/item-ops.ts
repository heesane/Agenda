// 항목을 만들고 고칠 때 저장소 구현과 상관없이 같은 규칙을 쓰도록 모아 둔 순수 함수들.
import { buildFixedReminders, type NewReminder } from "@shared/reminders.ts";
import type { CreateItemInput, UpdateItemInput } from "@shared/schemas.ts";
import { toDateKey } from "@shared/time.ts";
import type { HabitRule, Item, ItemSource } from "@shared/types.ts";
import { DEFAULT_TIMEZONE } from "@shared/types.ts";

export type ItemDraft = Omit<Item, "id" | "user_id" | "created_at">;
export type HabitRuleDraft = Omit<HabitRule, "item_id">;

const toUtcIso = (v: string | null | undefined) => (v ? new Date(v).toISOString() : null);

export function draftFromInput(input: CreateItemInput, source: ItemSource, now: Date): { item: ItemDraft; rule: HabitRuleDraft | null } {
  const item: ItemDraft = {
    kind: input.kind,
    title: input.title.trim(),
    notes: input.notes?.trim() || null,
    starts_at: input.kind === "event" ? toUtcIso(input.starts_at) : null,
    ends_at: input.kind === "event" ? toUtcIso(input.ends_at) : null,
    due_at: input.kind === "task" ? toUtcIso(input.due_at) : null,
    all_day: input.kind === "event" ? Boolean(input.all_day) : false,
    timezone: DEFAULT_TIMEZONE,
    source,
    external_id: null,
    external_url: null,
    done_at: null,
    parent_id: input.kind === "event" ? (input.parent_id ?? null) : null,
    version: 1,
  };
  const rule: HabitRuleDraft | null =
    input.kind === "habit"
      ? { rrule: input.rrule ?? "FREQ=DAILY", times: [...(input.times ?? ["09:00"])].sort(), start_date: toDateKey(now), end_date: null }
      : null;
  return { item, rule };
}

/** 고친 뒤의 항목·규칙. 종류가 바뀌면 안 맞는 필드를 비운다 */
export function applyUpdate(item: Item, rule: HabitRule | null, input: UpdateItemInput, now: Date): { item: Item; rule: HabitRule | null } {
  const kind = input.kind ?? item.kind;
  // Google 일정은 Google 에 일정으로 쓰므로 종류를 바꿀 수 없다 (저장은 저장소가 gcal-sync 로 보낸다)
  if (item.source === "gcal" && kind !== "event") throw new Error("Google 일정은 할 일·습관으로 바꿀 수 없어요");
  const next: Item = {
    ...item,
    kind,
    title: input.title?.trim() ?? item.title,
    notes: input.notes === undefined ? item.notes : input.notes?.trim() || null,
    starts_at: input.starts_at === undefined ? item.starts_at : toUtcIso(input.starts_at),
    ends_at: input.ends_at === undefined ? item.ends_at : toUtcIso(input.ends_at),
    due_at: input.due_at === undefined ? item.due_at : toUtcIso(input.due_at),
    all_day: input.all_day ?? item.all_day,
  };
  if (kind !== "event") { next.starts_at = null; next.ends_at = null; next.all_day = false; }
  if (kind !== "task") next.due_at = null;
  if (kind === "event" && !next.starts_at) throw new Error("일정은 시작 시각이 필요해요");

  let nextRule: HabitRule | null = null;
  if (kind === "habit") {
    nextRule = {
      item_id: item.id,
      rrule: input.rrule ?? rule?.rrule ?? "FREQ=DAILY",
      times: [...(input.times ?? rule?.times ?? ["09:00"])].sort(),
      start_date: rule?.start_date ?? toDateKey(now),
      end_date: rule?.end_date ?? null,
    };
  }
  return { item: next, rule: nextRule };
}

export function remindersFor(item: Item, rule: HabitRule | null, now: Date, remindBeforeMin?: number): NewReminder[] {
  return buildFixedReminders(item, rule, { now, remindBeforeMin });
}
