"use client";
// 소개·내려받기 페이지 헤더 버튼. 둘 다 /today 로 가고(로그인 안 했으면 proxy 가 /login 으로), 문구만 바꾼다.
// 서버 렌더와 첫 화면은 "로그인", 브라우저에 세션이 있으면 "들어가기"와 그 왼쪽에 "로그아웃".
// 맨 왼쪽에는 앱 사이드바와 같은 테마 버튼(시스템 → 밝게 → 어둡게).
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { isSupabaseConfigured } from "@/lib/env";
import { getBrowserSupabase } from "@/lib/supabase/client";

export function AccountLink({ className }: { className: string }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    // getSession 은 쿠키만 읽는다 (네트워크 없음). 문구용이라 서명 검증까지는 필요 없다
    void getBrowserSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (alive) setSignedIn(Boolean(data.session));
      });
    return () => {
      alive = false;
    };
  }, []);
  const signOut = async () => {
    await getBrowserSupabase().auth.signOut();
    setSignedIn(false);
  };
  return (
    <div className="flex items-center gap-1.5">
      <ThemeToggle />
      {signedIn && (
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex min-h-10 items-center rounded-[10px] px-3 text-[14px] font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-ink)]"
        >
          로그아웃
        </button>
      )}
      <Link href="/today" className={className}>
        {signedIn ? "들어가기" : "로그인"}
      </Link>
    </div>
  );
}
