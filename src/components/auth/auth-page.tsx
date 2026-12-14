// 로그인·가입이 같이 쓰는 틀. 데스크톱은 왼쪽에 오늘 하루 미리 보기, 오른쪽에 폼.
import Link from "next/link";
import { LoginDayPreview } from "@/components/auth/login-day-preview";

export function AuthPage({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <aside className="hidden border-r bg-muted/40 md:block">
        <LoginDayPreview />
      </aside>

      <section className="flex flex-col px-6 py-8 md:px-12">
        <Link href="/" aria-label="Agenda 소개 페이지로" className="-m-1 flex items-center gap-2 self-start rounded-md p-1 transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {/* eslint-disable-next-line @next/next/no-img-element -- 작은 SVG 아이콘이라 최적화가 필요 없다 */}
          <img src="/icon.svg" alt="" className="size-6" />
          <span className="text-sm font-semibold tracking-tight">Agenda</span>
        </Link>

        <div className="login-motion mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>

        <div className="text-center text-sm text-muted-foreground">{footer}</div>
      </section>
    </main>
  );
}

/** 폼 아래 "계정이 없으면 가입하기" 같은 한 줄. next 를 그대로 넘겨 가입·로그인 뒤 같은 곳으로 간다 */
export function AuthSwitch({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <p>
      {text}{" "}
      <Link href={href} className="rounded-sm font-medium text-foreground underline underline-offset-4 hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        {label}
      </Link>
    </p>
  );
}
