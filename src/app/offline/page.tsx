import type { Metadata } from "next";

export const metadata: Metadata = { title: "연결 없음" };

/** 서비스 워커가 미리 저장해 두는 화면. 인터넷이 끊기면 이게 뜬다 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold">연결이 끊겼어요</h1>
      <p className="max-w-xs text-sm text-muted-foreground">Agenda 는 인터넷이 있어야 열려요. 연결되면 다시 시도해 주세요.</p>
      <a href="/today" className="mt-2 rounded-lg border px-4 py-2 text-sm">
        다시 시도
      </a>
    </main>
  );
}
