"use client";
// 제안 카드가 여러 장일 때: 세로로 길게 늘어놓지 않고 가로로 넘기며 하나씩 정한다.
// - 스크롤 스냅이라 모바일은 손가락으로, 데스크톱은 트랙패드나 이전·다음 버튼으로 넘긴다. 다음 카드가 옆에 살짝 보여 더 있다는 걸 안다.
// - 지금 보는 카드를 만들거나 취소하면 다음 남은 카드로 넘어간다.
// - 남은 카드가 둘 이상이면 "모두 만들기"로 한 번에 저장한다 (카드에서 종류를 바꿨으면 바꾼 값으로).
// - 데스크톱 마우스로도 카드를 잡고 끌어 넘긴다 (터치는 원래 스크롤로 넘어간다). 끈 거리·속도로 한 장 넘길지 제자리로 돌아올지 정하고,
//   끌기로 끝난 동작은 카드 안 버튼 클릭으로 치지 않는다.
// 채팅 자체가 세로로 스크롤되므로 카드까지 세로로 넘기면 스크롤이 겹친다. 그래서 가로로 넘긴다.
import { ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Item, StoredToolCall } from "@shared/types.ts";
import { Button } from "@/components/ui/button";
import { useResolveProposal } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";
import { ProposalCard } from "./proposal-card";

const pendingStatus = (status: string | undefined) => status !== "applied" && status !== "dismissed";
const isPending = (c: StoredToolCall) => pendingStatus(c.status);

export function ProposalCarousel({ messageId, calls, items }: { messageId: string; calls: StoredToolCall[]; items: Item[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const inputs = useRef(new Map<string, unknown>());
  const resolve = useResolveProposal();
  const [bulkBusy, setBulkBusy] = useState(false);
  const pending = calls.filter(isPending);
  const total = calls.length;

  const goTo = useCallback((i: number) => {
    const scroller = scrollerRef.current;
    const slide = scroller?.children[Math.max(0, Math.min(i, total - 1))] as HTMLElement | undefined;
    if (!scroller || !slide) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ left: slide.offsetLeft - scroller.offsetLeft, behavior: reduce ? "auto" : "smooth" });
  }, [total]);

  // 스크롤 위치로 지금 카드를 정한다 (손으로 넘겨도, 버튼으로 넘겨도)
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onScroll = () => {
      const first = scroller.children[0] as HTMLElement | undefined;
      const second = scroller.children[1] as HTMLElement | undefined;
      if (!first) return;
      const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
      setActive(Math.max(0, Math.min(total - 1, Math.round(scroller.scrollLeft / step))));
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [total]);

  // 지금 카드를 정했으면(만들기·취소) 다음 남은 카드로 넘어간다
  const statuses = calls.map((c) => c.status ?? "proposed").join(",");
  const prevStatuses = useRef(statuses);
  useEffect(() => {
    if (prevStatuses.current === statuses) return;
    const before = prevStatuses.current.split(",");
    prevStatuses.current = statuses;
    const justSettled = calls.findIndex((c, i) => pendingStatus(before[i]) && !isPending(c));
    if (justSettled < 0) return;
    const nextIndex = calls.findIndex((c, i) => i > justSettled && isPending(c));
    const target = nextIndex >= 0 ? nextIndex : calls.findIndex(isPending);
    if (target >= 0) window.setTimeout(() => goTo(target), 350);
  }, [statuses, calls, goTo]);

  // 마우스로 끌어 넘기기. 끄는 동안은 스냅을 끄고 손을 따라 움직이다가, 놓으면 한 장 단위로 맞춘다
  const drag = useRef<{ pointerId: number; startX: number; startLeft: number; startIndex: number; startTime: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const suppressClick = useRef(false);
  const stepWidth = () => {
    const scroller = scrollerRef.current;
    const first = scroller?.children[0] as HTMLElement | undefined;
    const second = scroller?.children[1] as HTMLElement | undefined;
    return first ? (second ? second.offsetLeft - first.offsetLeft : first.offsetWidth) : 1;
  };
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // 터치·펜은 브라우저 스크롤에 맡긴다. 입력칸에서 시작한 건 끌기가 아니다
    if (e.pointerType !== "mouse" || e.button !== 0 || (e.target as HTMLElement).closest("input, textarea, select")) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    drag.current = { pointerId: e.pointerId, startX: e.clientX, startLeft: scroller.scrollLeft, startIndex: active, startTime: performance.now(), moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const scroller = scrollerRef.current;
    if (!d || d.pointerId !== e.pointerId || !scroller) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      scroller.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    scroller.scrollLeft = d.startLeft - dx;
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.pointerId !== e.pointerId || !d.moved) return;
    setDragging(false);
    // 바로 뒤따르는 click 만 막는다 (click 은 pointerup 직후 같은 입력 처리 안에서 온다)
    suppressClick.current = true;
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    const dx = e.clientX - d.startX;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - d.startTime);
    // 카드 폭의 1/5 넘게 끌었거나, 40px 넘게 휙 넘겼으면 그쪽으로 한 장. 아니면 제자리 (살짝 밀린 건 넘기지 않는다)
    const flick = speed > 0.5 && Math.abs(dx) > 40;
    const shift = Math.abs(dx) > stepWidth() / 5 || flick ? (dx < 0 ? 1 : -1) : 0;
    goTo(d.startIndex + shift);
  };
  // 끌기로 끝난 동작 뒤에 따라오는 click 은 카드 버튼에 닿지 않게 막는다
  const onClickCapture = (e: React.MouseEvent) => {
    if (!suppressClick.current) return;
    e.preventDefault();
    e.stopPropagation();
    suppressClick.current = false;
  };

  const onInput = useCallback((callId: string, input: unknown) => {
    inputs.current.set(callId, input);
  }, []);

  const acceptAll = async () => {
    setBulkBusy(true);
    let ok = 0;
    let failed = 0;
    for (const call of pending) {
      try {
        await resolve.mutateAsync({ messageId, call, accept: true, input: inputs.current.get(call.id) ?? call.input });
        ok++;
      } catch {
        failed++;
      }
    }
    setBulkBusy(false);
    if (failed) toast.error(`${ok}개 저장했고 ${failed}개는 저장하지 못했어요. 남은 카드를 확인해 주세요`);
    else toast.success(`${ok}개 모두 저장했어요`);
  };

  return (
    <section aria-roledescription="carousel" aria-label={`제안 카드 ${total}장`} className="mt-2 flex w-full max-w-xl flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground tabular" aria-live="polite">
          제안 {active + 1} / {total}
          {pending.length > 0 && pending.length < total && ` · 남은 ${pending.length}장`}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {pending.length >= 2 && (
            <Button size="sm" variant="outline" className="mr-1 gap-1.5" onClick={() => void acceptAll()} disabled={bulkBusy || resolve.isPending}>
              <ListChecks /> 모두 만들기 {pending.length}
            </Button>
          )}
          <Button size="icon-sm" variant="ghost" aria-label="이전 제안" onClick={() => goTo(active - 1)} disabled={active === 0}>
            <ChevronLeft />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="다음 제안" onClick={() => goTo(active + 1)} disabled={active >= total - 1}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div
        ref={scrollerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={cn(
          "-mx-1 flex gap-3 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:none] md:cursor-grab md:select-none [&::-webkit-scrollbar]:hidden",
          dragging ? "cursor-grabbing snap-none select-none" : "snap-x snap-mandatory",
        )}
      >
        {calls.map((call, i) => (
          <div
            key={call.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${total}`}
            className={cn("w-[85%] max-w-sm shrink-0 snap-start transition-opacity duration-200 motion-reduce:transition-none", i !== active && "opacity-60")}
            onFocusCapture={() => i !== active && goTo(i)}
          >
            <ProposalCard messageId={messageId} call={call} items={items} onInput={onInput} className="mt-0 h-full max-w-none" />
          </div>
        ))}
      </div>
      {/* 몇 번째인지 점으로도 (누르면 그 카드로) */}
      <div className="flex justify-center gap-1.5" aria-hidden>
        {calls.map((call, i) => (
          <button
            key={call.id}
            type="button"
            tabIndex={-1}
            onClick={() => goTo(i)}
            className={cn("h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none", i === active ? "w-4 bg-foreground" : "w-1.5 bg-muted-foreground/40", !isPending(call) && i !== active && "bg-habit/60")}
          />
        ))}
      </div>
    </section>
  );
}
