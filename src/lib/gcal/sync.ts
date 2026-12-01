// 외부 캘린더 일정과 앱의 gcal 항목을 비교해 무엇을 더하고 고치고 뺄지 정한다 (순수 함수).
import type { Item } from "@shared/types.ts";
import type { ExternalEvent } from "./types";

export interface ImportPlan {
  toAdd: ExternalEvent[];
  toUpdate: { item: Item; event: ExternalEvent }[];
  toRemove: Item[];
}

export function planImport(existing: Item[], events: ExternalEvent[], from: Date, to: Date): ImportPlan {
  const mine = existing.filter((i) => i.source === "gcal" && i.external_id);
  const byExternal = new Map(mine.map((i) => [i.external_id!, i]));
  const seen = new Set<string>();
  const plan: ImportPlan = { toAdd: [], toUpdate: [], toRemove: [] };
  for (const e of events) {
    seen.add(e.id);
    const item = byExternal.get(e.id);
    if (!item) plan.toAdd.push(e);
    else if (item.title !== e.title || item.starts_at !== e.startsAt || item.ends_at !== e.endsAt || item.all_day !== e.allDay || item.notes !== e.notes) {
      plan.toUpdate.push({ item, event: e });
    }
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
  return { kind: "event" as const, title: e.title, starts_at: e.startsAt, ends_at: e.endsAt, all_day: e.allDay, notes: e.notes, source: "gcal" as const, external_id: e.id };
}
