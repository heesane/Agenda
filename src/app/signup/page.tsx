import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { SignupForm, SignupSwitch } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "가입" };

export default function SignupPage() {
  return (
    <AuthPage
      footer={
        <Suspense>
          <SignupSwitch />
        </Suspense>
      }
    >
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthPage>
  );
}
