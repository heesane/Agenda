"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Download, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/env";
import { QuickAddDialog } from "@/components/items/quick-add-dialog";
import { DesktopNotifier } from "@/lib/tauri/notifier";
import { isTauri } from "@/lib/tauri/env";
import { useSettings } from "@/lib/data/hooks";
import { useMounted } from "@/hooks/use-mounted";
import { NAV_ITEMS } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

const MAIN_ITEMS = NAV_ITEMS.filter((i) => i.href !== "/settings");
const SETTINGS_ITEM = NAV_ITEMS.find((i) => i.href === "/settings")!;
const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

function SideLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="size-4" />
      {label}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const mounted = useMounted();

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

  return (
    <div className="flex min-h-dvh">
      {/* 데스크톱: 왼쪽 사이드바 */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-sidebar px-3 py-4 md:flex">
        <div className="flex items-center justify-between px-2 pb-6">
          <Link href="/today" className="text-[15px] font-semibold tracking-tight">
            Agenda
          </Link>
          <ThemeToggle />
        </div>
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="mb-4 flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:text-foreground"
        >
          <Plus className="size-4" />
          <span className="flex-1 text-left">빠른 추가</span>
          <kbd className="rounded border bg-muted px-1.5 font-mono text-[11px]">⌘K</kbd>
        </button>
        <nav className="flex flex-col gap-0.5" aria-label="주 메뉴">
          {MAIN_ITEMS.map((item) => (
            <SideLink key={item.href} {...item} active={isActive(pathname, item.href)} />
          ))}
        </nav>
        {/* 설정은 사람들이 흔히 찾는 왼쪽 아래에 둔다 (모바일 하단 탭에는 그대로) */}
        <div className="mt-auto flex flex-col gap-3">
          {!isSupabaseConfigured && (
            <div className="px-2">
              <DemoBadge />
            </div>
          )}
          <div className="flex flex-col gap-0.5">
            {/* 데스크톱 앱 안에서는 숨긴다 (이미 앱). 서버 렌더와 맞추려고 마운트 뒤에 판단 */}
            {mounted && !isTauri() && <SideLink href="/downloads" label="앱 내려받기" icon={Download} active={pathname === "/downloads"} />}
            <SideLink href={SETTINGS_ITEM.href} label={SETTINGS_ITEM.label} icon={SETTINGS_ITEM.icon} active={isActive(pathname, SETTINGS_ITEM.href)} />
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
        </>
      )}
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
      <p>Supabase 를 연결하기 전까지 이 브라우저에만 저장돼요. AI 는 규칙 기반으로 답해요.</p>
    </div>
  );
}
