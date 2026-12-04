// Google Calendar 연결 시작. 세션이 서버(HttpOnly 쿠키)에만 있어서 linkIdentity·signInWithOAuth 도 서버에서 부른다.
// PKCE code_verifier 도 이 응답의 HttpOnly 쿠키로 남고, 돌아오면 /auth/callback 이 서버에서 세션으로 바꾼다.
// 브라우저는 받은 url 로 이동하거나(웹), 기본 브라우저로 연다(데스크톱, /auth/callback?desktop=1 → agenda://).
import type { NextRequest } from "next/server";
import { GOOGLE_SCOPE } from "@/lib/gcal/scope";
import { jsonResponse, isSameOrigin } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

/**
 * 이 Agenda 계정에 붙은 Google 계정의 이메일 (설정의 "연동된 계정" 표시용). 세션이 HttpOnly 라 브라우저는 identities 를 못 읽는다.
 * Calendar 토큰은 이 Google 계정으로 받은 것이다 (다시 연결도 같은 Google 계정으로만 된다: 다른 계정이면 다른 Agenda 사용자로 로그인된다).
 */
export async function GET(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return jsonResponse({ error: "unauthorized" }, 401);
  const google = data.user.identities?.find((i) => i.provider === "google");
  const email = typeof google?.identity_data?.email === "string" ? google.identity_data.email : null;
  return jsonResponse({ email });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { desktop?: unknown } | null;
  const desktop = body?.desktop === true;
  const supabase = await getServerSupabase();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return jsonResponse({ error: "unauthorized" }, 401);

  const options = {
    scopes: GOOGLE_SCOPE,
    // google=1: 취소·실패로 code 없이 돌아와도 콜백이 Google 연결이었다는 걸 알고 안내한다
    redirectTo: `${request.nextUrl.origin}/auth/callback?next=/settings&google=1${desktop ? "&desktop=1" : ""}`,
    queryParams: { access_type: "offline", prompt: "consent" },
    skipBrowserRedirect: true,
  };
  // 이미 Google 이 붙어 있으면(다시 연결) linkIdentity 는 실패하므로 로그인 흐름으로 토큰만 새로 받는다
  const linked = user.user.identities?.some((i) => i.provider === "google");
  const res = linked ? await supabase.auth.signInWithOAuth({ provider: "google", options }) : await supabase.auth.linkIdentity({ provider: "google", options });
  if (res.error || !res.data?.url) return jsonResponse({ error: "start_failed" }, 500);
  return jsonResponse({ url: res.data.url });
}
