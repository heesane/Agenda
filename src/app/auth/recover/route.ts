// 비밀번호 재설정 메일 보내기. 가입 안 한 이메일이어도 똑같이 ok 를 돌려준다 (가입 여부를 알려 주지 않는다).
import type { NextRequest } from "next/server";
import { jsonResponse, isSameOrigin } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || email.length > 320) return jsonResponse({ error: "bad_request" }, 400);
  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${request.nextUrl.origin}/reset-password` });
  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) return jsonResponse({ error: "rate_limited" }, 429);
  if (error && error.code !== "user_not_found") return jsonResponse({ error: "failed" }, 500);
  return jsonResponse({ ok: true });
}
