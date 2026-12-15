// Supabase 세션 쿠키 옵션. 서버(proxy·Route Handler)만 쿠키를 쓰고, 모두 HttpOnly 로 둔다.
// 브라우저 JS 는 세션(특히 refresh token)을 읽지 못하고, 짧게 사는 access token 만 /auth/session 에서 받아 메모리에 둔다.
// (2026-12-02, HISTORY.md "세션 쿠키 HttpOnly")
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 400; // @supabase/ssr 기본값과 같다

/** 예전(브라우저가 쓰던, HttpOnly 아닌) 세션 쿠키를 한 번 HttpOnly 로 다시 쓴 뒤 남기는 표시 */
export const HARDENED_MARKER = "agenda-auth-httponly";

export function authCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };
}

/** @supabase/ssr 가 쓰는 세션 쿠키 이름 (sb-<ref>-auth-token, 길면 .0 .1 로 나뉜다) */
export const isAuthCookie = (name: string) => name.startsWith("sb-") && name.includes("-auth-token");
