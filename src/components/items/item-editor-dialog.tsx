"use client";
// 항목 직접 추가·수정. AI 없이도 모든 걸 할 수 있어야 하므로 세 종류를 한 폼에서 다룬다.
import { CircleHelp, ExternalLink, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { googleDayUrl, isRecurringInstanceId } from "@shared/gcal.ts";
import { parseRRule } from "@shared/recurrence.ts";
import { createItemInput, type CreateItemInput } from "@shared/schemas.ts";
import { addDaysToKey, formatKoDate, toDateKey, toTimeKey, zonedToUtc } from "@shared/time.ts";
import type { HabitRule, Item, ItemKind } from "@shared/types.ts";
import { DateField } from "@/components/common/date-field";
import { GoogleMark } from "@/components/common/google-mark";
import { KIND_OPTIONS } from "@/components/common/kind";
import { Segmented } from "@/components/common/segmented";
import { TimeField } from "@/components/common/time-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { SharedMark } from "@/components/common/shared-mark";
import { useCreateItem, useDeleteItem, useSettings, useSnapshot, useUpdateItem } from "@/lib/data/hooks";
import { RepoError, VersionConflictError } from "@/lib/data/repository";
import { connectGoogle, isGoogleCalendarEnabled } from "@/lib/gcal/connect";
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
  /** 공유 일정 안에 세부 일정으로 만든다 (공유 일정 화면에서) */
  parentId?: string;
}

/** 공유 일정 화면에서 세부 일정을 고칠 때: 잠금을 쥔 채로 열고, 연 버전과 같을 때만 저장한다 */
export interface TripEditContext {
  /** 공유 일정 기간 (세부 일정 날짜는 이 안이어야 한다) */
  startKey: string;
  endKey: string;
  /** 저장·지우기를 막을 때 그 이유 (viewer 등) */
  readOnlyReason?: string;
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
  /** 종일 일정의 끝 날짜 (여러 날 일정). 하루짜리면 date 와 같다 */
  endDate: string;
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
    endDate: seed?.dateKey ?? today,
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
    s.endDate = item.all_day && item.ends_at ? toDateKey(new Date(item.ends_at)) : s.date;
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
    s.endDate = input.all_day && input.ends_at ? toDateKey(new Date(input.ends_at)) : s.date;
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

function toInput(s: FormState, parentId?: string): CreateItemInput | { error: string } {
  const title = s.title.trim();
  const notes = s.notes.trim() || undefined;
  const at = (date: string, time: string) => isoWithOffset(zonedToUtc(date, time));
  let raw: Record<string, unknown>;
  if (s.kind === "event") {
    const endDate = s.end <= s.start && !s.allDay ? addDaysToKey(s.date, 1) : s.date;
    if (s.allDay && s.endDate < s.date) return { error: "끝 날짜가 시작 날짜보다 빨라요" };
    raw = s.allDay
      ? { kind: "event", title, notes, all_day: true, starts_at: at(s.date, "00:00"), ends_at: at(s.endDate, "23:59") }
      : { kind: "event", title, notes, all_day: false, starts_at: at(s.date, s.start), ends_at: at(endDate, s.end), remind_before_min: Number(s.remind) };
    if (parentId) raw.parent_id = parentId;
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
  trip,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: Item | null;
  rule?: HabitRule | null;
  seed?: EditorSeed;
  /** 저장이 끝난 뒤 (채팅 제안 카드를 "확정됨"으로 바꿀 때 쓴다) */
  onSaved?: () => void;
  /** 공유 일정 화면에서 세부 일정을 열 때 */
  trip?: TripEditContext;
}) {
  const { snapshot } = useSnapshot();
  // 공유 일정의 세부 일정, 남이 만든 공유 일정은 공유 일정 화면에서 고친다 (잠금·버전 확인이 거기 있다)
  const tripId = item && !trip && item.source !== "gcal" ? (item.parent_id ?? (snapshot.userId && item.user_id !== snapshot.userId ? item.id : null)) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {/* 열 때마다 새 상태로 시작하도록 key 를 준다 */}
        {open &&
          (item && tripId ? (
            <TripLinkView item={item} tripId={tripId} onDone={() => onOpenChange(false)} />
          ) : (
            <EditorForm key={`${item?.id ?? "new"}-${item?.version ?? 0}`} item={item} rule={rule} seed={seed} trip={trip} onSaved={onSaved} onDone={() => onOpenChange(false)} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

/** 공유 일정 항목을 달력에서 눌렀을 때: 공유 일정 화면으로 안내 */
function TripLinkView({ item, tripId, onDone }: { item: Item; tripId: string; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <SharedMark className="size-4 text-event" />
          <span className="min-w-0 break-words">{item.title}</span>
        </DialogTitle>
      </DialogHeader>
      <p className="text-sm text-muted-foreground tabular">{whenLabel(item)}</p>
      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">공유 일정이에요. 공유 일정 화면에서 멤버와 같이 보고 고칠 수 있어요.</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          닫기
        </Button>
        <Link href={`/shared/${tripId}${item.parent_id ? `?item=${item.id}` : ""}`} onClick={onDone} className={buttonVariants()}>
          공유 일정 열기
        </Link>
      </DialogFooter>
    </div>
  );
}

/** "1월 5일 (화) – 1월 10일 (일) · 종일", "1월 6일 (수) 19:00 – 20:30" */
export function whenLabel(item: Item): string {
  if (!item.starts_at) return "";
  const start = new Date(item.starts_at);
  const day = (k: string) => `${formatKoDate(k)}`;
  const first = toDateKey(start);
  if (item.all_day) {
    const last = item.ends_at ? toDateKey(new Date(item.ends_at)) : first;
    return last > first ? `${day(first)} – ${day(last)} · 종일` : `${day(first)} · 종일`;
  }
  return `${day(first)} ${toTimeKey(start)}${item.ends_at ? ` – ${toTimeKey(new Date(item.ends_at))}` : ""}`;
}

/** Google 일정 제목 옆 ? 도움말. 호버하거나 누르면 저장·지우기가 Google Calendar 에 바로 반영된다는 안내와 원본 바로가기를 띄운다 */
function GoogleHelp({ item }: { item: Item }) {
  const href = item.external_url ?? googleDayUrl(toDateKey(new Date(item.starts_at!)));
  // 데스크톱 앱 창은 새 탭을 못 여니 기본 브라우저로 넘긴다 (v0.0.4+)
  const openLink = (e: React.MouseEvent) => {
    if (!isTauri()) return;
    e.preventDefault();
    void openInSystemBrowser(href).then((ok) => ok || toast.error("브라우저를 열지 못했어요. 앱을 최신 버전으로 업데이트해 주세요"));
  };
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={100}
        aria-label="Google 일정 수정 안내"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CircleHelp className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" className="w-72 gap-2 text-xs leading-relaxed text-muted-foreground">
        <p>
          Google Calendar 일정이에요. 저장하거나 지우면 Google Calendar에도 바로 반영돼요.
          {isRecurringInstanceId(item.external_id) && " 반복 일정은 이 회차만 바뀌어요."}
        </p>
        <a href={href} target="_blank" rel="noreferrer" onClick={openLink} className="inline-flex items-center gap-1 self-start font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground">
          Google Calendar에서 열기
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </PopoverContent>
    </Popover>
  );
}

function EditorForm({
  item: openedItem,
  rule,
  seed,
  trip,
  onDone,
  onSaved,
}: {
  item: Item | null;
  rule: HabitRule | null;
  seed?: EditorSeed;
  trip?: TripEditContext;
  onDone: () => void;
  onSaved?: () => void;
}) {
  // 버전 충돌 뒤 "최신 내용으로 다시 고치기"를 누르면 이 값이 최신 항목으로 바뀐다
  const [item, setItem] = useState(openedItem);
  const [s, setS] = useState(() => initialState(openedItem, rule, seed, new Date()));
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ latest: Item | null } | null>(null);
  const parentId = item?.parent_id ?? seed?.parentId ?? seed?.input?.parent_id;
  const inTrip = Boolean(parentId || trip);
  const readOnly = trip?.readOnlyReason;
  const isGoogle = item?.source === "gcal";
  // Google 일정 지우기는 Google 에서도 지워지니 한 번 더 누르게 한다
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 읽기 권한으로 연결해 둔 사람: 고치려면 다시 동의해야 한다
  const [needsReconnect, setNeedsReconnect] = useState(false);
  // Google 을 연결했으면 새 일정은 Google Calendar 에도 만든다. 공유 일정으로 쓸 일정은 꺼 두면 나날에만 남는다
  const { data: settings } = useSettings();
  const googleReady = isGoogleCalendarEnabled && Boolean(settings?.google_secret_id);
  const [toGoogle, setToGoogle] = useState(true);
  const create = useCreateItem();
  const update = useUpdateItem();
  const remove = useDeleteItem();
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const busy = create.isPending || update.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return setError(readOnly);
    const input = toInput(s, item ? undefined : parentId);
    if ("error" in input) return setError(input.error);
    if (trip && s.kind === "event" && (s.date < trip.startKey || s.date > trip.endKey)) return setError("공유 일정 기간 안의 날짜로 골라 주세요");
    setError(null);
    try {
      if (item) {
        const { remind_before_min: _r, parent_id: _p, needs_check: _n, ...rest } = input;
        // 공유 일정의 세부 일정은 연 버전과 같을 때만 저장한다 (다른 사람이 먼저 고쳤으면 VersionConflictError)
        await update.mutateAsync({
          id: item.id,
          ...rest,
          notes: rest.notes ?? null,
          starts_at: rest.starts_at ?? null,
          ends_at: rest.ends_at ?? null,
          due_at: rest.due_at ?? null,
          expectedVersion: inTrip ? item.version : undefined,
        });
        toast.success("고쳤어요");
      } else {
        const saved = await create.mutateAsync({ input, source: seed?.input ? "chat" : "manual", google: googleReady && toGoogle });
        // Google 쪽만 실패했으면 훅이 경고를 이미 띄웠다
        if (saved.source === "gcal") toast.success(`${input.title} 추가했어요`, { description: "Google Calendar에도 넣었어요" });
        else if (!(googleReady && toGoogle && s.kind === "event" && !inTrip)) toast.success(`${input.title} 추가했어요`);
      }
      onSaved?.();
      onDone();
    } catch (err) {
      handleError(err, "저장하지 못했어요");
    }
  };

  const handleError = (err: unknown, fallback: string) => {
    if (err instanceof VersionConflictError) return setConflict({ latest: err.latest });
    if (err instanceof RepoError && err.code === "write_scope_missing") setNeedsReconnect(true);
    setError(err instanceof Error ? err.message : fallback);
  };

  const reconnect = async () => {
    try {
      if ((await connectGoogle()) === "browser") toast("브라우저에서 Google 연결을 마치면 앱으로 돌아와요");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google 연결을 시작하지 못했어요");
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {isGoogle && <GoogleMark className="size-4" title="Google" />}
          {isGoogle ? "Google 일정 수정" : item ? "항목 고치기" : "새 항목"}
          {isGoogle && item && <GoogleHelp item={item} />}
        </DialogTitle>
      </DialogHeader>

      {conflict && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm">
          <p className="font-medium text-destructive">
            {isGoogle
              ? conflict.latest
                ? "Google Calendar에서 먼저 바뀌었어요"
                : "Google Calendar에서 이미 지운 일정이에요"
              : conflict.latest
                ? "다른 사람이 먼저 고쳤어요"
                : "다른 사람이 이 일정을 지웠어요"}
          </p>
          {conflict.latest ? (
            <>
              <p className="text-muted-foreground">
                지금 저장된 내용: <span className="font-medium text-foreground">{conflict.latest.title}</span> · <span className="tabular">{whenLabel(conflict.latest)}</span>
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="self-start"
                onClick={() => {
                  const latest = conflict.latest!;
                  setItem(latest);
                  setS(initialState(latest, rule, seed, new Date()));
                  setConflict(null);
                }}
              >
                최신 내용으로 다시 고치기
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">저장하지 않았어요.</p>
          )}
        </div>
      )}

      {!inTrip && !isGoogle && <Segmented label="종류" value={s.kind} options={KIND_OPTIONS} onChange={(v) => set("kind", v)} className="self-start" />}

      <div className="flex flex-col gap-2">
        <Label htmlFor="item-title">제목</Label>
        <Input id="item-title" autoFocus value={s.title} maxLength={200} placeholder={s.kind === "event" ? "치과" : s.kind === "habit" ? "영양제" : "보고서 초안"} onChange={(e) => set("title", e.target.value)} />
      </div>

      {s.kind === "event" && (
        <div className="flex flex-col gap-3">
          {s.allDay ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="item-date">시작 날짜</Label>
                <DateField id="item-date" value={s.date} onChange={(v) => setS((p) => ({ ...p, date: v, endDate: p.endDate < v ? v : p.endDate }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="item-end-date">끝 날짜</Label>
                <DateField id="item-end-date" value={s.endDate} onChange={(v) => set("endDate", v)} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="item-date">날짜</Label>
              <DateField id="item-date" value={s.date} onChange={(v) => set("date", v)} />
            </div>
          )}
          {!inTrip && (
            <label className="flex items-center justify-between text-sm">
              종일
              <Switch checked={s.allDay} onCheckedChange={(v) => setS((p) => ({ ...p, allDay: v, endDate: p.endDate < p.date ? p.date : p.endDate }))} />
            </label>
          )}
          {item && item.all_day && !inTrip && item.source !== "gcal" && (
            <Link href={`/shared/${item.id}`} className="self-start text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
              세부 일정을 넣고 친구와 공유해요
            </Link>
          )}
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

      {!item && s.kind === "event" && !inTrip && googleReady && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-1.5">
            <GoogleMark className="size-3.5" title="Google" />
            Google Calendar에도 추가
          </span>
          <Switch checked={toGoogle} onCheckedChange={setToGoogle} />
        </label>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="item-notes">메모</Label>
        <Textarea id="item-notes" rows={2} maxLength={2000} value={s.notes} onChange={(e) => set("notes", e.target.value)} placeholder="챙길 것, 장소 등" />
      </div>

      {readOnly && <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{readOnly}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {needsReconnect && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => void reconnect()}>
          <GoogleMark className="mr-1" title="Google" /> Google 다시 연결
        </Button>
      )}

      <DialogFooter className="flex-row items-center sm:justify-between">
        {item && !readOnly ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending}
            onClick={async () => {
              if (isGoogle && !confirmDelete) return setConfirmDelete(true);
              try {
                await remove.mutateAsync(item.id);
                toast(isGoogle ? `${item.title} Google Calendar에서도 지웠어요` : `${item.title} 지웠어요`);
                onDone();
              } catch (err) {
                setConfirmDelete(false);
                handleError(err, "지우지 못했어요");
              }
            }}
          >
            <Trash2 /> {isGoogle && confirmDelete ? "Google에서도 지우기" : "지우기"}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy || !s.title.trim() || Boolean(readOnly) || Boolean(conflict)}>
          {item ? "저장" : "추가"}
        </Button>
      </DialogFooter>
    </form>
  );
}
