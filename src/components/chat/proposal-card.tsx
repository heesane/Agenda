"use client";
// AI 가 고른 도구 호출을 "제안 카드"로 보여 준다. 저장은 Ted 가 탭해야 된다.
// 분류가 틀렸으면 카드에서 종류를 바꾸거나, 고치기로 폼을 열어 다듬은 뒤 저장한다.
import { Check, Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { describeRRule } from "@shared/recurrence.ts";
import { createItemInput, type CompleteItemInput, type CreateItemInput, type UpdateItemInput } from "@shared/schemas.ts";
import { formatTime, relativeDayLabel, toDateKey, toTimeKey } from "@shared/time.ts";
import type { Item, ItemKind, StoredToolCall } from "@shared/types.ts";
import { KIND_LABEL, KIND_OPTIONS, KindBadge } from "@/components/common/kind";
import { Segmented } from "@/components/common/segmented";
import { ItemEditorDialog } from "@/components/items/item-editor-dialog";
import { Button } from "@/components/ui/button";
import { useResolveProposal } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

/** 종류를 바꿀 때 시간 정보를 최대한 옮겨 준다 */
export function convertKind(input: CreateItemInput, kind: ItemKind, now = new Date()): CreateItemInput {
  if (input.kind === kind) return input;
  const base = { title: input.title, notes: input.notes };
  const when = input.starts_at ?? input.due_at ?? null;
  const time = when ? toTimeKey(new Date(when)) : (input.times?.[0] ?? "09:00");
  if (kind === "habit") return { ...base, kind, rrule: input.rrule ?? "FREQ=DAILY", times: input.times?.length ? input.times : [time] };
  if (kind === "task") return { ...base, kind, ...(when ? { due_at: when } : {}) };
  // 일정: 시각이 없으면 다음 정시
  const start = when ? new Date(when) : new Date(Math.ceil(now.getTime() / 3600_000) * 3600_000);
  return { ...base, kind, starts_at: isoWithOffset(start), ends_at: isoWithOffset(new Date(start.getTime() + 3600_000)) };
}

function whenLabel(input: CreateItemInput, today: string): string {
  if (input.kind === "event" && input.starts_at) {
    const key = toDateKey(new Date(input.starts_at));
    return input.all_day ? `${relativeDayLabel(key, today)} 종일` : `${relativeDayLabel(key, today)} ${formatTime(input.starts_at)}${input.ends_at ? `–${formatTime(input.ends_at)}` : ""}`;
  }
  if (input.kind === "task") return input.due_at ? `${relativeDayLabel(toDateKey(new Date(input.due_at)), today)}까지` : "마감 없음";
  return `${input.rrule ? describeRRule(input.rrule) : "매일"} · ${(input.times ?? []).join(", ")}`;
}

export function ProposalCard({
  messageId,
  call,
  items,
  className,
  onInput,
}: {
  messageId: string;
  call: StoredToolCall;
  items: Item[];
  className?: string;
  /** 카드에서 종류를 바꾸면 바뀐 입력을 알려 준다 (캐러셀의 "모두 만들기"가 이 값으로 저장한다) */
  onInput?: (callId: string, input: unknown) => void;
}) {
  const resolve = useResolveProposal();
  const [kindOverride, setKindOverride] = useState<ItemKind | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const today = toDateKey(new Date());
  const settled = call.status === "applied" || call.status === "dismissed";

  const accept = async (input?: unknown) => {
    try {
      await resolve.mutateAsync({ messageId, call, accept: true, input });
      toast.success("저장했어요");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "저장하지 못했어요");
    }
  };
  const dismiss = () => resolve.mutate({ messageId, call, accept: false });

  useEffect(() => {
    if (!onInput || call.name !== "create_item") return;
    const parsed = createItemInput.safeParse(call.input);
    if (parsed.success) onInput(call.id, kindOverride ? convertKind(parsed.data, kindOverride) : parsed.data);
  }, [onInput, call, kindOverride]);

  let body: React.ReactNode;
  let currentInput: unknown = call.input;
  let createInput: CreateItemInput | null = null;

  if (call.name === "create_item") {
    const parsed = createItemInput.safeParse(call.input);
    if (!parsed.success) return null;
    createInput = kindOverride ? convertKind(parsed.data, kindOverride) : parsed.data;
    currentInput = createInput;
    body = (
      <>
        <div className="flex items-center justify-between gap-2">
          {settled ? <KindBadge kind={createInput.kind} /> : <Segmented label="종류" size="sm" value={createInput.kind} options={KIND_OPTIONS} onChange={setKindOverride} />}
        </div>
        <p className="mt-2 text-[15px] font-medium">{createInput.title}</p>
        <p className="text-sm text-muted-foreground tabular">{whenLabel(createInput, today)}</p>
        {createInput.needs_check && <NeedsCheck notes={createInput.notes} />}
      </>
    );
  } else if (call.name === "update_item") {
    const input = call.input as UpdateItemInput;
    const target = items.find((i) => i.id === input.id);
    const changes = [
      input.title && `제목 → ${input.title}`,
      input.kind && `종류 → ${KIND_LABEL[input.kind]}`,
      input.starts_at && `시작 → ${relativeDayLabel(toDateKey(new Date(input.starts_at)), today)} ${formatTime(input.starts_at)}`,
      input.due_at && `마감 → ${relativeDayLabel(toDateKey(new Date(input.due_at)), today)}`,
      input.times && `시각 → ${input.times.join(", ")}`,
    ].filter(Boolean);
    body = (
      <>
        <p className="text-xs font-medium text-muted-foreground">고치기</p>
        <p className="mt-1 text-[15px] font-medium">{target?.title ?? "(지워진 항목)"}</p>
        <ul className="text-sm text-muted-foreground">{changes.map((c) => <li key={String(c)}>{c}</li>)}</ul>
      </>
    );
  } else if (call.name === "complete_item") {
    const input = call.input as CompleteItemInput;
    const target = items.find((i) => i.id === input.id);
    body = (
      <>
        <p className="text-xs font-medium text-muted-foreground">{target?.kind === "habit" ? "체크" : "완료"}</p>
        <p className="mt-1 text-[15px] font-medium">{target?.title ?? "(지워진 항목)"}</p>
        {input.date && input.date !== today && <p className="text-sm text-muted-foreground">{relativeDayLabel(input.date, today)}</p>}
      </>
    );
  } else {
    return null;
  }

  return (
    <div className={cn("mt-2 w-full max-w-sm rounded-xl border bg-card p-3 shadow-xs", settled && "opacity-70", className)}>
      {body}
      <div className="mt-3 flex items-center gap-2">
        {call.status === "applied" ? (
          <span className="flex items-center gap-1 text-sm text-habit">
            <Check className="size-4" /> 저장됨
          </span>
        ) : call.status === "dismissed" ? (
          <span className="text-sm text-muted-foreground">취소함</span>
        ) : (
          <>
            <Button size="sm" onClick={() => void accept(currentInput)} disabled={resolve.isPending}>
              <Check /> {call.name === "create_item" ? "만들기" : call.name === "update_item" ? "바꾸기" : "체크"}
            </Button>
            {createInput && (
              <Button size="sm" variant="outline" onClick={() => setEditorOpen(true)}>
                <Pencil /> 고치기
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={dismiss} disabled={resolve.isPending} aria-label="제안 취소">
              <X />
            </Button>
          </>
        )}
      </div>
      {createInput && (
        <ItemEditorDialog
          open={editorOpen}
          onOpenChange={setEditorOpen}
          seed={{ input: createInput }}
          onSaved={() => resolve.mutate({ messageId, call, accept: false, markApplied: true })}
        />
      )}
    </div>
  );
}

/** AI 가 확실하지 않은 정보(영업시간·가격 등)를 넣었을 때 카드에 붙인다 */
export function NeedsCheck({ notes }: { notes?: string | null }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 rounded-md bg-task-soft px-2 py-1 text-xs text-task">
      <span className="shrink-0 font-semibold">확인 필요</span>
      {notes && <span className="min-w-0 break-words">{notes}</span>}
    </p>
  );
}
