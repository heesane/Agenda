import "server-only";
// /auth/* Route Handler 공통. 세션 쿠키를 건드리는 요청은 같은 사이트에서 온 것만 받는다 (CSRF).
// SameSite=Lax 쿠키라 다른 사이트의 POST 에는 원래 세션이 안 실리지만, 로그인처럼 세션 없이도 의미 있는 요청까지 막는다.
import { NextResponse, type NextRequest } from "next/server";

export const noStore = { "Cache-Control": "no-store" };

export function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

/** Origin 이 없거나(같은 출처 GET 등) 이 서버와 같을 때만 true. Sec-Fetch-Site 가 cross-site 면 거절 */
export function isSameOrigin(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === request.nextUrl.origin;
}

/** 요청 본문의 Turnstile 토큰. Supabase 가 캡차를 켜 두면 이 토큰을 같이 넘겨야 로그인·가입이 된다 */
export function readCaptchaToken(body: { captchaToken?: unknown } | null): string | undefined {
  const t = body?.captchaToken;
  return typeof t === "string" && t.length > 0 && t.length <= 4096 ? t : undefined;
}

/** Supabase 가 캡차 확인에 실패했다고 했나 */
export function isCaptchaError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "captcha_failed" || /captcha/i.test(error.message ?? "");
}
