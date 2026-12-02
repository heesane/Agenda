"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { addDaysToKey, parseDateKey, startOfWeekKey, toDateKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { Segmented } from "@/components/common/segmented";
import { ItemEditorDialog, type EditorSeed } from "@/components/items/item-editor-dialog";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useNow, useSnapshot } from "@/lib/data/hooks";
import { ruleMap } from "@/lib/data/selectors";
import { MonthView } from "./month-view";
import { WeekView } from "./week-view";

type ViewMode = "week" | "month";

function monthStartKey(key: string): string {
  const { year, month } = parseDateKey(key);
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

function shiftMonth(key: string, delta: number): string {
  const { year, month } = parseDateKey(key);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function CalendarScreen() {
  const now = useNow();
  const today = toDateKey(now);
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const dayCount = isDesktop ? 7 : 3;
  const [mode, setMode] = useState<ViewMode>("week");
  const [anchor, setAnchor] = useState(today);
  const { snapshot } = useSnapshot();
  const [editing, setEditing] = useState<{ item: Item | null; seed?: EditorSeed } | null>(null);

  // 데스크톱은 월요일부터 7일, 모바일은 고른 날부터 3일
  const rangeStart = mode === "week" ? (dayCount === 7 ? startOfWeekKey(anchor) : anchor) : monthStartKey(anchor);
  const { year, month } = parseDateKey(mode === "week" ? addDaysToKey(rangeStart, Math.floor(dayCount / 2)) : rangeStart);

  const step = (dir: 1 | -1) => setAnchor((a) => (mode === "week" ? addDaysToKey(a, dir * dayCount) : shiftMonth(a, dir)));

  return (
    <div className="flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] flex-col md:h-dvh">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3 md:px-6">
        <h1 className="mr-auto text-lg font-semibold tracking-tight tabular md:text-xl">
          {year}년 {month}월
        </h1>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="이전" onClick={() => step(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAnchor(today)}>
            오늘
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="다음" onClick={() => step(1)}>
            <ChevronRight />
          </Button>
        </div>
        <Segmented
          label="보기"
          size="sm"
          value={mode}
          options={[
            { value: "week", label: isDesktop ? "주" : "3일" },
            { value: "month", label: "월" },
          ]}
          onChange={setMode}
        />
      </header>

      {mode === "week" ? (
        <WeekView
          startKey={rangeStart}
          days={dayCount}
          snapshot={snapshot}
          now={now}
          onOpen={(item) => setEditing({ item })}
          onCreate={(dateKey, time, endTime) => setEditing({ item: null, seed: { kind: "event", dateKey, time, endTime } })}
        />
      ) : (
        <MonthView
          monthKey={rangeStart}
          snapshot={snapshot}
          today={today}
          onOpen={(item) => setEditing({ item })}
          onCreate={(dateKey) => setEditing({ item: null, seed: { kind: "event", dateKey, time: dateKey === today ? undefined : "09:00" } })}
          onPickDay={(key) => {
            setAnchor(key);
            setMode("week");
          }}
        />
      )}

      <ItemEditorDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.item ?? null}
        rule={editing?.item ? (ruleMap(snapshot.habitRules).get(editing.item.id) ?? null) : null}
        seed={editing?.seed}
      />
    </div>
  );
}
