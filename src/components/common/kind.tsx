import type { ItemKind } from "@shared/types.ts";
import { cn } from "@/lib/utils";

export const KIND_LABEL: Record<ItemKind, string> = { event: "일정", task: "할 일", habit: "습관" };
export const KIND_OPTIONS = (["event", "task", "habit"] as const).map((value) => ({ value, label: KIND_LABEL[value] }));

const DOT: Record<ItemKind, string> = { event: "bg-event", task: "bg-task", habit: "bg-habit" };
const BADGE: Record<ItemKind, string> = {
  event: "bg-event-soft text-event",
  task: "bg-task-soft text-task",
  habit: "bg-habit-soft text-habit",
};

export function KindDot({ kind, className }: { kind: ItemKind; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", DOT[kind], className)} />;
}

export function KindBadge({ kind, className }: { kind: ItemKind; className?: string }) {
  return <span className={cn("inline-flex h-5 items-center rounded-md px-1.5 text-[11px] font-medium", BADGE[kind], className)}>{KIND_LABEL[kind]}</span>;
}
