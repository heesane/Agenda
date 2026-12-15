import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { LoginForm, LoginSwitch } from "@/components/auth/login-form";
import { LoginGreeting } from "@/components/auth/login-greeting";

// 검색 결과에 나올 화면이 아니라 색인하지 않는다
export const metadata: Metadata = { title: "로그인", robots: { index: false } };

export default function LoginPage() {
  return (
    <AuthPage
      footer={
        <Suspense>
          <LoginSwitch />
        </Suspense>
      }
    >
      <LoginGreeting />
      <div className="mt-8 animate-in fade-in slide-in-from-bottom-2 fill-mode-both delay-200 duration-500">
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </AuthPage>
  );
}
