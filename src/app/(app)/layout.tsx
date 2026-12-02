import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ContentSkeleton } from "@/components/shell/client-only";

// AppShell 은 usePathname 을 쓴다. /shared/[id]·/s/[code] 처럼 빌드 때 모르는 param 이 있는 경로에선
// usePathname 이 프리렌더 중에 멈추므로 Suspense 로 감싼다. 정적 경로는 그대로 프리렌더된다
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
