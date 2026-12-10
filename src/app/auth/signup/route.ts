// 이메일·비밀번호 가입. 인증 메일의 링크(/auth/confirm)를 눌러야 세션이 생긴다.
import type { NextRequest } from "next/server";
import { jsonResponse, isSameOrigin, isCaptchaError, readCaptchaToken } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";
import { MIN_PASSWORD } from "@/lib/password";
import { safeNextPath } from "@/lib/safe-next";

export type SignupError = "bad_request" | "invalid_email" | "weak_password" | "already_registered" | "rate_limited" | "signup_disabled" | "captcha_failed" | "failed";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; next?: unknown; captchaToken?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 320 || password.length > 1024) return fail("bad_request", 400);
  if (password.length < MIN_PASSWORD) return fail("weak_password", 400);

  const origin = request.nextUrl.origin;
  const next = safeNextPath(typeof body?.next === "string" ? body.next : null);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}${next}`, captchaToken: readCaptchaToken(body) } });
  if (isCaptchaError(error)) return fail("captcha_failed", 400);
  if (error) return fromAuthError(error.code, error.status);

  // 이미 가입을 마친 이메일이면 Supabase 는 오류 없이 identities 가 빈 user 를 돌려주고 메일은 보내지 않는다
  if (data.user && data.user.identities?.length === 0) return fail("already_registered", 409);
  // 인증 메일을 끈 환경이면 바로 세션이 생긴다
  return jsonResponse({ ok: true, confirmed: Boolean(data.session) });
}

function fail(error: SignupError, status: number) {
  return jsonResponse({ error }, status);
}

function fromAuthError(code: string | undefined, status: number | undefined) {
  if (code === "weak_password") return fail("weak_password", 400);
  if (code === "email_address_invalid" || code === "validation_failed") return fail("invalid_email", 400);
  if (code === "user_already_exists" || code === "email_exists") return fail("already_registered", 409);
  if (code === "signup_disabled" || code === "email_provider_disabled") return fail("signup_disabled", 403);
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429) return fail("rate_limited", 429);
  return fail("failed", 500);
}
