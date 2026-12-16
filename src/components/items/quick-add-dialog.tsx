"use client";
// ⌘K 빠른 추가. 입력하는 동안 날짜·시간·반복을 바로 하이라이트하고, Enter 로 AI 없이 바로 만든다.
// 규칙으로 종류를 못 정한 문장(parsed.ambiguous, 예: "12/25 여자친구와 데이트")과 규칙 결과가 어색한 문장(parsed.rough, 예: "1월 5일부터 10일까지 제주 여행")은
// AI 를 쓸 수 있으면 Enter 도 채팅(AI)으로 넘겨 다듬게 한다.
// AI 에게 맡기고 싶으면 언제든 ⌘Enter.
import { ArrowUp, CalendarDays, CircleCheckBig, MessageCircle, Settings, Sparkles } from "lucide-react";
import { startNavigation } from "@/components/shell/navigation-spinner";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { parseKoreanInput, type ParsedInput, type SpanType } from "@shared/parse-ko.ts";
import { describeRRule } from "@shared/recurrence.ts";
import { createItemInput } from "@shared/schemas.ts";
import { formatTime, relativeDayLabel, toDateKey } from "@shared/time.ts";
import { KindBadge } from "@/components/common/kind";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useCreateItem, useSettings } from "@/lib/data/hooks";
import { useRepo } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

const SPAN_CLASS: Record<SpanType, string> = {
  date: "bg-event-soft text-event",
  time: "bg-event-soft text-event",
  repeat: "bg-habit-soft text-habit",
  duration: "bg-muted text-foreground",
  deadline: "bg-task-soft text-task",
  remind: "bg-muted text-foreground",
};

const JUMPS = [
  { href: "/today", label: "오늘로 가기", icon: CircleCheckBig },
  { href: "/calendar", label: "캘린더로 가기", icon: CalendarDays },
  { href: "/chat", label: "채팅으로 가기", icon: MessageCircle },
  { href: "/settings", label: "설정 열기", icon: Settings },
] as const;

export const CHAT_DRAFT_KEY = "agenda:chat-draft";

export function QuickAddDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">빠른 추가</DialogTitle>
        {open && <QuickAdd onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function summary(p: ParsedInput, today: string): string {
  if (p.kind === "event") {
    if (!p.dateKey) return "";
    const day = relativeDayLabel(p.dateKey, today);
    return p.all_day || !p.starts_at ? `${day} · 시각 없음 (종일)` : `${day} ${formatTime(p.starts_at)}${p.ends_at ? `–${formatTime(p.ends_at)}` : ""}`;
  }
  if (p.kind === "task") return p.due_at ? `${relativeDayLabel(toDateKey(new Date(p.due_at)), today)}까지` : "마감 없음";
  return `${p.rrule ? describeRRule(p.rrule) : "매일"} · ${p.times.join(", ")}`;
}

function QuickAdd({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const router = useRouter();
  const create = useCreateItem();
  const now = useMemo(() => new Date(), []);
  const today = toDateKey(now);
  const parsed = useMemo(() => (text.trim() ? parseKoreanInput(text, now) : null), [text, now]);
  const repo = useRepo();
  const { data: settings } = useSettings();
  // 데모 모드는 규칙 기반 AI(mockChat)가 있어서 늘 쓸 수 있다
  const aiReady = repo.mode === "local" || Boolean(settings?.ai_enabled && settings.key_last4);
  // 종류가 애매하거나(ambiguous) 규칙 결과가 어색하면(rough) AI 가 다듬어 카드로 보여 준다
  const askAi = Boolean((parsed?.ambiguous || parsed?.rough) && aiReady);

  const segments = useMemo(() => {
    if (!parsed) return [{ text, type: null as SpanType | null }];
    // 파서는 공백을 정리한 문자열 기준이므로, 표시도 정리한 문자열로 한다
    const clean = text.replace(/\s+/g, " ").trimStart();
    const out: { text: string; type: SpanType | null }[] = [];
    let i = 0;
    for (const s of parsed.spans) {
      if (s.start > i) out.push({ text: clean.slice(i, s.start), type: null });
      out.push({ text: clean.slice(s.start, s.end), type: s.type });
      i = s.end;
    }
    if (i < clean.length) out.push({ text: clean.slice(i), type: null });
    return out;
  }, [parsed, text]);

  const filteredJumps = text.startsWith("/") || text.startsWith(">") ? JUMPS.filter((j) => j.label.includes(text.slice(1).trim())) : [];

  const submit = async () => {
    if (!parsed) return;
    const raw: Record<string, unknown> = { kind: parsed.kind, title: parsed.title };
    if (parsed.starts_at) raw.starts_at = isoWithOffset(new Date(parsed.starts_at));
    if (parsed.ends_at) raw.ends_at = isoWithOffset(new Date(parsed.ends_at));
    if (parsed.due_at) raw.due_at = isoWithOffset(new Date(parsed.due_at));
    if (parsed.all_day !== undefined) raw.all_day = parsed.all_day;
    if (parsed.kind === "habit") { raw.rrule = parsed.rrule; raw.times = parsed.times; }
    if (parsed.remind_before_min !== undefined) raw.remind_before_min = parsed.remind_before_min;
    const v = createItemInput.safeParse(raw);
    if (!v.success) return toast.error(v.error.issues[0]?.message ?? "입력을 확인해 주세요");
    try {
      const saved = await create.mutateAsync({ input: v.data });
      const when = summary(parsed, today);
      toast.success(`${v.data.title} 추가했어요`, { description: saved.source === "gcal" ? `${when} · Google Calendar에도 넣었어요` : when });
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "추가하지 못했어요");
    }
  };

  const sendToChat = () => {
    try {
      sessionStorage.setItem(CHAT_DRAFT_KEY, text);
    } catch {
      // 저장 못 해도 채팅 화면만 열린다
    }
    onDone();
    startNavigation();
    router.push("/chat");
  };

  return (
    <div>
      <div className="relative border-b">
        {/* 입력 글자 뒤에 같은 글자를 깔고 조각마다 색을 입힌다 */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden px-4 py-4 text-base whitespace-pre">
          {segments.map((seg, i) => (
            <span key={i} className={cn(seg.type && "rounded-[4px]", seg.type ? SPAN_CLASS[seg.type] : "text-foreground")}>
              {seg.text}
            </span>
          ))}
        </div>
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendToChat(); }
            else if (e.key === "Enter") {
              e.preventDefault();
              if (filteredJumps[0]) { startNavigation(); router.push(filteredJumps[0].href); onDone(); }
              else if (askAi) sendToChat();
              else void submit();
            }
          }}
          placeholder="내일 3시 치과, 영양제 아침 저녁, 금요일까지 보고서"
          aria-label="빠른 추가 입력"
          className="relative w-full bg-transparent px-4 py-4 text-base text-transparent caret-foreground outline-none placeholder:text-muted-foreground selection:bg-primary/20 selection:text-transparent"
        />
      </div>

      {filteredJumps.length > 0 ? (
        <ul className="p-2">
          {filteredJumps.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted" onClick={() => { startNavigation(); router.push(href); onDone(); }}>
                <Icon className="size-4 text-muted-foreground" /> {label}
              </button>
            </li>
          ))}
        </ul>
      ) : parsed && askAi ? (
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="inline-flex h-5 items-center gap-1 rounded-md bg-muted px-1.5 text-[11px] font-medium">
            <Sparkles className="size-3" /> AI
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {parsed.rough ? "날짜나 제목이 어색해서 AI가 다듬어 카드로 보여 줘요" : "일정인지 할 일인지 AI가 골라서 카드로 보여 줘요"}
          </span>
          <button type="button" onClick={sendToChat} className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-label="AI에게 맡기기">
            <ArrowUp className="size-4" />
          </button>
        </div>
      ) : parsed ? (
        <div className="flex items-center gap-3 px-4 py-3">
          <KindBadge kind={parsed.kind} />
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium">{parsed.title}</span>
            <span className="ml-2 text-muted-foreground tabular">{summary(parsed, today)}</span>
          </span>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={create.isPending}
            className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            aria-label="추가"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      ) : (
        <p className="px-4 py-3 text-sm text-muted-foreground">말하듯 적으면 날짜·시간을 알아서 읽어요. <kbd className="font-mono text-xs">/</kbd> 로 화면 이동.</p>
      )}

      <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <span>
          <kbd className="font-mono">Enter</kbd> {askAi ? "AI에게 맡기기" : "바로 추가"}
        </span>
        <button type="button" onClick={sendToChat} disabled={!text.trim()} className="flex items-center gap-1 hover:text-foreground disabled:opacity-50">
          <Sparkles className="size-3.5" /> AI에게 묻기 <kbd className="font-mono">⌘Enter</kbd>
        </button>
      </div>
    </div>
  );
}
