import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinScreen } from "@/components/shared-events/join-screen";
import { ClientOnly } from "@/components/shell/client-only";

// id·코드는 요청 때만 알 수 있어 앱 셸(usePathname)까지 요청마다 그린다 (cacheComponents 의 fallback param)
export const instant = false;

export const metadata: Metadata = { title: "공유 일정 참가" };

// 공유 링크. 로그인 안 했으면 proxy 가 /login?next=/s/코드 로 보내고, 로그인하면 여기로 돌아와 참가한다
export default function JoinPage() {
  return (
    <ClientOnly>
      <Suspense>
        <JoinScreen />
      </Suspense>
    </ClientOnly>
  );
}
