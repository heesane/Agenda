// 스냅샷에서 화면에 필요한 모양을 뽑는 순수 함수. 화면 컴포넌트는 계산하지 않고 이 결과만 그린다.
import { computeStreak, occursOn } from "@shared/recurrence.ts";
import { addDaysToKey, dayRangeUtc, toDateKey } from "@shared/time.ts";
import type { HabitRule, Item, Reminder, TodayEntry } from "@shared/types.ts";
import type { Snapshot } from "./repository";

export interface TodayView {
  dateKey: string;
  habits: TodayEntry[];
  /** 오늘 마감이거나 지난 것 + 마감 없는 것 */
  tasks: TodayEntry[];
  /** 오늘 완료한 할 일 */
  doneTasks: TodayEntry[];
  /** 앞으로 올 일정 하나 (지금 진행 중 포함) */
  nextEvent: Item | null;
  todayEvents: Item[];
  /** AI 가 잡은, 아직 안 울린 준비 알림 */
  aiReminders: Reminder[];
  progress: { done: number; total: number };
}

export function ruleMap(rules: HabitRule[]): Map<string, HabitRule> {
  return new Map(rules.map((r) => [r.item_id, r]));
}

export function selectToday(snapshot: Snapshot, now: Date): TodayView {
  const dateKey = toDateKey(now);
  const rules = ruleMap(snapshot.habitRules);
  const checkinsByItem = new Map<string, Set<string>>();
  for (const c of snapshot.checkins) {
    let set = checkinsByItem.get(c.item_id);
    if (!set) checkinsByItem.set(c.item_id, (set = new Set()));
    set.add(c.date);
  }

  const habits: TodayEntry[] = [];
  const tasks: TodayEntry[] = [];
  const doneTasks: TodayEntry[] = [];
  const { start, end } = dayRangeUtc(dateKey);

  for (const item of snapshot.items) {
    if (item.kind === "habit") {
      const rule = rules.get(item.id);
      if (!rule || !occursOn(rule, dateKey)) continue;
      const dates = checkinsByItem.get(item.id) ?? new Set<string>();
      habits.push({ item, times: rule.times, done: dates.has(dateKey), streak: computeStreak(rule, dates, dateKey) });
    } else if (item.kind === "task") {
      const due = item.due_at ? new Date(item.due_at) : null;
      if (item.done_at) {
        if (toDateKey(new Date(item.done_at)) === dateKey) doneTasks.push({ item, times: [], done: true, streak: 0 });
        continue;
      }
      // 미래 마감(내일 이후)은 오늘 화면에서 뺀다
      if (due && due >= end) continue;
      tasks.push({ item, times: [], done: false, streak: 0 });
    }
  }

  habits.sort((a, b) => (a.times[0] ?? "").localeCompare(b.times[0] ?? "") || a.item.title.localeCompare(b.item.title, "ko"));
  tasks.sort((a, b) => {
    const ad = a.item.due_at ?? "9999";
    const bd = b.item.due_at ?? "9999";
    return ad.localeCompare(bd) || a.item.created_at.localeCompare(b.item.created_at);
  });

  // 시각 있는 일정은 오늘 시작한 것, 종일 일정은 오늘에 걸친 것 (여러 날 일정의 가운데 날 포함)
  const todayEvents = snapshot.items
    .filter((i) => i.kind === "event" && i.starts_at && (i.all_day ? eventDays(i).includes(dateKey) : new Date(i.starts_at) >= start && new Date(i.starts_at) < end))
    .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!));
  const nextEvent =
    snapshot.items
      .filter((i) => i.kind === "event" && i.starts_at && !i.all_day && new Date(i.ends_at ?? i.starts_at) > now)
      .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!))[0] ?? null;

  const aiReminders = snapshot.reminders
    .filter((r) => r.created_by === "ai" && r.status === "pending" && new Date(r.fire_at) > now)
    .sort((a, b) => a.fire_at.localeCompare(b.fire_at));

  const total = habits.length + tasks.length + doneTasks.length;
  const done = habits.filter((h) => h.done).length + doneTasks.length;
  return { dateKey, habits, tasks, doneTasks, nextEvent, todayEvents, aiReminders, progress: { done, total } };
}

/** 캘린더: 기간 안의 일정만 (습관은 섞지 않는다) */
/** 일정이 걸친 날짜들. 종일 일정은 시작일부터 끝 날짜까지 (여러 날 일정), 시각 있는 일정은 시작일 하나 */
export function eventDays(e: Item, max = 62): string[] {
  if (!e.starts_at) return [];
  const first = toDateKey(new Date(e.starts_at));
  if (!e.all_day || !e.ends_at) return [first];
  const last = toDateKey(new Date(e.ends_at));
  const out = [first];
  for (let k = first; k < last && out.length < max; ) out.push((k = addDaysToKey(k, 1)));
  return out;
}

/** 공유 일정에 속한 항목인지 (멤버가 둘 이상이거나 남이 만든 공유 일정). 달력에서 내 일정과 구분해 표시한다 */
export function isSharedItem(snapshot: Pick<Snapshot, "members" | "userId" | "items">, item: Item): boolean {
  const tripId = item.parent_id ?? item.id;
  if (snapshot.members.filter((m) => m.event_id === tripId).length > 1) return true;
  if (!item.parent_id) return item.user_id !== snapshot.userId && snapshot.userId !== null;
  const trip = snapshot.items.find((i) => i.id === tripId);
  return Boolean(trip && snapshot.userId && trip.user_id !== snapshot.userId);
}

export function selectEvents(snapshot: Snapshot, from: Date, to: Date): Item[] {
  return snapshot.items
    .filter((i) => {
      if (i.kind !== "event" || !i.starts_at) return false;
      const s = new Date(i.starts_at);
      const e = new Date(i.ends_at ?? i.starts_at);
      return s < to && e >= from;
    })
    .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!));
}

export interface PositionedEvent {
  item: Item;
  /** 하루 안에서 분 단위 시작·끝 (0~1440) */
  startMin: number;
  endMin: number;
  /** 겹치는 일정끼리 나눠 쓰는 열 */
  column: number;
  columns: number;
}

/** 주간 뷰 배치: 겹치는 일정은 옆으로 나란히 둔다 */
export function layoutDay(events: Item[], dateKey: string): PositionedEvent[] {
  const { start, end } = dayRangeUtc(dateKey);
  const dayStart = start.getTime();
  const dayEnd = end.getTime();
  const raw = events
    .filter((e) => !e.all_day && e.starts_at)
    // 이 날에 걸친 일정만. 주간 뷰는 한 주 일정을 날마다 넘기므로, 전날 끝난 일정을 거르지 않으면
    // 시작을 00:00 으로 당긴 30분짜리로 다음 날 맨 위에 쌓인다. 끝이 없거나 0분이면 시작 시각으로 판단한다
    .filter((e) => {
      const sRaw = new Date(e.starts_at!).getTime();
      const eRaw = new Date(e.ends_at ?? e.starts_at!).getTime();
      return sRaw < dayEnd && (eRaw > dayStart || sRaw >= dayStart);
    })
    .map((item) => {
      const s = Math.max(new Date(item.starts_at!).getTime(), dayStart);
      const eRaw = new Date(item.ends_at ?? item.starts_at!).getTime();
      const e = Math.min(Math.max(eRaw, s + 30 * 60000), dayEnd);
      return { item, startMin: Math.round((s - dayStart) / 60000), endMin: Math.round((e - dayStart) / 60000) };
    })
    .filter((x) => x.startMin < 1440)
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const out: PositionedEvent[] = [];
  let cluster: (typeof raw[number] & { column: number })[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...cluster.map((c) => c.column + 1));
    for (const c of cluster) out.push({ ...c, columns });
    cluster = [];
  };
  for (const ev of raw) {
    if (ev.startMin >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((c) => c.endMin > ev.startMin).map((c) => c.column));
    let column = 0;
    while (used.has(column)) column++;
    cluster.push({ ...ev, column });
    clusterEnd = Math.max(clusterEnd, ev.endMin);
  }
  if (cluster.length) flush();
  return out;
}

/** 목록 화면: 할 일 전체(마감별 묶음)와 습관 전체 */
export interface TaskGroup {
  key: "overdue" | "today" | "upcoming" | "someday";
  title: string;
  items: Item[];
  /** "오늘" 묶음에만: 오늘 하는 날인 습관. 체크는 습관 체크로 기록된다 */
  habits: HabitListEntry[];
}

export interface HabitListEntry {
  item: Item;
  rule: HabitRule | null;
  /** 오늘 해야 하는 날인지 */
  dueToday: boolean;
  doneToday: boolean;
  streak: number;
  /** 끝나는 날이 지났으면 true */
  ended: boolean;
}

export interface ListsView {
  dateKey: string;
  taskGroups: TaskGroup[];
  /** 남은 할 일 + 오늘 아직 안 한 습관 */
  openCount: number;
  /** 끝낸 할 일, 최근에 끝낸 것부터 */
  doneTasks: Item[];
  habits: HabitListEntry[];
}

export function selectLists(snapshot: Snapshot, now: Date): ListsView {
  const dateKey = toDateKey(now);
  const rules = ruleMap(snapshot.habitRules);
  const checkinsByItem = new Map<string, Set<string>>();
  for (const c of snapshot.checkins) {
    let set = checkinsByItem.get(c.item_id);
    if (!set) checkinsByItem.set(c.item_id, (set = new Set()));
    set.add(c.date);
  }

  const groups: Record<TaskGroup["key"], Item[]> = { overdue: [], today: [], upcoming: [], someday: [] };
  const doneTasks: Item[] = [];
  const habits: HabitListEntry[] = [];

  for (const item of snapshot.items) {
    if (item.kind === "task") {
      if (item.done_at) {
        doneTasks.push(item);
        continue;
      }
      if (!item.due_at) groups.someday.push(item);
      else {
        const k = toDateKey(new Date(item.due_at));
        groups[k < dateKey ? "overdue" : k === dateKey ? "today" : "upcoming"].push(item);
      }
    } else if (item.kind === "habit") {
      const rule = rules.get(item.id) ?? null;
      const dates = checkinsByItem.get(item.id) ?? new Set<string>();
      const ended = rule?.end_date != null && rule.end_date < dateKey;
      const dueToday = rule !== null && !ended && occursOn(rule, dateKey);
      habits.push({ item, rule, dueToday, doneToday: dates.has(dateKey), streak: rule ? computeStreak(rule, dates, dateKey) : 0, ended });
    }
  }

  const byDue = (a: Item, b: Item) => (a.due_at ?? "").localeCompare(b.due_at ?? "") || a.title.localeCompare(b.title, "ko");
  for (const k of ["overdue", "today", "upcoming"] as const) groups[k].sort(byDue);
  groups.someday.sort((a, b) => b.created_at.localeCompare(a.created_at));
  doneTasks.sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  // 끝난 습관은 맨 뒤, 나머지는 첫 시각 → 제목 순
  habits.sort((a, b) => Number(a.ended) - Number(b.ended) || (a.rule?.times[0] ?? "").localeCompare(b.rule?.times[0] ?? "") || a.item.title.localeCompare(b.item.title, "ko"));

  const TITLES: Record<TaskGroup["key"], string> = { overdue: "마감 지남", today: "오늘", upcoming: "앞으로", someday: "마감 없음" };
  const todayHabits = habits.filter((h) => h.dueToday);
  const taskGroups = (["overdue", "today", "upcoming", "someday"] as const)
    .map((key) => ({ key, title: TITLES[key], items: groups[key], habits: key === "today" ? todayHabits : [] }))
    .filter((g) => g.items.length + g.habits.length > 0);
  const openCount = taskGroups.reduce((n, g) => n + g.items.length, 0) + todayHabits.filter((h) => !h.doneToday).length;
  return { dateKey, taskGroups, openCount, doneTasks, habits };
}
