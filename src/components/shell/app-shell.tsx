"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { Download, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/env";
import { QuickAddDialog } from "@/components/items/quick-add-dialog";
import { DesktopNotifier } from "@/lib/tauri/notifier";
import { isTauri } from "@/lib/tauri/env";
import { useSettings } from "@/lib/data/hooks";
import { useMounted } from "@/hooks/use-mounted";
import { useBrowserSession } from "@/hooks/use-browser-session";
import { isGuestPath } from "@/lib/guest";
import { NAV_ITEMS } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";
import { CoachMarks } from "./coach-marks";
import { NavigationSpinner } from "./navigation-spinner";

const MAIN_ITEMS = NAV_ITEMS.filter((i) => i.href !== "/settings");
const SETTINGS_ITEM = NAV_ITEMS.find((i) => i.href === "/settings")!;
const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

// 사이드바 접힘 상태. 이 기기에만 저장한다. 서버 렌더는 펼친 상태로 그린다
const COLLAPSE_KEY = "agenda:sidebar-collapsed";
const COLLAPSE_EVENT = "agenda:sidebar-collapsed-change";
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}
function subscribeCollapsed(cb: () => void) {
  window.addEventListener(COLLAPSE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function setCollapsed(v: boolean) {
  try {
    localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
  } catch {
    // 저장이 막혀도 이번 화면에선 바뀌게 한다
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

function SideLink({ href, label, icon: Icon, active, collapsed = false }: { href: string; label: string; icon: ComponentType<{ className?: string }>; active: boolean; collapsed?: boolean }) {
  return (
    <Link
      href={href}
      data-tour={`nav-${href.slice(1)}`}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-lg text-sm transition-colors",
        collapsed ? "justify-center px-0" : "px-2.5",
        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="size-4 shrink-0" />
      {!collapsed && label}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const mounted = useMounted();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const session = useBrowserSession();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickAddOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 게스트(닉네임으로 들어온 사람)나 로그인 안 한 사람이 공유 링크·공유 일정을 볼 때는 메뉴 없이 그린다.
  // 게스트는 그 두 화면만 쓸 수 있어서 다른 메뉴는 눌러도 로그인으로 튕긴다. 세션을 확인하는 동안에도 메뉴를 그리지 않는다
  if (isSupabaseConfigured && isGuestPath(pathname) && (session === undefined || session === null || session.guest)) {
    return <GuestShell signedOut={session === null}>{children}</GuestShell>;
  }

  return (
    <div className="flex min-h-dvh">
      {/* 데스크톱: 왼쪽 사이드바. 접으면 아이콘만 남는 56px 줄 */}
      <aside
        className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar py-4 transition-[width] duration-200 ease-out md:flex motion-reduce:transition-none", collapsed ? "w-14 px-2" : "w-56 px-3")}
        aria-label="사이드바"
      >
        {collapsed ? (
          <div className="flex justify-center pb-6">
            <button type="button" onClick={() => setCollapsed(false)} aria-label="사이드바 펼치기" title="사이드바 펼치기" className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground">
              <PanelLeftOpen className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1 px-2 pb-6">
            <Link href="/today" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element -- 작은 SVG 아이콘이라 최적화가 필요 없다 */}
              <img src="/icon.svg" alt="" className="size-6" />
              나날
            </Link>
            <div className="flex items-center">
              <ThemeToggle />
              <button type="button" onClick={() => setCollapsed(true)} aria-label="사이드바 접기" title="사이드바 접기" className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground">
                <PanelLeftClose className="size-4" />
              </button>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          data-tour="quick-add"
          aria-label={collapsed ? "빠른 추가 (⌘K)" : undefined}
          title={collapsed ? "빠른 추가 (⌘K)" : undefined}
          className={cn(
            "mb-4 flex h-9 items-center gap-2 rounded-lg border bg-background text-sm text-muted-foreground shadow-xs transition-colors hover:text-foreground",
            collapsed ? "justify-center px-0" : "px-3",
          )}
        >
          <Plus className="size-4 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">빠른 추가</span>
              <kbd className="rounded border bg-muted px-1.5 font-mono text-[11px]">⌘K</kbd>
            </>
          )}
        </button>
        <nav className="flex flex-col gap-0.5" aria-label="주 메뉴">
          {MAIN_ITEMS.map((item) => (
            <SideLink key={item.href} {...item} collapsed={collapsed} active={isActive(pathname, item.href)} />
          ))}
        </nav>
        {/* 설정은 사람들이 흔히 찾는 왼쪽 아래에 둔다 (모바일 하단 탭에는 그대로) */}
        <div className="mt-auto flex flex-col gap-3">
          {!isSupabaseConfigured && !collapsed && (
            <div className="px-2">
              <DemoBadge />
            </div>
          )}
          <div className="flex flex-col gap-0.5">
            {/* 접었을 때는 테마 버튼을 아래로 */}
            {collapsed && (
              <div className="flex justify-center pb-1">
                <ThemeToggle />
              </div>
            )}
            {/* 데스크톱 앱 안에서는 숨긴다 (이미 앱). 서버 렌더와 맞추려고 마운트 뒤에 판단 */}
            {mounted && !isTauri() && <SideLink href="/downloads" label="앱 내려받기" icon={Download} collapsed={collapsed} active={pathname === "/downloads"} />}
            <SideLink href={SETTINGS_ITEM.href} label={SETTINGS_ITEM.label} icon={SETTINGS_ITEM.icon} collapsed={collapsed} active={isActive(pathname, SETTINGS_ITEM.href)} />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {!isSupabaseConfigured && (
          <div className="border-b bg-muted/50 px-4 py-1.5 text-center text-xs text-muted-foreground md:hidden">데모 모드 · 이 브라우저에만 저장돼요</div>
        )}
        <main className="flex min-h-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
      </div>

      {/* 모바일: 하단 탭 */}
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pb-safe backdrop-blur-md supports-[backdrop-filter]:bg-background/75 md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-md items-stretch">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                data-tour={`nav-${href.slice(1)}`}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-1 flex-col items-center justify-center gap-1 text-[11px]", active ? "text-foreground" : "text-muted-foreground")}
              >
                <Icon className={cn("size-[22px]", active && "stroke-[2.25]")} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* 모바일: 빠른 추가 버튼 (채팅 화면에서는 입력창이 있으니 숨긴다) */}
      {pathname !== "/chat" && (
        <button
          type="button"
          aria-label="빠른 추가"
          data-tour="quick-add"
          onClick={() => setQuickAddOpen(true)}
          className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 md:hidden"
        >
          <Plus className="size-5" />
        </button>
      )}

      {mounted && (
        <>
          <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
          <DesktopNotifier />
          <SettingsWarmup />
          <CoachMarks />
          <NavigationSpinner />
        </>
      )}
    </div>
  );
}

/** 게스트용 틀: 위에 이름·테마·가입만. 가입하면 내 캘린더도 쓸 수 있다 */
function GuestShell({ children, signedOut }: { children: ReactNode; signedOut: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center justify-between gap-2 border-b px-5 md:px-8">
        <Link href="/" className="text-[15px] font-semibold tracking-tight">
          나날
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            href={signedOut ? "/login" : "/signup"}
            className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {signedOut ? "로그인" : "가입하고 내 캘린더 쓰기"}
          </Link>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      <NavigationSpinner />
    </div>
  );
}

/** 앱을 열 때 설정을 한 번 읽는다. Supabase 모드에서는 이때 기본 설정 행이 생긴다 */
function SettingsWarmup() {
  useSettings();
  return null;
}

function DemoBadge() {
  return (
    <div className="rounded-lg border border-dashed px-3 py-2 text-xs leading-relaxed text-muted-foreground">
      <p className="font-medium text-foreground">데모 모드</p>
      <p>로그인 없이 이 브라우저에만 저장돼요. AI는 규칙 기반으로 답해요.</p>
    </div>
  );
}
