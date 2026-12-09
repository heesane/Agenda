import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { ForgotForm, ForgotSwitch } from "@/components/auth/forgot-form";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage footer={<ForgotSwitch />}>
      <Suspense>
        <ForgotForm />
      </Suspense>
    </AuthPage>
  );
}
