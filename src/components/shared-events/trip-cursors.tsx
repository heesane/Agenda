"use client";
// 공유 일정에서 같이 보는 사람의 마우스. 본문(max-w-2xl) 기준 위치를 Broadcast 로 주고받아 그 위에 화살표와 닉네임을 그린다.
// - x 는 본문 폭 대비 비율, y 는 본문 위에서부터 px. 창 폭이 달라도 같은 줄 근처를 가리킨다
// - 마우스만 보낸다 (터치로 끄는 건 스크롤이라 보내지 않는다). 50ms 에 한 번까지
// - 색은 새로 만들지 않고 일정·할 일·습관·지금 색을 사람마다 돌려 쓴다 (DESIGN.md: 강조색을 늘리지 않는다)
import { useEffect, useRef, type RefObject } from "react";
import type { TripChannel, TripCursor } from "@/lib/data/repository";
import { cn } from "@/lib/utils";

const SEND_EVERY_MS = 50;

const COLORS = [
  { fill: "fill-event", border: "border-event" },
  { fill: "fill-habit", border: "border-habit" },
  { fill: "fill-task", border: "border-task" },
  { fill: "fill-now", border: "border-now" },
] as const;

/** 같은 사람은 어느 화면에서나 같은 색 */
export function cursorColor(userId: string) {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

/** 본문 위에서 움직이는 내 마우스를 채널로 보낸다 */
export function useCursorSender(container: RefObject<HTMLElement | null>, channel: RefObject<TripChannel | null>, enabled: boolean) {
  const last = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const el = container.current;
    if (!el || !enabled) return;
    const send = (pos: { x: number; y: number } | null) => channel.current?.sendCursor(pos);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0) return;
      const pos = { x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), y: Math.max(0, Math.round(e.clientY - rect.top)) };
      const wait = SEND_EVERY_MS - (Date.now() - last.current);
      if (pending.current) clearTimeout(pending.current);
      if (wait <= 0) {
        last.current = Date.now();
        send(pos);
      } else {
        // 멈춘 자리가 빠지지 않게 마지막 위치는 늦게라도 보낸다
        pending.current = setTimeout(() => {
          last.current = Date.now();
          send(pos);
        }, wait);
      }
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (pending.current) clearTimeout(pending.current);
      send(null);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (pending.current) clearTimeout(pending.current);
    };
  }, [container, channel, enabled]);
}

/** 다른 사람 마우스. 본문(position: relative) 안에 깔고 클릭은 통과시킨다 */
export function TripCursors({ cursors }: { cursors: TripCursor[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {cursors.map((c) => {
        if (!c.pos) return null;
        const color = cursorColor(c.user_id);
        // 오른쪽 끝에서는 이름표를 화살표 왼쪽으로 붙여 잘리지 않게 한다
        const flip = c.pos.x > 0.8;
        return (
          <div
            key={c.user_id}
            className="absolute transition-[left,top] duration-75 ease-linear motion-reduce:transition-none"
            style={{ left: `${(c.pos.x * 100).toFixed(2)}%`, top: c.pos.y }}
          >
            <svg width="18" height="20" viewBox="0 0 18 20" className={cn("drop-shadow-sm", color.fill)}>
              <path d="M1.5 1.5 L1.5 16.5 L5.6 12.6 L8.4 18.6 L11 17.4 L8.3 11.5 L14 11.3 Z" className="stroke-background" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span
              className={cn(
                "absolute top-5 max-w-40 truncate rounded-md border-2 bg-popover px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-popover-foreground",
                color.border,
                flip ? "right-3" : "left-3",
              )}
            >
              {c.name || "멤버"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
