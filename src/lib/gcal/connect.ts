"use client";
// Google Calendar 연결. 실제 읽기는 서버(gcal-sync 함수)가 5분마다 하고, 여기서는 연결만 시작한다.
// NEXT_PUBLIC_GOOGLE_CALENDAR=1 이고 Supabase 를 쓸 때만 켜진다. 아니면 데모용 가짜 데이터.
import { isSupabaseConfigured } from "../env";
import { canUseSystemBrowser, openInSystemBrowser } from "../tauri/external";

export { GOOGLE_SCOPE } from "./scope";
export const isGoogleCalendarEnabled = isSupabaseConfigured && process.env.NEXT_PUBLIC_GOOGLE_CALENDAR === "1";

/** "browser": 데스크톱 앱이 기본 브라우저를 열었다 (끝나면 agenda:// 로 앱에 돌아온다). "redirect": 이 창이 Google 로 넘어간다 */
export type ConnectResult = "browser" | "redirect";

/**
 * Google 계정을 연결하고 Calendar 읽기 권한을 받는다. 돌아오면 /auth/callback 이 refresh token 을 서버에 맡긴다.
 * 세션이 HttpOnly 쿠키라 OAuth 시작(linkIdentity·signInWithOAuth)은 서버 /auth/google 이 하고 주소만 돌려준다.
 * 데스크톱 앱(v0.0.4+)에서는 앱 창 대신 사용자 기본 브라우저로 연다. 저장된 Google 로그인을 그대로 쓰고,
 * Google 이 앱 안 웹뷰 로그인을 막는 경우도 피한다. PKCE 의 code_verifier 는 이 앱 창 쿠키에 남으므로
 * 브라우저가 받은 code 는 앱으로 돌아와야만(/auth/callback?desktop=1 → agenda://) 세션으로 바뀐다.
 */
export async function connectGoogle(): Promise<ConnectResult> {
  const desktop = await canUseSystemBrowser();
  const res = await fetch("/auth/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ desktop }) });
  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !data?.url) throw new Error("Google 연결을 시작하지 못했어요");
  if (!desktop) {
    location.assign(data.url);
    return "redirect";
  }
  if (!(await openInSystemBrowser(data.url))) throw new Error("브라우저를 열지 못했어요");
  return "browser";
}
