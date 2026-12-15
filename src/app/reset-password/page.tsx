import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPage, AuthSwitch } from "@/components/auth/auth-page";
import { ResetForm } from "@/components/auth/reset-form";
import { recoveryUserId } from "@/lib/supabase/recovery";
import { getServerSupabase } from "@/lib/supabase/server";

// 검색 결과에 나올 화면이 아니라 색인하지 않는다
export const metadata: Metadata = { title: "새 비밀번호", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <AuthPage footer={<AuthSwitch text="비밀번호가 생각났나요?" href="/login" label="로그인" />}>
      <Suspense>
        <ResetGate />
      </Suspense>
    </AuthPage>
  );
}

// 재설정 메일의 링크(/auth/confirm)로 막 들어온 사람만 폼을 본다. 아니면 링크를 다시 받으라고 안내한다.
// 요청마다 쿠키를 읽어야 해서 Suspense 안에서 connection() 뒤에 확인한다 (Cache Components 프리렌더 밖으로).
async function ResetGate() {
  await connection();
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const allowed = Boolean(claims?.sub) && claims?.sub === (await recoveryUserId());

  if (allowed) return <ResetForm email={typeof claims?.email === "string" ? claims.email : null} />;
  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-tight">링크가 만료됐어요</h1>
      <p className="mt-3 text-[15px] leading-relaxed">재설정 링크는 한 번만, 받은 뒤 잠깐 동안만 쓸 수 있어요. 링크를 다시 받아 주세요.</p>
      <Link
        href="/forgot-password"
        className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        링크 다시 받기
      </Link>
    </div>
  );
}
