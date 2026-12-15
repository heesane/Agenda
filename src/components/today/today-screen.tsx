"use client";
import { BellOff, ChevronDown, ChevronRight, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { describeRRule } from "@shared/recurrence.ts";
import { formatKoDate, formatTime, relativeDayLabel, toDateKey } from "@shared/time.ts";
import type { HabitRule, Item, Reminder, TodayEntry } from "@shared/types.ts";
import { PageHeader } from "@/components/common/page-header";
import { ItemEditorDialog, type EditorSeed } from "@/components/items/item-editor-dialog";
import { Nari } from "@/components/nari/nari";
import { Skeleton } from "@/components/ui/skeleton";
import { useDismissReminder, useNow, useTodayView, useToggleHabit, useToggleTask } from "@/lib/data/hooks";
import { ruleMap } from "@/lib/data/selectors";
import { dismissItemNotifications } from "@/lib/push/service-worker";
import { cn } from "@/lib/utils";
import { DayTimeline } from "./day-timeline";
import { InlineAdd } from "./inline-add";
import { NextEventCard } from "./next-event-card";
import { StreakCheck } from "./streak-check";
import { TaskCheck } from "./task-check";

export function TodayScreen() {
  const now = useNow();
  const { view, isLoading, snapshot } = useTodayView(now);
  const toggleHabit = useToggleHabit();
  const toggleTask = useToggleTask();
  const dismiss = useDismissReminder();
  const [editing, setEditing] = useState<{ item: Item | null; seed?: EditorSeed } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const rules = ruleMap(snapshot.habitRules);

  const onHabit = (entry: TodayEntry) => {
    const done = !entry.done;
    toggleHabit.mutate({ itemId: entry.item.id, date: view.dateKey, done });
    if (done) void dismissItemNotifications(entry.item.id);
  };
  const onTask = (entry: TodayEntry) => {
    const done = !entry.done;
    toggleTask.mutate({ id: entry.item.id, done });
    if (done) {
      void dismissItemNotifications(entry.item.id);
      toast(`${entry.item.title} 끝!`, { action: { label: "되돌리기", onClick: () => toggleTask.mutate({ id: entry.item.id, done: false }) } });
    }
  };

  const { done, total } = view.progress;
  const allDone = total > 0 && done === total;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 gap-10 lg:px-4">
      <div className="min-w-0 flex-1 lg:max-w-2xl">
        <PageHeader
          title="오늘"
          subtitle={
            <span className="tabular">
              {formatKoDate(view.dateKey)}
              {total > 0 && <> · {allDone ? "다 끝냈어요" : `${total}개 중 ${done}개 끝`}</>}
            </span>
          }
        />
        {total > 0 && (
          <div className="mx-5 mb-6 h-1 overflow-hidden rounded-full bg-muted md:mx-8" aria-hidden>
            <div className="h-full rounded-full bg-habit transition-[width] duration-500 ease-out" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        )}

        <div className="flex flex-col gap-8 px-5 pb-10 md:px-8">
          {isLoading ? (
            <LoadingRows />
          ) : (
            <>
              <NextEventCard event={view.nextEvent} now={now} onOpen={(item) => setEditing({ item })} />

              {(allDone || (total === 0 && view.todayEvents.length === 0)) && (
                <div className="-my-2 flex items-center gap-3 text-sm text-muted-foreground" role="status">
                  <Nari mood={allDone ? "done" : "empty"} size={56} />
                  <p>{allDone ? "오늘 할 거 다 끝냈어요" : "오늘 잡힌 일이 없어요"}</p>
                </div>
              )}

              <Section title="습관" count={view.habits.length} empty="오늘 할 습관이 없어요" onAdd={() => setEditing({ item: null, seed: { kind: "habit" } })}>
                {view.habits.map((entry, i) => (
                  <HabitRow key={entry.item.id} tour={i === 0 ? "today-habit" : undefined} entry={entry} rule={rules.get(entry.item.id)} onToggle={() => onHabit(entry)} onOpen={() => setEditing({ item: entry.item })} />
                ))}
              </Section>

              <Section tour="today-tasks" title="할 일" count={view.tasks.length} empty={view.doneTasks.length ? "남은 할 일이 없어요" : "오늘은 할 일이 없어요"}>
                {view.tasks.map((entry) => (
                  <TaskRow key={entry.item.id} entry={entry} today={view.dateKey} onToggle={() => onTask(entry)} onOpen={() => setEditing({ item: entry.item })} />
                ))}
                <InlineAdd />
              </Section>

              {view.aiReminders.length > 0 && <AiReminders reminders={view.aiReminders} items={snapshot.items} today={view.dateKey} onDismiss={(id) => dismiss.mutate(id)} />}

              {view.doneTasks.length > 0 && (
                <div>
                  <button type="button" onClick={() => setShowDone((v) => !v)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" aria-expanded={showDone}>
                    {showDone ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    끝낸 할 일 {view.doneTasks.length}
                  </button>
                  {showDone && (
                    <ul className="mt-2">
                      {view.doneTasks.map((entry) => (
                        <TaskRow key={entry.item.id} entry={entry} today={view.dateKey} onToggle={() => onTask(entry)} onOpen={() => setEditing({ item: entry.item })} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <aside data-tour="today-timeline" className="hidden w-72 shrink-0 pt-10 lg:block">
        <div className="sticky top-6 h-[calc(100dvh-5rem)]">
          <DayTimeline view={view} rules={rules} now={now} onOpen={(item) => setEditing({ item })} onCreateAt={(time) => setEditing({ item: null, seed: { kind: "event", dateKey: view.dateKey, time } })} />
        </div>
      </aside>

      <ItemEditorDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.item ?? null}
        rule={editing?.item ? (rules.get(editing.item.id) ?? null) : null}
        seed={editing?.seed}
      />
    </div>
  );
}

function Section({ title, count, empty, onAdd, tour, children }: { title: string; count: number; empty: string; onAdd?: () => void; tour?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} data-tour={tour}>
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-muted-foreground">
          {title} {count > 0 && <span className="ml-1 font-normal tabular">{count}</span>}
        </h2>
        {onAdd && (
          <button type="button" onClick={onAdd} className="text-xs text-muted-foreground hover:text-foreground">
            추가
          </button>
        )}
      </div>
      <ul className="flex flex-col">
        {count === 0 && <li className="py-2 text-sm text-muted-foreground">{empty}</li>}
        {children}
      </ul>
    </section>
  );
}

function HabitRow({ entry, rule, onToggle, onOpen, tour }: { entry: TodayEntry; rule?: HabitRule; onToggle: () => void; onOpen: () => void; tour?: string }) {
  return (
    <li data-tour={tour} className="group flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0">
      <StreakCheck done={entry.done} onToggle={onToggle} label={`${entry.item.title} ${entry.done ? "체크 해제" : "체크"}`} />
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-baseline gap-2 py-3 text-left">
        <span className={cn("truncate text-[15px] transition-colors", entry.done && "text-muted-foreground")}>{entry.item.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular">
          {entry.times.join(" · ")}
          {rule && rule.rrule !== "FREQ=DAILY" && <span className="ml-1.5">{describeRRule(rule.rrule)}</span>}
        </span>
      </button>
      {entry.streak > 0 && (
        <span className="shrink-0 text-xs text-muted-foreground tabular" title="연속 기록">
          <span className={cn("font-semibold", entry.done ? "text-habit" : "text-foreground")}>{entry.streak}</span>일 연속
        </span>
      )}
    </li>
  );
}

function TaskRow({ entry, today, onToggle, onOpen }: { entry: TodayEntry; today: string; onToggle: () => void; onOpen: () => void }) {
  const due = entry.item.due_at ? new Date(entry.item.due_at) : null;
  const dueKey = due ? toDateKey(due) : null;
  const overdue = !entry.done && dueKey !== null && dueKey < today;
  const dueTime = due ? formatTime(entry.item.due_at!) : null;
  return (
    <li className="group flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0">
      <span className="flex w-7 justify-center">
        <TaskCheck done={entry.done} onToggle={onToggle} label={`${entry.item.title} ${entry.done ? "완료 취소" : "완료"}`} />
      </span>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-baseline gap-2 py-3 text-left">
        <span className={cn("truncate text-[15px]", entry.done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{entry.item.title}</span>
        {dueKey && !entry.done && (
          <span className={cn("shrink-0 text-xs tabular", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
            {overdue ? `${relativeDayLabel(dueKey, today)} 마감 지남` : dueTime && dueTime !== "23:59" ? `${dueTime}까지` : "오늘까지"}
          </span>
        )}
      </button>
    </li>
  );
}

function AiReminders({ reminders, items, today, onDismiss }: { reminders: Reminder[]; items: Item[]; today: string; onDismiss: (id: string) => void }) {
  const titleOf = new Map(items.map((i) => [i.id, i.title]));
  return (
    <section aria-label="AI가 잡은 알림" className="rounded-xl border border-dashed p-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
        <Sparkles className="size-3.5" /> AI가 잡은 알림
      </h2>
      <ul className="flex flex-col gap-1">
        {reminders.map((r) => {
          const key = toDateKey(new Date(r.fire_at));
          return (
            <li key={r.id} className="flex items-center gap-3 text-sm">
              <span className="min-w-11 shrink-0 text-xs text-muted-foreground tabular">
                {key === today ? "" : `${relativeDayLabel(key, today)} `}
                {formatTime(r.fire_at)}
              </span>
              <span className="min-w-0 flex-1 truncate" title={r.item_id ? titleOf.get(r.item_id) : undefined}>
                {r.body}
              </span>
              <button type="button" onClick={() => onDismiss(r.id)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`"${r.body}" 알림 끄기`}>
                <BellOff className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-3" aria-busy>
      <Skeleton className="h-14 w-full rounded-xl" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  );
}
