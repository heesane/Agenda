"use client";
// 재설정 메일의 링크로 들어온 뒤 새 비밀번호 정하기. 링크로 들어왔는지는 서버(page)가 recovery 쿠키로 먼저 본다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { UpdatePasswordError } from "@/app/auth/update-password/route";
import { NewPasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { MIN_PASSWORD } from "@/lib/password";
import { updatePassword } from "@/lib/supabase/session";

const ERROR_TEXT: Record<UpdatePasswordError, string> = {
  bad_request: "새 비밀번호를 넣어 주세요",
  expired: "링크가 만료됐어요. 비밀번호 찾기에서 링크를 다시 받아 주세요.",
  weak_password: `비밀번호는 ${MIN_PASSWORD}자 이상으로 정해 주세요`,
  same_password: "지금 쓰는 비밀번호와 달라야 해요",
  failed: "바꾸지 못했어요. 잠시 뒤에 다시 해 주세요",
};

export function ResetForm({ email }: { email: string | null }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UpdatePasswordError | null>(null);

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-tight">새 비밀번호</h1>
      {email && <p className="mt-1.5 text-sm break-all text-muted-foreground">{email}</p>}

      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (password.length < MIN_PASSWORD) return setError("weak_password");
          setBusy(true);
          const result = await updatePassword(password);
          if (!result.ok) {
            setBusy(false);
            return setError(result.error);
          }
          router.replace("/today");
          router.refresh();
        }}
      >
        <NewPasswordField label="새 비밀번호" value={password} onChange={setPassword} invalid={error === "weak_password" || error === "same_password"} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {ERROR_TEXT[error]}
            {error === "expired" && (
              <>
                {" "}
                <Link href="/forgot-password" className="font-medium underline underline-offset-4">
                  다시 받기
                </Link>
              </>
            )}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={busy}>
          {busy && <Spinner decorative />}
          {busy ? "바꾸는 중" : "비밀번호 바꾸기"}
        </Button>
      </form>
    </div>
  );
}
