import type { Metadata } from "next";
import { Suspense } from "react";
import { SharedEventScreen } from "@/components/shared-events/shared-event-screen";
import { ClientOnly } from "@/components/shell/client-only";

// id·코드는 요청 때만 알 수 있어 앱 셸(usePathname)까지 요청마다 그린다 (cacheComponents 의 fallback param)
export const instant = false;

export const metadata: Metadata = { title: "공유 일정" };

// id 는 브라우저에서 useParams 로 읽는다 (데이터는 사용자별이라 서버에서 미리 그리지 않는다)
export default function SharedEventPage() {
  return (
    <ClientOnly>
      <Suspense>
        <SharedEventScreen />
      </Suspense>
    </ClientOnly>
  );
}
