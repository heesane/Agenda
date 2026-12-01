"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/env";
import { getBrowserSupabase } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(params.get("error") ? "로그인에 실패했어요" : null);
  const [busy, setBusy] = useState(false);

  if (!isSupabaseConfigured) {
    return (
      <div className="rounded-xl border border-dashed p-4 text-sm">
        <p className="font-medium">데모 모드예요</p>
        <p className="mt-1 text-muted-foreground">Supabase 환경 변수가 없어서 로그인 없이 이 브라우저에 저장해요.</p>
        <Link href="/today" className="mt-3 inline-block underline underline-offset-4">
          앱 열기
        </Link>
      </div>
    );
  }

  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/today";

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const { error: err } = await getBrowserSupabase().auth.signInWithPassword({ email: email.trim(), password });
        setBusy(false);
        if (err) return setError("이메일이나 비밀번호가 맞지 않아요");
        router.replace(safeNext);
        router.refresh();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">이메일</Label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">비밀번호</Label>
        <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "확인 중" : "로그인"}
      </Button>
    </form>
  );
}
