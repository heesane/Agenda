"use client";
// 비밀번호 찾기: 이메일을 받으면 재설정 링크를 보낸다. 가입 여부는 알려 주지 않으니 안내도 "있으면 보냈다"로 쓴다.
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Captcha, CAPTCHA_ERROR_TEXT, type CaptchaHandle } from "@/components/auth/captcha";
import { AuthSwitch } from "@/components/auth/auth-page";
import { DemoNote } from "@/components/auth/demo-note";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/env";
import { requestPasswordReset } from "@/lib/supabase/session";

export function ForgotForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") === "expired" ? "링크가 만료됐거나 이미 쓴 링크예요. 다시 받아 주세요." : null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captcha = useRef<CaptchaHandle>(null);

  if (!isSupabaseConfigured) return <DemoNote />;
  if (sentTo) return <Sent email={sentTo} onRestart={() => setSentTo(null)} />;

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-tight">비밀번호 찾기</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">가입한 이메일로 비밀번호를 다시 정하는 링크를 보내요.</p>

      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setBusy(true);
          const trimmed = email.trim();
          const result = await requestPasswordReset(trimmed, await captcha.current?.getToken());
          captcha.current?.reset();
          setBusy(false);
          if (result === "rate_limited") return setError("메일을 너무 자주 보냈어요. 잠시 뒤에 다시 해 주세요");
          if (result === "captcha") return setError(CAPTCHA_ERROR_TEXT);
          if (result === "failed") return setError("메일을 보내지 못했어요. 잠시 뒤에 다시 해 주세요");
          setSentTo(trimmed);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">이메일</Label>
          <Input id="email" type="email" autoComplete="email" required className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Captcha ref={captcha} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={busy}>
          {busy && <Spinner decorative />}
          {busy ? "보내는 중" : "링크 받기"}
        </Button>
      </form>
    </div>
  );
}

function Sent({ email, onRestart }: { email: string; onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div>
      <h1 ref={heading} tabIndex={-1} className="text-[26px] font-semibold tracking-tight outline-none">
        메일함을 확인해 주세요
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed">
        <span className="font-medium break-all">{email}</span>로 가입한 계정이 있으면 링크를 보냈어요. 링크를 눌러 새 비밀번호를 정해 주세요.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">메일이 안 보이면 스팸함도 봐 주세요.</p>
      <Button type="button" variant="outline" className="mt-8 h-11 w-full" onClick={onRestart}>
        다른 이메일로 받기
      </Button>
    </div>
  );
}

export function ForgotSwitch() {
  if (!isSupabaseConfigured) return null;
  return <AuthSwitch text="비밀번호가 생각났나요?" href="/login" label="로그인" />;
}
