"use client";
// 화면을 옮기는 동안 위쪽 가운데에 "이동 중" 표시 (2026-12-09 Ted: 링크를 눌러도 한동안 그대로라 오류 난 줄 알았다).
// - 앱 안 링크를 누르거나(클릭을 가로채 보기만 한다) 뒤로·앞으로 가면 시작하고, 주소가 바뀌면 끝낸다
// - 코드로 옮길 때(router.push)는 startNavigation() 을 부른다
// - 빨리 끝나면 깜빡이지 않게 150ms 뒤에야 보이고, 10초가 지나면 그냥 내린다 (그때는 화면 쪽 오류·로딩 표시에 맡긴다)
// useSearchParams 를 쓰면 앱 셸 전체가 프리렌더에서 빠지므로, 주소 변화는 진행 중일 때만 location.href 로 확인한다.
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

const START_EVENT = "agenda:navigate-start";
const SHOW_AFTER_MS = 150;
const GIVE_UP_MS = 10_000;

/** router.push·replace 앞에서 부른다 */
export function startNavigation() {
  window.dispatchEvent(new Event(START_EVENT));
}

function isInAppNavigation(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a[href]");
  if (!(a instanceof HTMLAnchorElement)) return false;
  if (a.target && a.target !== "_self") return false;
  if (a.hasAttribute("download")) return false;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // 같은 주소(해시만 다른 것 포함)는 옮기지 않는다
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

export function NavigationSpinner() {
  const pathname = usePathname();
  /** 이동을 시작한 주소와 그때 경로. 경로가 바뀌면 끝난 것으로 본다 (따로 지우지 않고 비교로 판단) */
  const [pending, setPending] = useState<{ href: string; pathname: string } | null>(null);
  const [delayed, setDelayed] = useState(false);
  const active = pending !== null && pending.pathname === pathname;

  useEffect(() => {
    const start = () => {
      setDelayed(false);
      setPending({ href: window.location.href, pathname: window.location.pathname });
    };
    const onClick = (e: MouseEvent) => {
      if (isInAppNavigation(e)) start();
    };
    // next/link 가 클릭을 preventDefault 하므로 그보다 먼저(캡처 단계에서) 본다
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", start);
    window.addEventListener(START_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", start);
      window.removeEventListener(START_EVENT, start);
    };
  }, []);

  useEffect(() => {
    if (!active) {
      // 경로가 바뀌어 끝났으면 기록을 지운다. 남겨 두면 나중에 그 경로로 돌아왔을 때 다시 켜진다
      if (pending === null) return;
      const t = setTimeout(() => setPending(null), 0);
      return () => clearTimeout(t);
    }
    const show = setTimeout(() => setDelayed(true), SHOW_AFTER_MS);
    const giveUp = setTimeout(() => setPending(null), GIVE_UP_MS);
    // ?s= 처럼 쿼리만 바뀌는 이동은 경로가 그대로라, 진행 중에만 주소를 본다
    const watch = setInterval(() => {
      if (window.location.href !== pending.href) setPending(null);
    }, 100);
    return () => {
      clearTimeout(show);
      clearTimeout(giveUp);
      clearInterval(watch);
    };
  }, [active, pending]);

  const visible = active && delayed;
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-sm"
    >
      <Spinner decorative />
      이동 중
    </div>
  );
}
