import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { ForgotForm, ForgotSwitch } from "@/components/auth/forgot-form";

// 검색 결과에 나올 화면이 아니라 색인하지 않는다
export const metadata: Metadata = { title: "비밀번호 찾기", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthPage footer={<ForgotSwitch />}>
      <Suspense>
        <ForgotForm />
      </Suspense>
    </AuthPage>
  );
}
