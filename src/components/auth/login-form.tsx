"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Captcha, CAPTCHA_ERROR_TEXT, type CaptchaHandle } from "@/components/auth/captcha";
import { AuthSwitch } from "@/components/auth/auth-page";
import { DemoNote } from "@/components/auth/demo-note";
import { ResendButton } from "@/components/auth/resend-button";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-next";
import { signInWithPassword } from "@/lib/supabase/session";

/** /login?error= 로 돌아왔을 때의 문구. confirm 은 가입 확인 링크가 만료됐거나 이미 쓴 경우 */
function initialError(code: string | null) {
  if (!code) return null;
  if (code === "confirm") return "확인 링크가 만료됐거나 이미 쓴 링크예요. 로그인해 보고, 안 되면 확인 메일을 다시 받아 주세요.";
  return "로그인에 실패했어요";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError(params.get("error")));
  /** 확인 메일의 링크를 아직 안 누른 이메일. 있으면 다시 보내기 버튼을 보여 준다 */
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const captcha = useRef<CaptchaHandle>(null);

  if (!isSupabaseConfigured) return <DemoNote />;

  const next = safeNextPath(params.get("next"));
  // 공유 링크(/s/코드)로 왔으면 로그인하거나 가입하면 그 일정으로 간다고 알려 준다
  const fromShare = next.startsWith("/s/");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setUnconfirmed(null);
        const trimmed = email.trim();
        const result = await signInWithPassword(trimmed, password, await captcha.current?.getToken());
        captcha.current?.reset();
        // 성공하면 다음 화면이 뜰 때까지 버튼을 "들어가는 중"으로 둔다 (먼저 풀리면 실패한 것처럼 보인다)
        if (result !== "ok") setBusy(false);
        if (result === "unconfirmed") {
          setUnconfirmed(trimmed);
          return setError("가입 확인 메일의 링크를 아직 누르지 않았어요. 메일함을 확인해 주세요.");
        }
        if (result === "captcha") return setError(CAPTCHA_ERROR_TEXT);
        if (result === "invalid") return setError("이메일이나 비밀번호가 맞지 않아요");
        router.replace(next);
        router.refresh();
      }}
    >
      {fromShare && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          공유 일정에 들어가려면 로그인해 주세요. 계정이 없으면 아래에서 가입하면 확인 뒤 이 일정으로 바로 와요.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">이메일</Label>
        <Input id="email" type="email" autoComplete="email" required className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">비밀번호</Label>
          <Link
            href="/forgot-password"
            className="-my-2 -mr-2 inline-flex min-h-11 items-center rounded-md px-2 text-[13px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            비밀번호를 잊었어요
          </Link>
        </div>
        <Input id="password" type="password" autoComplete="current-password" required className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <Captcha ref={captcha} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-11" disabled={busy}>
        {busy && <Spinner decorative />}
        {busy ? "로그인하는 중" : "로그인"}
      </Button>
      {unconfirmed && <ResendButton email={unconfirmed} next={next} />}
    </form>
  );
}

/** 로그인 화면 아래: 가입으로 가는 링크. next 를 이어 준다 */
export function LoginSwitch() {
  const params = useSearchParams();
  const next = params.get("next");
  if (!isSupabaseConfigured) return null;
  return <AuthSwitch text="계정이 없나요?" href={next ? `/signup?next=${encodeURIComponent(safeNextPath(next))}` : "/signup"} label="가입하기" />;
}
