"use client";
// 브라우저 쪽 세션. 세션 쿠키는 HttpOnly 라 JS 가 못 읽으니, 짧은 access token 만 /auth/session 에서 받아 메모리에 둔다.
// refresh token 은 서버 쿠키에만 있다. 만료 60초 전부터는 다시 받아 온다 (서버가 갱신하고 새 쿠키를 쓴다).
import type { SessionResponse } from "@/app/auth/session/route";

export type BrowserSession = NonNullable<SessionResponse["session"]>;

const EARLY_REFRESH_S = 60;
let current: BrowserSession | null = null;
/** 한 번이라도 서버에 물어봤는지 (로그인 안 했으면 current 는 null 로 남는다) */
let known = false;
let inflight: Promise<BrowserSession | null> | null = null;

const fresh = (s: BrowserSession) => s.expiresAt - EARLY_REFRESH_S > Date.now() / 1000;

/** 지금 세션. 토큰이 곧 끝나거나 force 면 서버에 다시 묻는다. 로그인 안 했으면 null */
export async function getSession(force = false): Promise<BrowserSession | null> {
  if (!force && known && (current === null || fresh(current))) return current;
  inflight ??= fetch("/auth/session", { cache: "no-store", credentials: "same-origin" })
    .then(async (res) => (res.ok ? ((await res.json()) as SessionResponse).session : null))
    .catch(() => current) // 네트워크가 잠깐 끊겨도 아직 살아 있는 토큰은 계속 쓴다
    .then((s) => {
      current = s;
      known = true;
      return s;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** supabase-js 의 accessToken 옵션. null 이면 anon 키로 부른다 */
export async function getAccessToken(): Promise<string | null> {
  return (await getSession())?.accessToken ?? null;
}

/** 서버에서 로그아웃하고(쿠키 삭제) 메모리 토큰도 버린다 */
export async function signOut(): Promise<void> {
  await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => null);
  current = null;
  known = true;
}

/** 이메일·비밀번호 로그인. 성공하면 세션을 다시 받는다 */
export async function signInWithPassword(email: string, password: string): Promise<boolean> {
  const res = await fetch("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email, password }) });
  if (!res.ok) return false;
  await getSession(true);
  return true;
}
