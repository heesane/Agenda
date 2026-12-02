"use client";
// 목록: 할 일과 습관을 날짜와 상관없이 전부 보고 관리하는 곳. 오늘 화면은 "오늘 할 것"만 보여 주므로 여기서 전체를 본다.
// 줄을 누르면 편집 창(고치기·지우기), 체크로 완료·오늘 체크.
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { describeRRule } from "@shared/recurrence.ts";
import { formatTime, relativeDayLabel, toDateKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import { ItemEditorDialog, type EditorSeed } from "@/components/items/item-editor-dialog";
import { StreakCheck } from "@/components/today/streak-check";
import { TaskCheck } from "@/components/today/task-check";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useListsView, useNow, useToggleHabit, useToggleTask } from "@/lib/data/hooks";
import { ruleMap, type HabitListEntry } from "@/lib/data/selectors";
import { dismissItemNotifications } from "@/lib/push/service-worker";
import { cn } from "@/lib/utils";

type Tab = "task" | "habit";
const TABS = [
  { value: "task", label: "할 일" },
  { value: "habit", label: "습관" },
] as const;
const TAB_KEY = "agenda:lists-tab";

function initialTab(): Tab {
  try {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q === "habit" || q === "task") return q;
    return localStorage.getItem(TAB_KEY) === "habit" ? "habit" : "task";
  } catch {
    return "task";
  }
}

export function ListsScreen() {
  const now = useNow();
  const { view, isLoading, snapshot } = useListsView(now);
  const toggleTask = useToggleTask();
  const toggleHabit = useToggleHabit();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<{ item: Item | null; seed?: EditorSeed } | null>(null);
  const rules = ruleMap(snapshot.habitRules);

  const changeTab = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      // 저장이 막혀도 이번 화면에선 바뀐다
    }
  };

  const onTask = (item: Item) => {
    const done = !item.done_at;
    toggleTask.mutate({ id: item.id, done });
    if (done) {
      void dismissItemNotifications(item.id);
      toast(`${item.title} 끝!`, { action: { label: "되돌리기", onClick: () => toggleTask.mutate({ id: item.id, done: false }) } });
    }
  };
  const onHabit = (h: HabitListEntry) => {
    const done = !h.doneToday;
    toggleHabit.mutate({ itemId: h.item.id, date: view.dateKey, done });
    if (done) void dismissItemNotifications(h.item.id);
  };

  const habitCount = view.habits.filter((h) => !h.ended).length;
  const subtitle = tab === "task" ? `남은 할 일 ${view.openCount}개 · 끝낸 할 일 ${view.doneTasks.length}개` : `습관 ${habitCount}개${habitCount !== view.habits.length ? ` · 끝난 습관 ${view.habits.length - habitCount}개` : ""}`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <PageHeader
        title="목록"
        subtitle={<span className="tabular">{isLoading ? " " : subtitle}</span>}
        actions={
          <Button size="sm" variant="outline" onClick={() => setEditing({ item: null, seed: { kind: tab } })}>
            <Plus /> {tab === "task" ? "할 일" : "습관"} 추가
          </Button>
        }
      />
      <div className="px-5 pb-4 md:px-8">
        <Segmented value={tab} options={TABS} onChange={changeTab} label="목록 종류" />
      </div>

      <div className="flex flex-col gap-8 px-5 pb-10 md:px-8">
        {isLoading ? (
          <div className="flex flex-col gap-3" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : tab === "task" ? (
          <>
            {view.taskGroups.length === 0 && <p className="py-2 text-sm text-muted-foreground">남은 할 일이 없어요</p>}
            {view.taskGroups.map((g) => (
              <section key={g.key} aria-label={g.title}>
                <h2 className={cn("mb-1 text-[13px] font-semibold", g.key === "overdue" ? "text-destructive" : "text-muted-foreground")}>
                  {g.title} <span className="ml-1 font-normal tabular">{g.items.length + g.habits.length}</span>
                </h2>
                <ul className="flex flex-col">
                  {g.habits.map((h) => (
                    <HabitRow key={h.item.id} entry={h} compact onToggle={() => onHabit(h)} onOpen={() => setEditing({ item: h.item })} />
                  ))}
                  {g.items.map((item) => (
                    <TaskRow key={item.id} item={item} today={view.dateKey} onToggle={() => onTask(item)} onOpen={() => setEditing({ item })} />
                  ))}
                </ul>
              </section>
            ))}
            {view.doneTasks.length > 0 && (
              <div>
                <button type="button" onClick={() => setShowDone((v) => !v)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" aria-expanded={showDone}>
                  {showDone ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                  끝낸 할 일 {view.doneTasks.length}
                </button>
                {showDone && (
                  <ul className="mt-2 flex flex-col">
                    {view.doneTasks.map((item) => (
                      <TaskRow key={item.id} item={item} today={view.dateKey} onToggle={() => onTask(item)} onOpen={() => setEditing({ item })} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : (
          <ul className="flex flex-col">
            {view.habits.length === 0 && <li className="py-2 text-sm text-muted-foreground">아직 습관이 없어요</li>}
            {view.habits.map((h) => (
              <HabitRow key={h.item.id} entry={h} onToggle={() => onHabit(h)} onOpen={() => setEditing({ item: h.item })} />
            ))}
          </ul>
        )}
      </div>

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

function dueLabel(item: Item, today: string): string | null {
  if (item.done_at) return `${relativeDayLabel(toDateKey(new Date(item.done_at)), today)} 끝냄`;
  if (!item.due_at) return null;
  const key = toDateKey(new Date(item.due_at));
  const time = formatTime(item.due_at);
  const day = relativeDayLabel(key, today);
  if (key < today) return `${day} 마감 지남`;
  return time === "23:59" ? `${day}까지` : `${day} ${time}까지`;
}

function TaskRow({ item, today, onToggle, onOpen }: { item: Item; today: string; onToggle: () => void; onOpen: () => void }) {
  const done = Boolean(item.done_at);
  const overdue = !done && item.due_at !== null && toDateKey(new Date(item.due_at)) < today;
  const label = dueLabel(item, today);
  return (
    <li className="flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0">
      <span className="flex w-7 justify-center">
        <TaskCheck done={done} onToggle={onToggle} label={`${item.title} ${done ? "완료 취소" : "완료"}`} />
      </span>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-baseline gap-2 py-3 text-left">
        <span className={cn("truncate text-[15px]", done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{item.title}</span>
        {label && <span className={cn("shrink-0 text-xs tabular", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>{label}</span>}
      </button>
    </li>
  );
}

/** compact: 할 일 › 오늘 묶음에 끼울 때. 반복 대신 "습관 · 시각"만 보여 준다 */
function HabitRow({ entry, compact = false, onToggle, onOpen }: { entry: HabitListEntry; compact?: boolean; onToggle: () => void; onOpen: () => void }) {
  const { item, rule } = entry;
  if (compact) {
    return (
      <li className="flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0">
        <StreakCheck done={entry.doneToday} onToggle={onToggle} label={`${item.title} 오늘 ${entry.doneToday ? "체크 해제" : "체크"}`} />
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-baseline gap-2 py-3 text-left">
          <span className={cn("truncate text-[15px] transition-colors", entry.doneToday && "text-muted-foreground")}>{item.title}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular">습관{rule?.times.length ? ` · ${rule.times.join(" · ")}` : ""}</span>
        </button>
        {entry.streak > 0 && (
          <span className="shrink-0 text-xs text-muted-foreground tabular" title="연속 기록">
            <span className={cn("font-semibold", entry.doneToday ? "text-habit" : "text-foreground")}>{entry.streak}</span>일 연속
          </span>
        )}
      </li>
    );
  }
  const schedule = rule ? [describeRRule(rule.rrule), rule.times.join(" · ")].filter(Boolean).join(" · ") : "";
  return (
    <li className={cn("flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0", entry.ended && "opacity-60")}>
      {entry.dueToday ? (
        <StreakCheck done={entry.doneToday} onToggle={onToggle} label={`${item.title} 오늘 ${entry.doneToday ? "체크 해제" : "체크"}`} />
      ) : (
        // 오늘 하는 날이 아니면 체크 대신 자리만 맞춘다
        <span className="flex size-7 shrink-0 items-center justify-center" aria-hidden>
          <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        </span>
      )}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col py-2.5 text-left">
        <span className="truncate text-[15px]">{item.title}</span>
        <span className="truncate text-xs text-muted-foreground tabular">
          {schedule}
          {entry.ended ? " · 끝남" : !entry.dueToday ? " · 오늘은 쉬는 날" : ""}
        </span>
      </button>
      {entry.streak > 0 && (
        <span className="shrink-0 text-xs text-muted-foreground tabular" title="연속 기록">
          <span className={cn("font-semibold", entry.doneToday ? "text-habit" : "text-foreground")}>{entry.streak}</span>일 연속
        </span>
      )}
    </li>
  );
}
