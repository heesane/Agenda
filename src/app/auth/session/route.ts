// 브라우저가 Supabase 에 쓸 짧은 access token 을 받아 가는 곳. 세션 쿠키(HttpOnly)는 서버만 읽는다.
// refresh token 은 절대 내려보내지 않는다. 토큰이 곧 끝나면 getSession 이 갱신하고 새 쿠키를 쓴다.
import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { jsonResponse, isSameOrigin } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

export type SessionResponse = { session: { userId: string; email: string | null; accessToken: string; expiresAt: number; guest: boolean } | null };

export async function GET(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  if (!isSupabaseConfigured) return jsonResponse({ session: null } satisfies SessionResponse);
  const supabase = await getServerSupabase();
  // getClaims 로 서명을 확인한 뒤에만 토큰을 준다 (getSession 은 쿠키를 그대로 믿는다)
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return jsonResponse({ session: null } satisfies SessionResponse);
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  if (!s) return jsonResponse({ session: null } satisfies SessionResponse);
  return jsonResponse({
    session: { userId: s.user.id, email: s.user.email ?? null, accessToken: s.access_token, expiresAt: s.expires_at ?? Math.floor(Date.now() / 1000) + 300, guest: Boolean(s.user.is_anonymous) },
  } satisfies SessionResponse);
}
