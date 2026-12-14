"use client";
import { useEffect, useState } from "react";
import { getSession, subscribeSession, type BrowserSession } from "@/lib/supabase/session";
import { isSupabaseConfigured } from "@/lib/env";

/** 지금 브라우저 세션. undefined: 아직 확인 중, null: 로그인 안 함. 데모 모드는 항상 null. 게스트로 들어오거나 로그아웃하면 따라 바뀐다 */
export function useBrowserSession(): BrowserSession | null | undefined {
  const [session, setSession] = useState<BrowserSession | null | undefined>(isSupabaseConfigured ? undefined : null);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    const unsubscribe = subscribeSession((s) => setSession(s));
    void getSession().then((s) => alive && setSession(s));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return session;
}
