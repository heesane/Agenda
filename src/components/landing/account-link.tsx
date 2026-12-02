"use client";
// 소개·내려받기 페이지의 계정 버튼들. 모두 /today 로 가고(로그인 안 했으면 proxy 가 /login 으로), 문구만 바꾼다.
// 서버 렌더와 첫 화면은 "로그인", 브라우저에 세션이 있으면 "들어가기".
// 헤더(AccountLink)·히어로·끝 섹션(AccountCta)이 같은 상태를 봐서, 헤더에서 로그아웃하면 다른 버튼도 같이 바뀐다.
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { isSupabaseConfigured } from "@/lib/env";
import { getBrowserSupabase } from "@/lib/supabase/client";

// ── 세션 여부를 페이지 안 여러 버튼이 함께 본다 ──────────────────────────────
let signedIn = false;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function useSignedIn(): [boolean, () => Promise<void>] {
  const value = useSyncExternalStore(subscribe, () => signedIn, () => false);
  useEffect(() => {
    if (!isSupabaseConfigured || loaded) return;
    loaded = true;
    // getSession 은 쿠키만 읽는다 (네트워크 없음). 문구용이라 서명 검증까지는 필요 없다
    void getBrowserSupabase()
      .auth.getSession()
      .then(({ data }) => {
        signedIn = Boolean(data.session);
        emit();
      });
  }, []);
  const signOut = async () => {
    await getBrowserSupabase().auth.signOut();
    signedIn = false;
    emit();
  };
  return [value, signOut];
}

/** 헤더: 테마 버튼, (로그인했으면) 로그아웃, 로그인/들어가기 */
export function AccountLink({ className }: { className: string }) {
  const [on, signOut] = useSignedIn();
  return (
    <div className="flex items-center gap-1.5">
      <ThemeToggle />
      {on && (
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex min-h-10 items-center rounded-[10px] px-3 text-[14px] font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-ink)]"
        >
          로그아웃
        </button>
      )}
      <Link href="/today" className={className}>
        {on ? "들어가기" : "로그인"}
      </Link>
    </div>
  );
}

/**
 * 본문 속 큰 버튼과 옆(또는 위) 문장. 로그인 여부에 따라 둘 다 바꾼다.
 * signedOut/signedIn 에 문장을 넘기고, 버튼 문구는 헤더와 같게 "로그인"/"들어가기".
 */
export function AccountCta({ className, signedOut, signedIn: signedInText, layout = "inline" }: { className: string; signedOut: React.ReactNode; signedIn: React.ReactNode; layout?: "inline" | "closing" }) {
  const [on] = useSignedIn();
  const button = (
    <Link href="/today" className={className}>
      {on ? "들어가기" : "로그인"}
    </Link>
  );
  const text = on ? signedInText : signedOut;
  return layout === "inline" ? (
    <>
      {button}
      {text}
    </>
  ) : (
    <>
      {text}
      {button}
    </>
  );
}
