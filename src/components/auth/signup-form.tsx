"use client";
// 이메일·비밀번호 가입. 보내면 폼 자리에 "메일함을 확인해 주세요"를 띄우고, 확인 링크를 누르면 /auth/confirm 이 로그인시킨다.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SignupError } from "@/app/auth/signup/route";
import { AuthSwitch } from "@/components/auth/auth-page";
import { DemoNote } from "@/components/auth/demo-note";
import { ResendButton } from "@/components/auth/resend-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/env";
import { MIN_PASSWORD } from "@/lib/password";
import { safeNextPath } from "@/lib/safe-next";
import { signUpWithPassword } from "@/lib/supabase/session";

const ERROR_TEXT: Record<SignupError, string> = {
  bad_request: "이메일과 비밀번호를 모두 넣어 주세요",
  invalid_email: "이메일 주소를 다시 확인해 주세요",
  weak_password: `비밀번호는 ${MIN_PASSWORD}자 이상으로 정해 주세요`,
  already_registered: "이미 가입한 이메일이에요.",
  rate_limited: "가입 메일을 너무 자주 보냈어요. 잠시 뒤에 다시 해 주세요",
  signup_disabled: "지금은 가입을 받지 않아요",
  failed: "가입하지 못했어요. 잠시 뒤에 다시 해 주세요",
};

export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<SignupError | null>(null);
  const [busy, setBusy] = useState(false);
  /** 확인 메일을 보낸 주소. 있으면 폼 대신 안내를 보여 준다 */
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (!isSupabaseConfigured) return <DemoNote />;

  const next = safeNextPath(params.get("next"));
  if (sentTo) return <CheckInbox email={sentTo} next={next} onRestart={() => setSentTo(null)} />;

  const loginHref = `/login${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div>
      <h1 className="text-[26px] font-semibold tracking-tight">Agenda 가입</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">이메일로 확인 링크를 보내요. 링크를 누르면 가입이 끝나요.</p>

      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (password.length < MIN_PASSWORD) return setError("weak_password");
          setBusy(true);
          const trimmed = email.trim();
          const result = await signUpWithPassword(trimmed, password, next);
          setBusy(false);
          if (!result.ok) return setError(result.error);
          if (result.confirmed) {
            router.replace(next);
            router.refresh();
            return;
          }
          setPassword("");
          setSentTo(trimmed);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">이메일</Label>
          <Input id="email" type="email" autoComplete="email" required className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">비밀번호</Label>
            <button
              type="button"
              aria-controls="password"
              onClick={() => setShowPassword((v) => !v)}
              className="-my-2 -mr-2 inline-flex min-h-11 cursor-pointer items-center rounded-md px-2 text-[13px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {showPassword ? "숨기기" : "보기"}
            </button>
          </div>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD}
            aria-describedby="password-hint"
            aria-invalid={error === "weak_password" || undefined}
            className="h-11"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id="password-hint" className="text-[13px] text-muted-foreground">
            {MIN_PASSWORD}자 이상
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {ERROR_TEXT[error]}
            {error === "already_registered" && (
              <>
                {" "}
                <Link href={loginHref} className="font-medium underline underline-offset-4">
                  로그인하기
                </Link>
              </>
            )}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={busy}>
          {busy ? "가입하는 중" : "가입하기"}
        </Button>
      </form>
    </div>
  );
}

/** 확인 메일을 보낸 뒤. 화면이 통째로 바뀌니 제목으로 포커스를 옮겨 스크린 리더가 바로 읽게 한다 */
function CheckInbox({ email, next, onRestart }: { email: string; next: string; onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div>
      <h1 ref={heading} tabIndex={-1} className="text-[26px] font-semibold tracking-tight outline-none">
        메일함을 확인해 주세요
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed">
        <span className="font-medium break-all">{email}</span>로 확인 링크를 보냈어요. 링크를 누르면 가입이 끝나고 바로 로그인돼요.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">메일이 안 보이면 스팸함도 봐 주세요. 휴대폰에서 열어도 돼요.</p>
      <div className="mt-8 flex flex-col gap-3">
        <ResendButton email={email} next={next} />
        <Button type="button" variant="ghost" className="h-11" onClick={onRestart}>
          다른 이메일로 가입
        </Button>
      </div>
    </div>
  );
}

/** 가입 화면 아래: 로그인으로 가는 링크. next 를 이어 준다 */
export function SignupSwitch() {
  const params = useSearchParams();
  const next = params.get("next");
  if (!isSupabaseConfigured) return null;
  return <AuthSwitch text="이미 계정이 있나요?" href={next ? `/login?next=${encodeURIComponent(safeNextPath(next))}` : "/login"} label="로그인" />;
}
