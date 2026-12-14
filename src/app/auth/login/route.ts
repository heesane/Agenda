// 이메일·비밀번호 로그인. 세션은 서버가 HttpOnly 쿠키로 쓴다 (브라우저 JS 는 세션을 못 본다).
import type { NextRequest } from "next/server";
import { jsonResponse, isSameOrigin, isCaptchaError, readCaptchaToken } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; captchaToken?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 320 || password.length > 1024) return jsonResponse({ error: "bad_request" }, 400);
  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: readCaptchaToken(body) } });
  if (isCaptchaError(error)) return jsonResponse({ error: "captcha_failed" }, 400);
  // 가입은 했는데 인증 메일의 링크를 아직 안 눌렀다. 화면이 메일 다시 보내기를 보여 준다
  if (error?.code === "email_not_confirmed") return jsonResponse({ error: "email_not_confirmed" }, 403);
  if (error) return jsonResponse({ error: "invalid_credentials" }, 401);
  return jsonResponse({ ok: true });
}
