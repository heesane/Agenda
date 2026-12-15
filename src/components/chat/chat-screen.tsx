"use client";
import { PageSpinner } from "@/components/ui/spinner";
import { ArrowUp, PanelLeft, SquarePen } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import type { Message } from "@shared/types.ts";
import { CHAT_DRAFT_KEY } from "@/components/items/quick-add-dialog";
import { Nari } from "@/components/nari/nari";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useRepo } from "@/lib/data/provider";
import { useChatSessions, useMessages, useSendChat, useSettings, useSnapshot } from "@/lib/data/hooks";
import { RepoError } from "@/lib/data/repository";
import { cn } from "@/lib/utils";
import { ProposalCard } from "./proposal-card";
import { ProposalCarousel } from "./proposal-carousel";
import { SessionList } from "./session-list";

const EXAMPLES = ["내일 3시 치과", "영양제 언제 먹는 게 좋아? 오메가3랑 비타민D", "금요일까지 보고서 초안", "월수금 저녁 7시 운동", "내일 뭐 있어?"];

export function ChatScreen() {
  // 지금 보는 대화는 주소(?s=)에 둔다: 새로 고쳐도, 뒤로 가기를 해도 같은 대화로 돌아온다. 없으면 새 대화
  const router = useRouter();
  const sessionId = useSearchParams().get("s");
  const { data: messages = [], isLoading } = useMessages(sessionId);
  const { data: sessions = [] } = useChatSessions();
  const { snapshot } = useSnapshot();
  const { data: settings } = useSettings();
  const send = useSendChat(sessionId);
  const repo = useRepo();
  const [text, setText] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const title = sessionId ? (sessions.find((s) => s.id === sessionId)?.title ?? "대화") : "새 대화";

  const openSession = (id: string | null) => {
    setListOpen(false);
    if (id === sessionId) return;
    router.push(id ? `/chat?s=${id}` : "/chat");
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const draftHandled = useRef(false);

  const submit = async (value = text) => {
    const message = value.trim();
    if (!message || send.isPending) return;
    setText("");
    try {
      const res = await send.mutateAsync(message);
      // 새 대화로 보냈으면 방금 생긴 대화로 주소를 바꾼다 (기록에 남기지 않고)
      if (!sessionId && res.sessionId) router.replace(`/chat?s=${res.sessionId}`);
    } catch (err) {
      setText(message);
      if (err instanceof RepoError && err.code === "session_not_found") {
        toast.error("이 대화가 지워졌어요. 새 대화로 다시 보내 주세요");
        router.replace("/chat");
        return;
      }
      toast.error(err instanceof Error ? err.message : "보내지 못했어요");
    }
  };

  // ⌘K 에서 "AI 에게 묻기"로 넘어온 문장은 바로 보낸다
  useEffect(() => {
    if (draftHandled.current || isLoading) return;
    draftHandled.current = true;
    try {
      const draft = sessionStorage.getItem(CHAT_DRAFT_KEY);
      if (draft) {
        sessionStorage.removeItem(CHAT_DRAFT_KEY);
        setTimeout(() => void submit(draft), 0);
      }
    } catch {
      // 무시
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  // 새 메시지가 오면 맨 아래로
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, send.isPending]);

  // 입력창 높이를 내용에 맞춘다 (최대 6줄)
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const noKey = repo.mode === "supabase" && settings && !settings.key_last4;

  const list = <SessionList activeId={sessionId} onSelect={(id) => openSession(id)} onNew={() => openSession(null)} onDeleted={(id) => id === sessionId && router.replace("/chat")} />;

  return (
    <div className="flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] md:h-dvh">
      {/* 데스크톱: 왼쪽 대화 목록 */}
      <aside aria-label="대화" className="hidden w-64 shrink-0 flex-col border-r bg-sidebar/40 md:flex">
        {list}
      </aside>
      {/* 모바일: 머리의 목록 버튼으로 여는 시트 */}
      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-xs gap-0 p-0 pt-3">
          <SheetTitle className="px-4 pb-1 text-base">대화</SheetTitle>
          {list}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3 md:px-6">
        <Button variant="ghost" size="icon-sm" className="-ml-1 md:hidden" aria-label="대화 목록 열기" onClick={() => setListOpen(true)}>
          <PanelLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-xs text-muted-foreground">{repo.mode === "local" ? "데모 · 규칙 기반 응답" : settings?.chat_model ?? ""}</p>
        </div>
        {sessionId && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openSession(null)}>
            <SquarePen /> <span className="hidden sm:inline">새 대화</span>
          </Button>
        )}
      </header>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-live="polite">
        <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6 md:px-6">
          {noKey && (
            <div className="rounded-xl border border-dashed p-4 text-sm">
              <p className="font-medium">AI를 쓰려면 Claude 키가 필요해요</p>
              <p className="mt-1 text-muted-foreground">
                <Link href="/settings" className="underline underline-offset-4">
                  설정에서 키를 넣으세요.
                </Link>{" "}
                직접 추가·체크·알림은 키 없이도 돼요.
              </p>
            </div>
          )}
          {isLoading && <PageSpinner label="대화를 불러오는 중이에요" className="py-16" />}
          {!isLoading && messages.length === 0 && <EmptyState onPick={(v) => void submit(v)} />}
          {messages.map((m) => (
            <MessageRow key={m.id} message={m} items={snapshot.items} />
          ))}
          {send.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Nari mood="thinking" size={32} horizon={false} sky={false} /> 생각 중
            </div>
          )}
        </div>
      </div>

      <form
        className="border-t bg-background px-3 py-3 md:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div data-tour="chat-input" className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl border bg-card px-3 py-2 shadow-xs focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={4000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder="말로 던져 줘. 내일 3시 치과, 영양제 아침 저녁…"
            aria-label="메시지"
            className="max-h-40 min-h-6 flex-1 resize-none bg-transparent py-1 text-[15px] leading-6 outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            disabled={!text.trim() || send.isPending}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
            aria-label="보내기"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (v: string) => void }) {
  return (
    <div className="flex flex-col items-start gap-4 pt-10">
      <Nari className="-mb-2 -ml-2 text-muted-foreground" size={72} />
      <div>
        <p className="text-lg font-semibold">뭐 잡아 줄까?</p>
        <p className="mt-1 text-sm text-muted-foreground">일정·할 일·습관으로 알아서 나눠서 카드로 보여 줄게. 카드를 눌러야 저장돼.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" onClick={() => onPick(ex)} className="rounded-full border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessageRow({ message, items }: { message: Message; items: import("@shared/types.ts").Item[] }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className={cn("max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[15px] whitespace-pre-wrap text-primary-foreground", message.id.startsWith("pending-") && "opacity-70")}>
          {message.content}
        </p>
      </div>
    );
  }
  const proposals = (message.tool_calls ?? []).filter((c) => c.name !== "list_items");
  return (
    <div className="flex flex-col items-start">
      <div className="prose-chat max-w-[90%] text-[15px] leading-relaxed">
        {/* AI 답변은 raw HTML 을 끄고 sanitize 한 마크다운으로만 그린다 */}
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeSanitize]}
          skipHtml
          urlTransform={(url) => (/^https?:\/\//i.test(url) ? url : "")}
          components={{
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-4">
                {children}
              </a>
            ),
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>
      {/* 여러 장이면 가로로 넘기며 하나씩 정한다 */}
      {proposals.length >= 2 ? (
        <ProposalCarousel messageId={message.id} calls={proposals} items={items} />
      ) : (
        proposals.map((call) => <ProposalCard key={call.id} messageId={message.id} call={call} items={items} />)
      )}
    </div>
  );
}
