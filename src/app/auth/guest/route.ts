// 로그인 없이 공유 일정에 들어오는 게스트. Supabase 익명 로그인으로 세션을 만들고(HttpOnly 쿠키), 닉네임은
// user_metadata.name 에 둔다. join_trip 이 member_display_name() 으로 이 이름을 멤버 이름으로 쓴다.
// 게스트는 공유 링크·공유 일정 화면만 쓴다 (proxy 가 나머지 화면을 로그인으로 돌린다).
import type { NextRequest } from "next/server";
import { jsonResponse, isSameOrigin, isCaptchaError, readCaptchaToken } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";
import { NICKNAME_MAX } from "@/lib/guest";

export type GuestError = "bad_request" | "already_signed_in" | "guest_disabled" | "rate_limited" | "captcha_failed" | "failed";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { nickname?: unknown; captchaToken?: unknown } | null;
  const nickname = typeof body?.nickname === "string" ? body.nickname.trim().replace(/\s+/g, " ") : "";
  if (!nickname || [...nickname].length > NICKNAME_MAX) return fail("bad_request", 400);

  const supabase = await getServerSupabase();
  // 이미 로그인(게스트 포함)했으면 새 익명 계정을 만들지 않는다
  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims) return fail("already_signed_in", 409);

  const { error } = await supabase.auth.signInAnonymously({ options: { data: { name: nickname }, captchaToken: readCaptchaToken(body) } });
  if (isCaptchaError(error)) return fail("captcha_failed", 400);
  if (error?.code === "anonymous_provider_disabled") return fail("guest_disabled", 403);
  if (error?.code === "over_request_rate_limit" || error?.status === 429) return fail("rate_limited", 429);
  if (error) return fail("failed", 500);
  return jsonResponse({ ok: true });
}

function fail(error: GuestError, status: number) {
  return jsonResponse({ error }, status);
}
