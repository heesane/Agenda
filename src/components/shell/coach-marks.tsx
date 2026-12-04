"use client";
// 처음 온 사람에게 보여 주는 사용 가이드(코치마크). 강조할 곳만 뚫어 두고 나머지 화면은 어둡게(살짝 흐리게) 덮는다.
// - 대상은 data-tour="…" 로 찾는다. 사이드바(데스크톱)와 하단 탭(모바일)에 같은 값이 있으면 지금 보이는 쪽을 쓴다.
//   이 화면에 대상이 없으면(예: 채팅 화면의 모바일 빠른 추가 버튼) 그 단계는 건너뛴다.
// - 끝까지 보거나 "다시 보지 않기"를 누르면 이 브라우저에 기록하고 다시 띄우지 않는다 (다시 보지 않기는 토스트로
//   설정에서 다시 볼 수 있다고 알려 준다). "나중에"·Esc 는 이번만 닫고 다음에 앱을 열면 또 뜬다.
//   설정의 "사용 가이드 다시 보기"가 언제든 다시 연다.
// - 덮개가 클릭을 막는다. 가이드 도중에 화면이 넘어가지 않게 하려는 것. ←/→ = 이전·다음.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DONE_KEY = "agenda:tour-done";
const START_EVENT = "agenda:tour-start";
/** 강조 테두리와 대상 사이 여백 */
const PAD = 6;
const GUTTER = 16;
const CARD_W = 320;

interface Step {
  target: string;
  title: string;
  body: (opts: { mac: boolean; mobile: boolean }) => string;
}

const STEPS: Step[] = [
  {
    target: "quick-add",
    title: "한 줄로 빠르게 추가",
    body: ({ mac, mobile }) =>
      `"내일 3시 치과"처럼 한 줄로 적으면 AI가 일정·할 일·습관 카드로 바꿔 줘요.${mobile ? "" : ` 어느 화면에서든 ${mac ? "⌘K" : "Ctrl+K"}로 열 수 있어요.`}`,
  },
  { target: "nav-today", title: "오늘", body: () => "오늘 할 일, 일정, 습관을 한 화면에서 보고 바로 체크해요." },
  { target: "nav-calendar", title: "캘린더", body: ({ mobile }) => (mobile ? "일정을 3일·월 단위로 봐요. 빈 칸을 누르면 그 시간에 새 일정이 생겨요." : "일정을 주·월 단위로 봐요. 빈 칸을 위아래로 끌면 새 일정, 일정을 끌면 시간이 옮겨져요.") },
  { target: "nav-lists", title: "목록", body: () => "할 일은 마감별로, 습관은 한데 모아서 정리해요." },
  { target: "nav-chat", title: "AI에게 부탁하기", body: () => `"이번 주에 운동 세 번 넣어 줘"처럼 말하면 AI가 제안 카드를 만들어요. 저장은 내가 눌러야 돼요.` },
  { target: "nav-settings", title: "설정", body: () => "Google Calendar 연결, 알림, 방해 금지 시간을 여기서 정해요." },
];

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

/** 설정 화면 등에서 가이드를 다시 연다 */
export function restartCoachMarks() {
  try {
    localStorage.removeItem(DONE_KEY);
  } catch {
    // 저장소가 막혀도 이번에는 연다
  }
  window.dispatchEvent(new Event(START_EVENT));
}

function markDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // 저장이 막히면 다음에 또 뜰 수 있다. 막을 방법이 없으니 둔다
  }
}

function isDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    // 읽을 수 없으면(사생활 보호 창 등) 매번 띄우지 않도록 본 것으로 친다
    return true;
  }
}

/** data-tour 값이 같은 요소 중 지금 화면에 보이는 첫 번째 */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    const visible = typeof el.checkVisibility === "function" ? el.checkVisibility() : el.getClientRects().length > 0;
    if (visible && r.width > 0 && r.height > 0) return el;
  }
  return null;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 카드 위치: 오른쪽 자리가 넉넉하면 옆(사이드바), 아니면 아래, 그것도 안 되면 위(하단 탭) */
function placeCard(hole: Rect, card: { w: number; h: number }, vw: number, vh: number) {
  const clampX = (x: number) => Math.min(Math.max(x, GUTTER), vw - card.w - GUTTER);
  const clampY = (y: number) => Math.min(Math.max(y, GUTTER), vh - card.h - GUTTER);
  if (vw - (hole.left + hole.width) >= card.w + GUTTER * 2) {
    return { left: hole.left + hole.width + GUTTER, top: clampY(hole.top + hole.height / 2 - card.h / 2) };
  }
  if (vh - (hole.top + hole.height) >= card.h + GUTTER * 2) {
    return { left: clampX(hole.left + hole.width / 2 - card.w / 2), top: hole.top + hole.height + GUTTER };
  }
  return { left: clampX(hole.left + hole.width / 2 - card.w / 2), top: Math.max(GUTTER, hole.top - card.h - GUTTER) };
}

export function CoachMarks() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [hole, setHole] = useState<Rect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const [mobile, setMobile] = useState(false);
  // 카드는 단계를 옮길 때만 미끄러지게 한다. 처음 열 때는 제자리에 바로 나타난다 (화면 밖에서 날아오지 않게)
  const [animate, setAnimate] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  // 지금 화면에 대상이 있는 단계만 쓴다 (열 때 정한다)
  const [steps, setSteps] = useState<Step[]>([]);

  const start = useCallback(() => {
    const available = STEPS.filter((s) => findTarget(s.target));
    if (!available.length) return;
    setSteps(available);
    setIndex(0);
    setAnimate(false);
    setMobile(window.matchMedia("(max-width: 767px)").matches);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setHole(null);
    setCardPos(null);
  }, []);
  /** 끝까지 봤다: 다시 띄우지 않는다 */
  const finish = useCallback(() => {
    markDone();
    close();
  }, [close]);
  /** 다시 보지 않기: 기록하고, 어디서 다시 볼 수 있는지 알려 준다 */
  const dismissForever = useCallback(() => {
    markDone();
    close();
    toast("가이드는 설정에서 언제든 다시 볼 수 있어요", { description: "설정 → 사용 가이드 → 다시 보기" });
  }, [close]);

  // 처음 들어왔을 때 한 번. 화면이 자리 잡을 시간을 조금 준다
  useEffect(() => {
    if (isDone()) return;
    const t = window.setTimeout(start, 600);
    return () => window.clearTimeout(t);
  }, [start]);

  useEffect(() => {
    window.addEventListener(START_EVENT, start);
    return () => window.removeEventListener(START_EVENT, start);
  }, [start]);

  // 대상 위치를 재고, 화면 크기·스크롤이 바뀌면 다시 잰다
  const step = open ? steps[index] : undefined;
  const measure = useCallback(() => {
    if (!step) return;
    const el = findTarget(step.target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const next = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
    setHole(next);
    const card = cardRef.current;
    const size = { w: card?.offsetWidth ?? Math.min(CARD_W, window.innerWidth - GUTTER * 2), h: card?.offsetHeight ?? 180 };
    setCardPos(placeCard(next, size, window.innerWidth, window.innerHeight));
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    findTarget(step.target)?.scrollIntoView({ block: "nearest" });
    // 다음 프레임에 잰다: 카드 크기는 내용이 그려진 뒤에야 정확하다. 두 번째 프레임은 카드 높이가 바뀐 경우 보정
    let raf2 = 0;
    const raf = requestAnimationFrame(() => {
      measure();
      raf2 = requestAnimationFrame(measure);
    });
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(raf2);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, measure]);

  useEffect(() => {
    if (open) primaryRef.current?.focus({ preventScroll: true });
  }, [open, index]);

  const last = index === steps.length - 1;
  const next = useCallback(() => {
    if (last) return finish();
    setAnimate(true);
    setIndex((i) => i + 1);
  }, [last, finish]);
  const prev = useCallback(() => {
    setAnimate(true);
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "Tab") {
        // 카드 안에서만 돈다
        const items = cardRef.current?.querySelectorAll<HTMLElement>("button");
        if (!items?.length) return;
        const first = items[0];
        const end = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          end.focus();
        } else if (!e.shiftKey && document.activeElement === end) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, next, prev, close]);

  if (!open || !step) return null;

  const vw = typeof window === "undefined" ? 0 : window.innerWidth;
  const vh = typeof window === "undefined" ? 0 : window.innerHeight;
  // 흐림은 구멍을 뺀 나머지에만: 바깥 사각형과 구멍 사각형을 evenodd 로 겹친다
  const blurClip = hole
    ? `path(evenodd, "M0 0H${vw}V${vh}H0Z M${hole.left} ${hole.top}h${hole.width}v${hole.height}h${-hole.width}Z")`
    : undefined;

  return (
    <div className="fixed inset-0 z-[70]" aria-hidden={false}>
      {/* 클릭 막기 + 흐림 (구멍 자리는 흐리지 않는다) */}
      <div className="absolute inset-0 backdrop-blur-[2px]" style={{ clipPath: blurClip }} />
      {/* 어둡게: 구멍 둘레의 큰 그림자로 나머지를 덮는다 */}
      {hole && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl ring-2 ring-white/80 transition-[top,left,width,height] duration-200 ease-out motion-reduce:transition-none"
          style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.62)" }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className={cn("absolute flex flex-col gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg", animate && "transition-[top,left] duration-200 ease-out motion-reduce:transition-none")}
        style={{ width: `min(${CARD_W}px, calc(100vw - ${GUTTER * 2}px))`, top: cardPos?.top ?? 0, left: cardPos?.left ?? 0, visibility: cardPos ? "visible" : "hidden" }}
      >
        <Progress current={index + 1} total={steps.length} />
        <h2 id={titleId} className="text-base font-semibold tracking-tight">
          {step.title}
        </h2>
        <p id={bodyId} className="text-sm leading-relaxed text-muted-foreground">
          {step.body({ mac: isMac(), mobile })}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={close}>
            나중에
          </Button>
          <div className="flex gap-2">
            {index > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={prev}>
                이전
              </Button>
            )}
            <Button ref={primaryRef} type="button" size="sm" onClick={next}>
              {last ? "시작하기" : "다음"}
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissForever}
          className="-mb-1 self-center rounded px-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          다시 보지 않기
        </button>
      </div>
    </div>
  );
}

/** 몇 번째 단계인지와 진행률. 막대는 단계가 바뀔 때 늘어나며(줄어들며) 따라온다 */
function Progress({ current, total }: { current: number; total: number }) {
  const percent = Math.round((current / total) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground tabular" aria-live="polite">
        <span>
          {current} / {total}
        </span>
        <span>{percent}% 완료</span>
      </div>
      <div role="progressbar" aria-label="가이드 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${current / total})` }} />
      </div>
    </div>
  );
}
