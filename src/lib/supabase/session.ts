"use client";
// 브라우저 쪽 세션. 세션 쿠키는 HttpOnly 라 JS 가 못 읽으니, 짧은 access token 만 /auth/session 에서 받아 메모리에 둔다.
// refresh token 은 서버 쿠키에만 있다. 만료 60초 전부터는 다시 받아 온다 (서버가 갱신하고 새 쿠키를 쓴다).
import type { SessionResponse } from "@/app/auth/session/route";
import type { SignupError } from "@/app/auth/signup/route";
import type { UpdatePasswordError } from "@/app/auth/update-password/route";
import type { GuestError } from "@/app/auth/guest/route";

export type BrowserSession = NonNullable<SessionResponse["session"]>;

const EARLY_REFRESH_S = 60;
let current: BrowserSession | null = null;
/** 한 번이라도 서버에 물어봤는지 (로그인 안 했으면 current 는 null 로 남는다) */
let known = false;
let inflight: Promise<BrowserSession | null> | null = null;

/** 세션이 바뀌면(로그인·게스트 참가·로그아웃) 화면에 알린다 */
const listeners = new Set<(s: BrowserSession | null) => void>();
export function subscribeSession(cb: (s: BrowserSession | null) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function setCurrent(s: BrowserSession | null) {
  const changed = s?.userId !== current?.userId || s?.guest !== current?.guest;
  current = s;
  known = true;
  if (changed) for (const cb of listeners) cb(s);
}

const fresh = (s: BrowserSession) => s.expiresAt - EARLY_REFRESH_S > Date.now() / 1000;

/** 지금 세션. 토큰이 곧 끝나거나 force 면 서버에 다시 묻는다. 로그인 안 했으면 null */
export async function getSession(force = false): Promise<BrowserSession | null> {
  if (!force && known && (current === null || fresh(current))) return current;
  inflight ??= fetch("/auth/session", { cache: "no-store", credentials: "same-origin" })
    .then(async (res) => (res.ok ? ((await res.json()) as SessionResponse).session : null))
    .catch(() => current) // 네트워크가 잠깐 끊겨도 아직 살아 있는 토큰은 계속 쓴다
    .then((s) => {
      setCurrent(s);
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
  setCurrent(null);
}

export type SignInResult = "ok" | "invalid" | "unconfirmed" | "captcha";

/** 이메일·비밀번호 로그인. 성공하면 세션을 다시 받는다 */
export async function signInWithPassword(email: string, password: string, captchaToken?: string): Promise<SignInResult> {
  const res = await fetch("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email, password, captchaToken }) });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error === "captcha_failed") return "captcha";
    return body?.error === "email_not_confirmed" ? "unconfirmed" : "invalid";
  }
  await getSession(true);
  return "ok";
}

export type SignupResult = { ok: true; confirmed: boolean } | { ok: false; error: SignupError };

/** 가입. 인증 메일을 쓰는 환경이면 confirmed 가 false 이고, 메일의 링크를 눌러야 로그인된다 */
export async function signUpWithPassword(email: string, password: string, next: string, captchaToken?: string): Promise<SignupResult> {
  const res = await fetch("/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email, password, next, captchaToken }) }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as { confirmed?: boolean; error?: SignupError } | null;
  if (!res?.ok) return { ok: false, error: body?.error ?? "failed" };
  if (body?.confirmed) await getSession(true);
  return { ok: true, confirmed: Boolean(body?.confirmed) };
}

export type MailResult = "ok" | "rate_limited" | "captcha" | "failed";

async function mailResult(res: Response | null): Promise<MailResult> {
  if (res?.ok) return "ok";
  if (res?.status === 429) return "rate_limited";
  const body = (await res?.json().catch(() => null)) as { error?: string } | null;
  return body?.error === "captcha_failed" ? "captcha" : "failed";
}

/** 가입 확인 메일 다시 보내기 */
export async function resendConfirmation(email: string, next: string, captchaToken?: string): Promise<MailResult> {
  const res = await fetch("/auth/resend", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email, next, captchaToken }) }).catch(() => null);
  return mailResult(res);
}

/** 비밀번호 재설정 메일 보내기. 가입 안 한 이메일이어도 "ok" 다 (서버가 가입 여부를 알려 주지 않는다) */
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<MailResult> {
  const res = await fetch("/auth/recover", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email, captchaToken }) }).catch(() => null);
  return mailResult(res);
}

/** 재설정 메일의 링크로 들어온 뒤 새 비밀번호 정하기 */
export async function updatePassword(password: string): Promise<{ ok: true } | { ok: false; error: UpdatePasswordError }> {
  const res = await fetch("/auth/update-password", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ password }) }).catch(() => null);
  if (res?.ok) {
    await getSession(true);
    return { ok: true };
  }
  const body = (await res?.json().catch(() => null)) as { error?: UpdatePasswordError } | null;
  return { ok: false, error: body?.error ?? "failed" };
}

export type GuestResult = { ok: true } | { ok: false; error: GuestError };

/** 로그인 없이 닉네임으로 게스트 세션 만들기 (공유 링크 참가용) */
export async function signInAsGuest(nickname: string, captchaToken?: string): Promise<GuestResult> {
  const res = await fetch("/auth/guest", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ nickname, captchaToken }) }).catch(() => null);
  if (res?.ok) {
    await getSession(true);
    return { ok: true };
  }
  const body = (await res?.json().catch(() => null)) as { error?: GuestError } | null;
  return { ok: false, error: body?.error ?? "failed" };
}
