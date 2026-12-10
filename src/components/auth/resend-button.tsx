"use client";
// 가입 확인 메일 다시 보내기. 보낸 뒤 60초는 다시 못 누르게 막는다 (Supabase 도 짧은 간격의 재전송을 거절한다).
import { useEffect, useRef, useState } from "react";
import { Captcha, CAPTCHA_ERROR_TEXT, type CaptchaHandle } from "@/components/auth/captcha";
import { Button } from "@/components/ui/button";
import { resendConfirmation } from "@/lib/supabase/session";

const COOLDOWN_S = 60;

export function ResendButton({ email, next }: { email: string; next: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "rate_limited" | "captcha" | "failed">("idle");
  const [wait, setWait] = useState(0);
  const captcha = useRef<CaptchaHandle>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const message = {
    idle: null,
    sending: null,
    sent: "확인 메일을 다시 보냈어요.",
    rate_limited: "메일을 너무 자주 보냈어요. 잠시 뒤에 다시 눌러 주세요.",
    captcha: CAPTCHA_ERROR_TEXT,
    failed: "메일을 보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.",
  }[state];

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={state === "sending" || wait > 0}
        onClick={async () => {
          setState("sending");
          const result = await resendConfirmation(email, next, await captcha.current?.getToken());
          captcha.current?.reset();
          setState(result === "ok" ? "sent" : result);
          if (result === "ok" || result === "rate_limited") setWait(COOLDOWN_S);
        }}
      >
        {state === "sending" ? "보내는 중" : wait > 0 ? <span className="tabular">{wait}초 뒤에 다시 보낼 수 있어요</span> : "확인 메일 다시 보내기"}
      </Button>
      <Captcha ref={captcha} />
      <p aria-live="polite" className={state === "sent" ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
        {message}
      </p>
    </div>
  );
}
