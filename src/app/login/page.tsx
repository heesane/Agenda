import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginDayPreview } from "@/components/auth/login-day-preview";
import { LoginForm } from "@/components/auth/login-form";
import { LoginGreeting } from "@/components/auth/login-greeting";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage() {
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

        <div className="login-motion mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <LoginGreeting />
          <div className="mt-8 animate-in fade-in slide-in-from-bottom-2 fill-mode-both delay-200 duration-500">
            <Suspense>
              <LoginForm />
            </Suspense>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">초대받은 계정으로 로그인해요.</p>
      </section>
    </main>
  );
}
