"use client";
// 항목 직접 추가·수정. AI 없이도 모든 걸 할 수 있어야 하므로 세 종류를 한 폼에서 다룬다.
import { ExternalLink, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { googleDayUrl } from "@shared/gcal.ts";
import { parseRRule } from "@shared/recurrence.ts";
import { createItemInput, type CreateItemInput } from "@shared/schemas.ts";
import { addDaysToKey, koWeekday, toDateKey, toTimeKey, zonedToUtc } from "@shared/time.ts";
import type { HabitRule, Item, ItemKind } from "@shared/types.ts";
import { DateField } from "@/components/common/date-field";
import { GoogleMark } from "@/components/common/google-mark";
import { KIND_OPTIONS } from "@/components/common/kind";
import { Segmented } from "@/components/common/segmented";
import { TimeField } from "@/components/common/time-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCreateItem, useDeleteItem, useUpdateItem } from "@/lib/data/hooks";
import { isTauri } from "@/lib/tauri/env";
import { openInSystemBrowser } from "@/lib/tauri/external";
import { cn } from "@/lib/utils";

export interface EditorSeed {
  kind?: ItemKind;
  title?: string;
  dateKey?: string;
  time?: string;
  /** 일정 끝 시각 (주 보기에서 끌어서 고른 범위). 없으면 시작 + 1시간 */
  endTime?: string;
  /** 채팅 제안 카드에서 "고치기"를 누르면 제안 내용으로 폼을 채운다 */
  input?: CreateItemInput;
}

type RepeatPreset = "daily" | "weekdays" | "custom";
const DAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
const DAY_KO = ["월", "화", "수", "목", "금", "토", "일"];
const REMIND_OPTIONS = [
  { value: "0", label: "정각" },
  { value: "10", label: "10분 전" },
  { value: "30", label: "30분 전" },
  { value: "60", label: "1시간 전" },
] as const;

interface FormState {
  kind: ItemKind;
  title: string;
  notes: string;
  date: string;
  start: string;
  end: string;
  allDay: boolean;
  remind: (typeof REMIND_OPTIONS)[number]["value"];
  hasDue: boolean;
  dueTime: string;
  repeat: RepeatPreset;
  days: string[];
  times: string[];
}

function initialState(item: Item | null, rule: HabitRule | null, seed: EditorSeed | undefined, now: Date): FormState {
  const today = toDateKey(now);
  const nextHour = `${String(Math.min(23, Number(toTimeKey(now).slice(0, 2)) + 1)).padStart(2, "0")}:00`;
  const base: FormState = {
    kind: seed?.kind ?? "task",
    title: seed?.title ?? "",
    notes: "",
    date: seed?.dateKey ?? today,
    start: seed?.time ?? nextHour,
    end: seed?.endTime ?? addHour(seed?.time ?? nextHour),
    allDay: false,
    remind: "10",
    hasDue: Boolean(seed?.dateKey),
    dueTime: "",
    repeat: "daily",
    days: ["MO", "WE", "FR"],
    times: [seed?.time ?? "09:00"],
  };
  if (!item && seed?.input) return fromInput(base, seed.input);
  if (!item) return base;
  const s: FormState = { ...base, kind: item.kind, title: item.title, notes: item.notes ?? "" };
  if (item.kind === "event" && item.starts_at) {
    const start = new Date(item.starts_at);
    s.date = toDateKey(start);
    s.start = toTimeKey(start);
    s.end = item.ends_at ? toTimeKey(new Date(item.ends_at)) : addHour(s.start);
    s.allDay = item.all_day;
  }
  if (item.kind === "task") {
    s.hasDue = Boolean(item.due_at);
    if (item.due_at) {
      const due = new Date(item.due_at);
      s.date = toDateKey(due);
      const t = toTimeKey(due);
      s.dueTime = t === "23:59" ? "" : t;
    }
  }
  if (item.kind === "habit" && rule) {
    s.times = rule.times;
    try {
      const r = parseRRule(rule.rrule);
      const days = r.byDay.map((d) => DAY_CODES[(d + 6) % 7]);
      if (r.freq === "WEEKLY" && days.join() === "MO,TU,WE,TH,FR") s.repeat = "weekdays";
      else if (r.freq === "WEEKLY" && days.length) { s.repeat = "custom"; s.days = days; }
    } catch {
      s.repeat = "daily";
    }
  }
  return s;
}

function fromInput(base: FormState, input: CreateItemInput): FormState {
  const s: FormState = { ...base, kind: input.kind, title: input.title, notes: input.notes ?? "" };
  if (input.kind === "event" && input.starts_at) {
    const start = new Date(input.starts_at);
    s.date = toDateKey(start);
    s.start = toTimeKey(start);
    s.end = input.ends_at ? toTimeKey(new Date(input.ends_at)) : addHour(s.start);
    s.allDay = Boolean(input.all_day);
    if (input.remind_before_min !== undefined) {
      const m = String(input.remind_before_min);
      if (REMIND_OPTIONS.some((o) => o.value === m)) s.remind = m as FormState["remind"];
    }
  }
  if (input.kind === "task") {
    s.hasDue = Boolean(input.due_at);
    if (input.due_at) {
      const due = new Date(input.due_at);
      s.date = toDateKey(due);
      const t = toTimeKey(due);
      s.dueTime = t === "23:59" ? "" : t;
    }
  }
  if (input.kind === "habit") {
    s.times = input.times?.length ? input.times : base.times;
    if (input.rrule === "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR") s.repeat = "weekdays";
    else if (input.rrule?.startsWith("FREQ=WEEKLY;BYDAY=")) {
      s.repeat = "custom";
      s.days = input.rrule.split("BYDAY=")[1].split(",");
    }
  }
  return s;
}

function addHour(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return `${String(Math.min(23, h + 1)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function toInput(s: FormState): CreateItemInput | { error: string } {
  const title = s.title.trim();
  const notes = s.notes.trim() || undefined;
  const at = (date: string, time: string) => isoWithOffset(zonedToUtc(date, time));
  let raw: Record<string, unknown>;
  if (s.kind === "event") {
    const endDate = s.end <= s.start && !s.allDay ? addDaysToKey(s.date, 1) : s.date;
    raw = s.allDay
      ? { kind: "event", title, notes, all_day: true, starts_at: at(s.date, "00:00"), ends_at: at(s.date, "23:59") }
      : { kind: "event", title, notes, all_day: false, starts_at: at(s.date, s.start), ends_at: at(endDate, s.end), remind_before_min: Number(s.remind) };
  } else if (s.kind === "task") {
    raw = { kind: "task", title, notes, ...(s.hasDue ? { due_at: at(s.date, s.dueTime || "23:59") } : {}) };
  } else {
    const rrule = s.repeat === "daily" ? "FREQ=DAILY" : s.repeat === "weekdays" ? "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" : `FREQ=WEEKLY;BYDAY=${DAY_CODES.filter((d) => s.days.includes(d)).join(",")}`;
    if (s.repeat === "custom" && s.days.length === 0) return { error: "요일을 하나 이상 골라 주세요" };
    raw = { kind: "habit", title, notes, rrule, times: [...new Set(s.times)].sort() };
  }
  const parsed = createItemInput.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "입력을 확인해 주세요" };
  return parsed.data;
}

export function ItemEditorDialog({
  open,
  onOpenChange,
  item = null,
  rule = null,
  seed,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: Item | null;
  rule?: HabitRule | null;
  seed?: EditorSeed;
  /** 저장이 끝난 뒤 (채팅 제안 카드를 "확정됨"으로 바꿀 때 쓴다) */
  onSaved?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {/* 열 때마다 새 상태로 시작하도록 key 를 준다 */}
        {open &&
          (item?.source === "gcal" ? (
            <GoogleEventView item={item} onDone={() => onOpenChange(false)} />
          ) : (
            <EditorForm key={item?.id ?? "new"} item={item} rule={rule} seed={seed} onSaved={onSaved} onDone={() => onOpenChange(false)} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

/** Google 에서 가져온 일정은 보기만. 고쳐도 다음 동기화(5분) 때 Google 값으로 돌아가므로 폼을 열지 않는다 */
function GoogleEventView({ item, onDone }: { item: Item; onDone: () => void }) {
  const start = new Date(item.starts_at!);
  const day = `${toDateKey(start).replaceAll("-", ".")} (${koWeekday(toDateKey(start))})`;
  const when = item.all_day ? `${day} · 종일` : `${day} ${toTimeKey(start)}${item.ends_at ? ` – ${toTimeKey(new Date(item.ends_at))}` : ""}`;
  // 예전에 가져와서 주소가 아직 없으면 그날의 Google Calendar 로 보낸다 (다음 동기화 때 채워진다)
  const href = item.external_url ?? googleDayUrl(toDateKey(start));
  // 데스크톱 앱 창은 새 탭을 못 여니 기본 브라우저로 넘긴다 (v0.0.4+)
  const openLink = (e: React.MouseEvent) => {
    if (!isTauri()) return;
    e.preventDefault();
    void openInSystemBrowser(href).then((ok) => ok || toast.error("브라우저를 열지 못했어요. 앱을 최신 버전으로 업데이트해 주세요"));
  };
  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            onClick={openLink}
            aria-label="Google Calendar 에서 열기"
            title="Google Calendar 에서 열기"
            className="-m-1.5 inline-flex shrink-0 rounded-md p-1.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <GoogleMark className="size-4" />
          </a>
          <span className="min-w-0 break-words">{item.title}</span>
        </DialogTitle>
      </DialogHeader>
      <dl className="flex flex-col gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">언제</dt>
          <dd className="tabular">{when}</dd>
        </div>
        {item.notes && (
          <div>
            <dt className="text-xs text-muted-foreground">메모·장소</dt>
            <dd className="whitespace-pre-wrap break-words">{item.notes}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-muted-foreground">바로가기</dt>
          <dd>
            <a href={href} target="_blank" rel="noreferrer" onClick={openLink} className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground">
              Google Calendar 에서 열기
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </dd>
        </div>
      </dl>
      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Google Calendar 에서 가져온 일정이에요. 고치거나 지우려면 Google Calendar 에서 해 주세요. 5분 안에 여기도 바뀌어요.</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          닫기
        </Button>
      </DialogFooter>
    </div>
  );
}

function EditorForm({ item, rule, seed, onDone, onSaved }: { item: Item | null; rule: HabitRule | null; seed?: EditorSeed; onDone: () => void; onSaved?: () => void }) {
  const [s, setS] = useState(() => initialState(item, rule, seed, new Date()));
  const [error, setError] = useState<string | null>(null);
  const create = useCreateItem();
  const update = useUpdateItem();
  const remove = useDeleteItem();
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const busy = create.isPending || update.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = toInput(s);
    if ("error" in input) return setError(input.error);
    setError(null);
    try {
      if (item) {
        const { remind_before_min: _r, ...rest } = input;
        await update.mutateAsync({ id: item.id, ...rest, notes: rest.notes ?? null, starts_at: rest.starts_at ?? null, ends_at: rest.ends_at ?? null, due_at: rest.due_at ?? null });
        toast.success("고쳤어요");
      } else {
        await create.mutateAsync({ input, source: seed?.input ? "chat" : "manual" });
        toast.success(`${input.title} 추가했어요`);
      }
      onSaved?.();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했어요");
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{item ? "항목 고치기" : "새 항목"}</DialogTitle>
      </DialogHeader>

      <Segmented label="종류" value={s.kind} options={KIND_OPTIONS} onChange={(v) => set("kind", v)} className="self-start" />

      <div className="flex flex-col gap-2">
        <Label htmlFor="item-title">제목</Label>
        <Input id="item-title" autoFocus value={s.title} maxLength={200} placeholder={s.kind === "event" ? "치과" : s.kind === "habit" ? "영양제" : "보고서 초안"} onChange={(e) => set("title", e.target.value)} />
      </div>

      {s.kind === "event" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="item-date">날짜</Label>
            <DateField id="item-date" value={s.date} onChange={(v) => set("date", v)} />
          </div>
          <label className="flex items-center justify-between text-sm">
            종일
            <Switch checked={s.allDay} onCheckedChange={(v) => set("allDay", v)} />
          </label>
          {!s.allDay && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="item-start">시작</Label>
                  <TimeField id="item-start" value={s.start} onChange={(v) => setS((p) => ({ ...p, start: v, end: p.end <= v ? addHour(v) : p.end }))} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="item-end">끝</Label>
                  <TimeField id="item-end" value={s.end} onChange={(v) => set("end", v)} />
                </div>
              </div>
              {!item && (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">알림</span>
                  <Segmented label="알림" size="sm" value={s.remind} options={REMIND_OPTIONS} onChange={(v) => set("remind", v)} className="self-start" />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {s.kind === "task" && (
        <div className="flex flex-col gap-3">
          <label className="flex items-center justify-between text-sm">
            마감 있음
            <Switch checked={s.hasDue} onCheckedChange={(v) => set("hasDue", v)} />
          </label>
          {s.hasDue && (
            <div className="grid grid-cols-[1fr_7.5rem] gap-3">
              <DateField value={s.date} onChange={(v) => set("date", v)} />
              <TimeField aria-label="마감 시각 (선택)" value={s.dueTime} onChange={(v) => set("dueTime", v)} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">마감일 아침 9시에 알려 줘요.</p>
        </div>
      )}

      {s.kind === "habit" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">반복</span>
            <Segmented
              label="반복"
              size="sm"
              value={s.repeat}
              options={[
                { value: "daily", label: "매일" },
                { value: "weekdays", label: "평일" },
                { value: "custom", label: "요일 선택" },
              ]}
              onChange={(v) => set("repeat", v)}
              className="self-start"
            />
            {s.repeat === "custom" && (
              <div className="flex gap-1" role="group" aria-label="요일">
                {DAY_CODES.map((code, i) => {
                  const on = s.days.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set("days", on ? s.days.filter((d) => d !== code) : [...s.days, code])}
                      className={cn("size-8 rounded-full text-xs font-medium transition-colors", on ? "bg-habit text-white dark:text-background" : "bg-muted text-muted-foreground hover:text-foreground")}
                    >
                      {DAY_KO[i]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">체크 시각</span>
            <div className="flex flex-wrap items-center gap-2">
              {s.times.map((t, i) => (
                <div key={i} className="flex items-center gap-1">
                  <TimeField aria-label={`체크 시각 ${i + 1}`} className="w-28" value={t} onChange={(v) => set("times", s.times.map((x, j) => (j === i ? v : x)))} />
                  {s.times.length > 1 && (
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="시각 빼기" onClick={() => set("times", s.times.filter((_, j) => j !== i))}>
                      <X />
                    </Button>
                  )}
                </div>
              ))}
              {s.times.length < 6 && (
                <Button type="button" variant="outline" size="sm" onClick={() => set("times", [...s.times, addHour(s.times.at(-1) ?? "08:00")])}>
                  시각 추가
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="item-notes">메모</Label>
        <Textarea id="item-notes" rows={2} maxLength={2000} value={s.notes} onChange={(e) => set("notes", e.target.value)} placeholder="챙길 것, 장소 등" />
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <DialogFooter className="flex-row items-center sm:justify-between">
        {item ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            onClick={async () => {
              await remove.mutateAsync(item.id);
              toast(`${item.title} 지웠어요`);
              onDone();
            }}
          >
            <Trash2 /> 지우기
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy || !s.title.trim()}>
          {item ? "저장" : "추가"}
        </Button>
      </DialogFooter>
    </form>
  );
}
