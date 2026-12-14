// 가입 확인 메일 다시 보내기. 가입 직후 화면과, 확인 안 한 채 로그인하려 할 때 쓴다.
import type { NextRequest } from "next/server";
import { jsonResponse, isSameOrigin, isCaptchaError, readCaptchaToken } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { email?: unknown; next?: unknown; captchaToken?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || email.length > 320) return jsonResponse({ error: "bad_request" }, 400);
  const next = safeNextPath(typeof body?.next === "string" ? body.next : null);
  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${request.nextUrl.origin}${next}`, captchaToken: readCaptchaToken(body) } });
  if (isCaptchaError(error)) return jsonResponse({ error: "captcha_failed" }, 400);
  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) return jsonResponse({ error: "rate_limited" }, 429);
  if (error) return jsonResponse({ error: "failed" }, 500);
  return jsonResponse({ ok: true });
}
