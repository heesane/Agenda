"use client";
// 처음 온 사람에게 보여 주는 사용 가이드(코치마크). 화면을 오가며 실제 기능을 하나씩 강조하고, 몇 단계는 직접 해 보게 한다.
// - 강조할 곳만 뚫어 두고 나머지는 어둡게(살짝 흐리게) 덮는다. 카드는 지금 테마의 반대 색(다크면 밝게, 라이트면 어둡게)이라 잘 보인다.
// - 대상은 data-tour="…" 로 찾는다. 같은 값이 여럿이면 지금 보이는 것. 그 화면에 대상이 없으면(빈 계정, 모바일에 없는 칸 등) 건너뛴다.
// - "직접 해 보기" 단계는 강조한 곳을 누를 수 있다. 누른 뒤 창(대화상자)이 열리면 가이드는 잠깐 비켜 주고, 창이 닫히면 다음 단계로.
//   창이 안 열리는 동작(체크 등)은 잠깐 결과를 보여 준 뒤 넘어간다. "건너뛰고 다음"으로 그냥 넘어가도 된다.
// - 안내만 하는 단계는 강조한 곳도 클릭을 막는다 (도중에 화면이 넘어가지 않게).
// - 끝까지 보거나 "다시 보지 않기"를 누르면 이 브라우저에 기록하고 다시 띄우지 않는다 (다시 보지 않기는 토스트로 설정에서
//   다시 볼 수 있다고 알려 준다). "나중에"·Esc 는 이번만 닫는다. 설정 › 사용 가이드 › 다시 보기 가 언제든 다시 연다.
import { MousePointerClick } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const DONE_KEY = "agenda:tour-done";
const START_EVENT = "agenda:tour-start";
/** 강조 테두리와 대상 사이 여백 */
const PAD = 6;
const GUTTER = 16;
const CARD_W = 340;
/** 화면을 옮긴 뒤 대상이 그려지기를 기다리는 최대 시간 (데이터를 불러오는 동안) */
const SEEK_MS = 5000;
/** 이미 그 화면에 있는데 대상이 없을 때(좁은 화면에 숨은 칸 등) 기다리는 시간. 길면 덮개만 깔린 채 멈춘 것처럼 보인다 */
const SEEK_SAME_ROUTE_MS = 800;

interface Ctx {
  mac: boolean;
  mobile: boolean;
}

interface Step {
  route: string;
  target: string;
  title: string;
  /** «…» 로 감싼 부분은 따라 적을 예시 문구라 말 조각으로 따로 보인다 */
  body: (c: Ctx) => string;
  /** 직접 해 보기: 강조한 곳을 누를 수 있고, 카드에 이 안내가 붙는다 */
  tryHint?: (c: Ctx) => string;
}

const STEPS: Step[] = [
  {
    route: "/today",
    target: "quick-add",
    title: "한 줄로 추가하기",
    body: ({ mac, mobile }) =>
      `«내일 오후 3시 치과»처럼 적으면 날짜·시간이 색으로 표시되고, Enter를 누르면 바로 저장돼요.${mobile ? "" : ` 어느 화면에서든 ${mac ? "⌘K" : "Ctrl+K"}로 열 수 있어요.`}`,
    tryHint: () => "눌러서 열어 보세요. 창을 닫으면 이어서 안내할게요",
  },
  { route: "/today", target: "today-next", title: "다음 일정", body: () => "가장 가까운 일정과 시작까지 남은 시간이 여기 떠요. 누르면 내용을 보고 고칠 수 있어요." },
  {
    route: "/today",
    target: "today-habit",
    title: "습관 체크",
    body: () => "동그라미를 누르면 오늘 한 걸로 체크돼요. 하루도 안 빼고 이어 간 날이 숫자로 쌓여요.",
    tryHint: () => "동그라미를 눌러 보세요. 다시 누르면 취소돼요",
  },
  { route: "/today", target: "today-tasks", title: "할 일", body: () => "네모를 누르면 끝낸 걸로 넘어가요. 실수했으면 알림의 되돌리기를 눌러요. 맨 아래 칸에 바로 적어서 추가할 수도 있어요." },
  { route: "/today", target: "today-timeline", title: "하루 흐름", body: () => "오늘 일정이 시간순으로 보여요. 빈 시간을 누르면 그 시각에 새 일정을 만들어요." },
  {
    route: "/calendar",
    target: "calendar-grid",
    title: "캘린더에서 바로 만들기",
    body: ({ mobile }) => (mobile ? "빈 칸을 누르면 그 시간에 새 일정이 생겨요. 일정을 누르면 고칠 수 있어요." : "빈 칸을 위아래로 끌면 그 시간대로 새 일정이 생겨요. 일정을 끌면 시간이 옮겨지고, 누르면 고칠 수 있어요."),
    tryHint: ({ mobile }) => (mobile ? "빈 칸을 눌러 보세요. 창을 닫으면 이어서 안내할게요" : "빈 칸을 끌어 보세요. 창을 닫으면 이어서 안내할게요"),
  },
  { route: "/calendar", target: "calendar-view", title: "보기 바꾸기", body: ({ mobile }) => `${mobile ? "3일" : "주"} 보기와 월 보기를 오가요. Google을 연결했다면 옆의 새로고침으로 바로 가져올 수 있어요.` },
  { route: "/chat", target: "chat-input", title: "AI에게 부탁하기", body: () => `«이번 주에 운동 세 번 넣어 줘»처럼 적으면 AI가 제안 카드를 만들어요. 저장은 내가 눌러야 돼요.` },
  { route: "/settings", target: "settings-google", title: "외부 캘린더 연동", body: () => "Google Calendar를 연동하면 그 일정을 같이 보고, 여기서 고친 내용이 Google에도 반영돼요." },
  { route: "/settings", target: "settings-alerts", title: "알림", body: () => "푸시 알림을 켜고, 방해받기 싫은 시간을 정해요. 일정 전에 알려 드려요." },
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

/** 가이드 카드가 아닌 대화상자(빠른 추가, 일정 편집 등)가 열려 있나 */
const foreignDialogOpen = () => Boolean(document.querySelector('[role="dialog"]:not([data-coach])'));

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 카드 위치: 오른쪽 → 왼쪽 → 아래 → 위 순서로 자리가 나는 곳. 대상이 화면을 거의 채우면(캘린더) 화면 아래 구석에 겹쳐 둔다 */
function placeCard(hole: Rect, card: { w: number; h: number }, vw: number, vh: number) {
  const clampX = (x: number) => Math.min(Math.max(x, GUTTER), vw - card.w - GUTTER);
  const clampY = (y: number) => Math.min(Math.max(y, GUTTER), vh - card.h - GUTTER);
  const midY = clampY(hole.top + hole.height / 2 - card.h / 2);
  const midX = clampX(hole.left + hole.width / 2 - card.w / 2);
  if (vw - (hole.left + hole.width) >= card.w + GUTTER * 2) return { left: hole.left + hole.width + GUTTER, top: midY };
  if (hole.left >= card.w + GUTTER * 2) return { left: hole.left - card.w - GUTTER, top: midY };
  if (vh - (hole.top + hole.height) >= card.h + GUTTER * 2) return { left: midX, top: hole.top + hole.height + GUTTER };
  if (hole.top >= card.h + GUTTER * 2) return { left: midX, top: hole.top - card.h - GUTTER };
  return { left: vw - card.w - GUTTER, top: vh - card.h - GUTTER };
}

type Phase = "seek" | "show" | "paused";

export function CoachMarks() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("seek");
  const [hole, setHole] = useState<Rect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const [ctx, setCtx] = useState<Ctx>({ mac: false, mobile: false });
  // 카드는 단계를 옮길 때만 미끄러지게 한다. 처음 열 때는 제자리에 바로 나타난다 (화면 밖에서 날아오지 않게)
  const [animate, setAnimate] = useState(false);
  const startRoute = useRef("/today");
  /** 비켜 준 뒤 창이 닫히면 다음 단계로 갈지(직접 해 보기를 했다), 같은 단계로 돌아올지(⌘K 등 딴 창) */
  const advanceAfterPause = useRef(false);
  /** 이 단계에서 강조한 곳을 눌렀다 (그 직후 열린 창은 직접 해 본 결과로 친다) */
  const tried = useRef(false);
  /** 이 단계 때문에 화면을 옮겼으면 그 단계와 옮긴 시각. 옮긴 뒤 다시 돌 때도 데이터를 불러올 시간을 넉넉히 준다 */
  const navigated = useRef<{ step: Step; at: number } | null>(null);
  /** 대상을 못 찾아 건너뛸 때 어느 쪽으로 갈지 */
  const dir = useRef<1 | -1>(1);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const step = open ? steps[index] : undefined;

  const start = useCallback(() => {
    startRoute.current = window.location.pathname;
    dir.current = 1;
    tried.current = false;
    navigated.current = null;
    setSteps(STEPS);
    setIndex(0);
    setPhase("seek");
    setHole(null);
    setCardPos(null);
    setAnimate(false);
    setCtx({ mac: isMac(), mobile: window.matchMedia("(max-width: 767px)").matches });
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setHole(null);
    setCardPos(null);
  }, []);

  /** 끝까지 봤다: 다시 띄우지 않고, 시작한 화면으로 돌려보낸다 */
  const finish = useCallback(() => {
    markDone();
    close();
    if (window.location.pathname !== startRoute.current) router.push(startRoute.current);
    toast.success("가이드를 다 봤어요. 이제 직접 써 보세요");
  }, [close, router]);

  /** 다시 보지 않기: 기록하고, 어디서 다시 볼 수 있는지 알려 준다 */
  const dismissForever = useCallback(() => {
    markDone();
    close();
    toast("가이드는 설정에서 언제든 다시 볼 수 있어요", { description: "설정 → 사용 가이드 → 다시 보기" });
  }, [close]);

  const goTo = useCallback(
    (i: number) => {
      if (i >= steps.length) return finish();
      dir.current = i >= index ? 1 : -1;
      tried.current = false;
      setAnimate(true);
      setPhase("seek");
      setIndex(Math.max(0, i));
    },
    [steps.length, index, finish],
  );
  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  // 처음 들어왔을 때 한 번. 화면이 자리 잡을 시간을 조금 준다.
  // 공유 링크(/s/…)나 공유 일정(/shared/…)으로 들어왔으면 띄우지 않는다: 가이드가 /today 로 화면을 옮겨
  // 친구가 보려던 공유 일정을 가려 버린다 (2026-12-09)
  useEffect(() => {
    if (isDone()) return;
    const t = window.setTimeout(() => {
      if (/^\/(s|shared)\//.test(window.location.pathname)) return;
      start();
    }, 700);
    return () => window.clearTimeout(t);
  }, [start]);

  useEffect(() => {
    window.addEventListener(START_EVENT, start);
    return () => window.removeEventListener(START_EVENT, start);
  }, [start]);

  // 단계의 화면으로 옮기고, 대상이 그려질 때까지 기다린다. 끝내 없으면 그 단계를 빼고 같은 방향으로 넘어간다
  useEffect(() => {
    if (!step || phase !== "seek") return;
    if (pathname !== step.route && navigated.current?.step !== step) {
      navigated.current = { step, at: Date.now() };
      router.push(step.route);
    }
    const nav = navigated.current?.step === step ? navigated.current : null;
    const began = nav?.at ?? Date.now();
    const limit = nav ? SEEK_MS : SEEK_SAME_ROUTE_MS;
    const timer = window.setInterval(() => {
      const el = findTarget(step.target);
      if (el) {
        window.clearInterval(timer);
        el.scrollIntoView({ block: "center", inline: "nearest" });
        setPhase("show");
      } else if (Date.now() - began > limit) {
        window.clearInterval(timer);
        const rest = steps.filter((s) => s !== step);
        const nextIndex = dir.current === 1 ? index : Math.max(0, index - 1);
        // 남은 단계가 없거나 마지막을 뺐으면 끝낸다
        if (!rest.length) return close();
        if (nextIndex >= rest.length) return finish();
        setSteps(rest);
        setIndex(nextIndex);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [step, steps, index, phase, pathname, router, close, finish]);

  // 대상 위치를 재고, 화면 크기·스크롤이 바뀌면 다시 잰다
  const measure = useCallback(() => {
    if (!step) return;
    const el = findTarget(step.target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // 화면보다 큰 대상(캘린더 격자)은 화면 안으로 자른다
    const top = Math.max(r.top - PAD, 4);
    const left = Math.max(r.left - PAD, 4);
    const next = { top, left, width: Math.min(r.right + PAD, vw - 4) - left, height: Math.min(r.bottom + PAD, vh - 4) - top };
    setHole(next);
    const card = cardRef.current;
    const size = { w: card?.offsetWidth ?? Math.min(CARD_W, vw - GUTTER * 2), h: card?.offsetHeight ?? 200 };
    setCardPos(placeCard(next, size, vw, vh));
  }, [step]);

  useLayoutEffect(() => {
    if (phase !== "show") return;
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
  }, [phase, measure]);

  // 직접 해 보기: 강조한 곳을 누르고 손을 떼면, 창이 열렸는지 보고 비켜 주거나(paused) 잠깐 뒤 다음으로.
  // 시간은 손을 뗀 뒤부터 잰다: 캘린더 빈 칸을 천천히 끄는 동안 먼저 넘어가 버리지 않게
  useEffect(() => {
    if (!step?.tryHint || phase !== "show") return;
    let timer = 0;
    let pressed = false;
    const onDown = (e: PointerEvent) => {
      const el = findTarget(step.target);
      pressed = Boolean(el && e.target instanceof Node && el.contains(e.target));
    };
    const onUp = () => {
      if (!pressed) return;
      pressed = false;
      tried.current = true;
      window.clearInterval(timer);
      const began = Date.now();
      timer = window.setInterval(() => {
        if (foreignDialogOpen()) {
          window.clearInterval(timer);
          advanceAfterPause.current = true;
          setPhase("paused");
        } else if (Date.now() - began > 900) {
          // 창 없이 끝나는 동작(체크 등): 결과를 잠깐 보여 준 뒤 넘어간다
          window.clearInterval(timer);
          next();
        }
      }, 120);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      window.clearInterval(timer);
    };
  }, [step, phase, next]);

  // 안내 도중 ⌘K 등으로 다른 창이 열리면 그 창이 덮개 밑에 깔리지 않게 비켜 준다 (닫히면 같은 단계로)
  useEffect(() => {
    if (!open || phase !== "show") return;
    const timer = window.setInterval(() => {
      if (!foreignDialogOpen()) return;
      window.clearInterval(timer);
      // 강조한 곳을 누르고 열린 창이면 다음으로, 딴 데서 연 창이면 같은 단계로 돌아온다
      advanceAfterPause.current = tried.current;
      setPhase("paused");
    }, 250);
    return () => window.clearInterval(timer);
  }, [open, phase]);

  // 비켜 준 동안: 창이 닫히면 다음 단계로(직접 해 봤으면), 아니면 같은 단계를 다시 보여 준다
  useEffect(() => {
    if (phase !== "paused") return;
    const timer = window.setInterval(() => {
      if (foreignDialogOpen()) return;
      window.clearInterval(timer);
      if (advanceAfterPause.current) next();
      else setPhase("seek");
      tried.current = false;
    }, 200);
    return () => window.clearInterval(timer);
  }, [phase, next]);

  useEffect(() => {
    if (open && phase === "show") primaryRef.current?.focus({ preventScroll: true });
  }, [open, phase, index]);

  // 키보드: Esc 닫기, ←/→ 이동, Tab 은 카드 안에서만. 비켜 준 동안(창 안에서 입력 중)에는 건드리지 않는다
  useEffect(() => {
    if (!open || phase !== "show") return;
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
  }, [open, phase, next, prev, close]);

  if (!open || !step) return null;

  const total = steps.length;
  const current = index + 1;

  if (phase === "paused") {
    // 창(빠른 추가·일정 편집)을 쓰는 동안은 비켜 주고, 진행 중이라는 것만 아래에 작게 보인다
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[70] flex justify-center px-4 md:bottom-6" aria-live="polite">
        <p className="rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-lg">
          가이드 {current}/{total} · 창을 닫으면 이어서 안내할게요
        </p>
      </div>
    );
  }

  const vw = typeof window === "undefined" ? 0 : window.innerWidth;
  const vh = typeof window === "undefined" ? 0 : window.innerHeight;
  const shown = phase === "show" && hole;
  // 흐림은 구멍을 뺀 나머지에만: 바깥 사각형과 구멍 사각형을 evenodd 로 겹친다
  const blurClip = shown ? `path(evenodd, "M0 0H${vw}V${vh}H0Z M${hole.left} ${hole.top}h${hole.width}v${hole.height}h${-hole.width}Z")` : undefined;
  const trying = Boolean(step.tryHint);

  return (
    // 바깥 틀은 클릭을 통과시킨다. 클릭은 흐림 층(구멍 밖)·막는 칸(안내 단계의 구멍)·카드만 받는다
    <div className="pointer-events-none fixed inset-0 z-[70] [--coach-dim:rgb(0_0_0/0.6)] dark:[--coach-dim:rgb(0_0_0/0.78)]">
      {/* 클릭 막기 + 흐림. 구멍 자리는 흐리지 않고, 직접 해 보기 단계에서는 그 자리를 누를 수 있다. 화면을 옮기는 중에는 전체를 덮는다 */}
      <div className="pointer-events-auto absolute inset-0 backdrop-blur-[2px] dark:backdrop-blur-[3px]" style={{ clipPath: blurClip, background: shown ? undefined : "var(--coach-dim)" }} />
      {shown && (
        <>
          {/* 어둡게: 구멍 둘레의 큰 그림자로 나머지를 덮는다 */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute rounded-xl transition-[top,left,width,height] duration-300 ease-out motion-reduce:transition-none",
              trying ? "ring-[3px] ring-white" : "ring-2 ring-white/85",
            )}
            style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height, boxShadow: "0 0 0 9999px var(--coach-dim)" }}
          />
          {/* 직접 해 보기: 누를 곳을 세 번만 두드려 알린다 (계속 깜빡이지 않게) */}
          {trying && (
            <div
              key={`${index}-ping`}
              aria-hidden
              className="pointer-events-none absolute animate-ping rounded-xl ring-2 ring-white motion-reduce:hidden"
              style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height, animationIterationCount: 3, animationDuration: "1.4s" }}
            />
          )}
          {/* 안내만 하는 단계는 강조한 곳도 누르지 못하게 */}
          {!trying && <div className="pointer-events-auto absolute" style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }} />}
        </>
      )}
      <div
        ref={cardRef}
        data-coach
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className={cn(
          "pointer-events-auto absolute flex flex-col gap-3 rounded-2xl bg-foreground p-4 text-background shadow-2xl ring-1 ring-background/15",
          animate && "transition-[top,left] duration-300 ease-out motion-reduce:transition-none",
        )}
        style={{ width: `min(${CARD_W}px, calc(100vw - ${GUTTER * 2}px))`, top: cardPos?.top ?? 0, left: cardPos?.left ?? 0, visibility: shown && cardPos ? "visible" : "hidden" }}
      >
        <Progress current={current} total={total} />
        <h2 id={titleId} className="text-base font-semibold tracking-tight">
          {step.title}
        </h2>
        <p id={bodyId} className="text-sm leading-relaxed text-background/75">
          <RichText text={step.body(ctx)} />
        </p>
        {step.tryHint && (
          <p className="flex items-start gap-2 rounded-lg bg-background/12 px-3 py-2 text-[13px] font-medium leading-snug">
            <MousePointerClick className="mt-px size-4 shrink-0" aria-hidden />
            {step.tryHint(ctx)}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2">
          <button type="button" onClick={close} className="-ml-1 rounded-md px-1.5 py-1 text-sm text-background/70 hover:text-background focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:outline-none">
            나중에
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={prev} className="h-8 rounded-lg border border-background/25 px-3 text-sm font-medium hover:bg-background/10 focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:outline-none">
                이전
              </button>
            )}
            <button
              ref={primaryRef}
              type="button"
              onClick={next}
              className="h-8 rounded-lg bg-background px-3.5 text-sm font-semibold text-foreground hover:bg-background/90 focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:ring-offset-2 focus-visible:ring-offset-foreground focus-visible:outline-none"
            >
              {current === total ? "시작하기" : trying ? "건너뛰고 다음" : "다음"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissForever}
          className="-mb-1 self-center rounded px-1 text-xs text-background/60 underline-offset-4 hover:text-background hover:underline focus-visible:ring-2 focus-visible:ring-background/60 focus-visible:outline-none"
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
      <div className="flex items-center justify-between text-xs text-background/70 tabular" aria-live="polite">
        <span>
          {current} / {total}
        </span>
        <span>{percent}% 완료</span>
      </div>
      <div role="progressbar" aria-label="가이드 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-background/20">
        <div className="h-full origin-left rounded-full bg-background transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${current / total})` }} />
      </div>
    </div>
  );
}

/**
 * «…» 로 감싼 예시 문구를 말 조각으로. 설명 문장과 구분돼 "이렇게 적으면 된다"가 바로 보인다.
 * 고정폭(코드) 글꼴은 쓰지 않는다: 한글이 어색해지고 개발 도구처럼 읽힌다. 빠른 추가 창의 색 배경 표시와 같은 결로 맞춘다.
 */
function RichText({ text }: { text: string }) {
  const parts = text.split(/«([^»]+)»/);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="mx-0.5 rounded-md bg-background/15 px-1.5 py-0.5 font-medium whitespace-nowrap text-background [box-decoration-break:clone]">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
