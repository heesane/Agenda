"use client";
// /s/[code]: 공유 링크로 들어오면 멤버로 추가하고(join_trip RPC) 그 공유 일정 화면으로 보낸다.
// 로그인 안 했으면 닉네임만 받아 게스트(익명 로그인)로 참가시킨다. 계정이 있으면 로그인으로 갈 수도 있다 (2026-12-09 Ted).
import { PageSpinner } from "@/components/ui/spinner";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBrowserSession } from "@/hooks/use-browser-session";
import { NICKNAME_MAX } from "@/lib/guest";
import { useRepo } from "@/lib/data/provider";
import { isSupabaseConfigured } from "@/lib/env";
import { signInAsGuest, type GuestResult } from "@/lib/supabase/session";
import { Captcha, CAPTCHA_ERROR_TEXT, type CaptchaHandle } from "@/components/auth/captcha";

const LINK_CLASS = "self-start text-sm font-medium underline underline-offset-4";

export function JoinScreen() {
  const { code } = useParams<{ code: string }>();
  const repo = useRepo();
  const router = useRouter();
  const qc = useQueryClient();
  const session = useBrowserSession();
  /** 방금 게스트로 들어왔다 (세션 훅은 처음 한 번만 읽으므로 따로 기억한다) */
  const [guestReady, setGuestReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinedId, setJoinedId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const started = useRef(false);

  const signedIn = Boolean(session) || guestReady || !isSupabaseConfigured;
  const isGuest = guestReady || Boolean(session?.guest);

  const join = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setTimeout(() => setSlow(true), 6_000);
    repo
      .joinTrip(code)
      .then((id) => {
        if (!id) return setError("열 수 없는 링크예요. 링크가 바뀌었을 수 있으니 보낸 사람에게 새 링크를 부탁해 주세요.");
        setJoinedId(id);
        // 목록 새로고침을 기다리지 않고 바로 넘어간다. 공유 일정 화면이 새 목록을 받을 때까지 기다려 준다
        void qc.invalidateQueries({ queryKey: ["snapshot"] });
        router.replace(`/shared/${id}`);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "참가하지 못했어요"));
  }, [code, repo, router, qc]);

  useEffect(() => {
    if (signedIn) join();
  }, [signedIn, join]);

  if (session === null && !guestReady && isSupabaseConfigured) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <PageHeader title="공유 일정에 참가하기" subtitle="같이 보는 사람들에게 보일 이름을 정해 주세요" />
        <div className="px-5 md:px-8">
          <GuestForm code={code} onReady={() => setGuestReady(true)} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <PageHeader title="공유 일정" />
      {!error && !slow && <PageSpinner label="공유 일정에 참가하는 중이에요" />}
      {!error && slow && (
        <div className="flex flex-col gap-3 px-5 md:px-8">
          <p className="text-sm text-muted-foreground">{joinedId ? "참가했어요. 화면이 안 넘어가면 아래를 눌러 주세요." : "생각보다 오래 걸리고 있어요."}</p>
          {joinedId ? (
            <Link href={`/shared/${joinedId}`} className={LINK_CLASS}>
              공유 일정 열기
            </Link>
          ) : (
            <button type="button" onClick={() => window.location.reload()} className={`${LINK_CLASS} cursor-pointer`}>
              다시 시도
            </button>
          )}
        </div>
      )}
      {error && (
        <div className="flex flex-col gap-4 px-5 md:px-8">
          <p role="alert" className="text-sm text-muted-foreground">
            {error}
          </p>
          {/* 게스트는 캘린더를 못 쓰니 소개 페이지로 */}
          <Link href={isGuest ? "/" : "/calendar"} className={LINK_CLASS}>
            {isGuest ? "처음 화면으로" : "캘린더로 가기"}
          </Link>
        </div>
      )}
    </div>
  );
}

const GUEST_ERRORS: Record<Exclude<GuestResult, { ok: true }>["error"], string> = {
  bad_request: `닉네임은 1~${NICKNAME_MAX}자로 적어 주세요.`,
  already_signed_in: "이미 로그인돼 있어요. 새로고침해 주세요.",
  guest_disabled: "지금은 로그인 없이 참가할 수 없어요. 로그인해 주세요.",
  rate_limited: "요청이 많아요. 잠시 뒤 다시 시도해 주세요.",
  captcha_failed: CAPTCHA_ERROR_TEXT,
  failed: "참가하지 못했어요. 다시 시도해 주세요.",
};

function GuestForm({ code, onReady }: { code: string; onReady: () => void }) {
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const captcha = useRef<CaptchaHandle>(null);
  const trimmed = nickname.trim();

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!trimmed) return;
          setBusy(true);
          setError(null);
          const result = await signInAsGuest(trimmed, await captcha.current?.getToken());
          captcha.current?.reset();
          if (result.ok) return onReady();
          setBusy(false);
          setError(GUEST_ERRORS[result.error]);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="nickname">닉네임</Label>
          <Input
            id="nickname"
            autoComplete="nickname"
            autoFocus
            required
            maxLength={NICKNAME_MAX}
            className="h-11"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            aria-describedby="nickname-hint"
          />
          <p id="nickname-hint" className="text-[13px] text-muted-foreground">
            로그인 없이 들어오면 이 브라우저에서만 이어서 볼 수 있어요.
          </p>
        </div>
        <Captcha ref={captcha} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={busy || !trimmed}>
          {busy && <Spinner decorative />}
          {busy ? "들어가는 중" : "닉네임으로 참가하기"}
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        계정이 있나요?{" "}
        <Link href={`/login?next=${encodeURIComponent(`/s/${code}`)}`} className="font-medium text-foreground underline underline-offset-4">
          로그인하고 참가하기
        </Link>
      </p>
    </div>
  );
}
