// 스냅샷에서 화면에 필요한 모양을 뽑는 순수 함수. 화면 컴포넌트는 계산하지 않고 이 결과만 그린다.
import { computeStreak, occursOn } from "@shared/recurrence.ts";
import { dayRangeUtc, toDateKey } from "@shared/time.ts";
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

  const todayEvents = snapshot.items
    .filter((i) => i.kind === "event" && i.starts_at && new Date(i.starts_at) >= start && new Date(i.starts_at) < end)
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
  const raw = events
    .filter((e) => !e.all_day && e.starts_at)
    .map((item) => {
      const s = Math.max(new Date(item.starts_at!).getTime(), dayStart);
      const eRaw = new Date(item.ends_at ?? item.starts_at!).getTime();
      const e = Math.min(Math.max(eRaw, s + 30 * 60000), end.getTime());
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
