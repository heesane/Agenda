// 로그아웃. 서버에서 세션을 끝내고 HttpOnly 세션 쿠키를 지운다.
// 탈퇴 직후에도 부른다: 계정이 이미 없어서 signOut 이 실패해도 쿠키는 지운다.
import type { NextRequest } from "next/server";
import { HARDENED_MARKER, isAuthCookie } from "@/lib/supabase/cookies";
import { jsonResponse, isSameOrigin } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const supabase = await getServerSupabase();
  await supabase.auth.signOut().catch(() => null);
  const res = jsonResponse({ ok: true });
  for (const c of request.cookies.getAll()) {
    if (isAuthCookie(c.name) || c.name === HARDENED_MARKER) res.cookies.delete(c.name);
  }
  return res;
}
