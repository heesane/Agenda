import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getServerSupabase } from "@/lib/supabase/server";

// OAuth(Google 연결)·매직 링크에서 돌아오는 곳. code 를 세션 쿠키로 바꾼다.
// Google 연결이면 refresh token 을 여기(서버)에서 바로 gcal-sync 에 넘긴다 — 브라우저 JS 로는 보내지 않는다.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/today";
  // 열린 리다이렉트 방지: 같은 사이트 경로만
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/today";
  if (!code) return NextResponse.redirect(new URL(safeNext, url.origin));

  // 데스크톱 앱이 기본 브라우저로 연 Google 연결. 여기(브라우저)에는 PKCE code_verifier 쿠키가 없으니
  // code 를 바꾸지 않고 agenda:// 로 앱에 넘긴다. 앱이 자기 창의 /auth/callback 으로 다시 열어 마무리한다.
  if (url.searchParams.get("desktop") === "1") return backToDesktop(code, safeNext);

  const supabase = await getServerSupabase();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=auth", url.origin));

  const refreshToken = data.session?.provider_refresh_token;
  if (refreshToken && data.session) {
    const res = await fetch(`${env.supabaseUrl}/functions/v1/gcal-sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: env.supabaseAnonKey, Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ action: "connect", refresh_token: refreshToken }),
    }).catch(() => null);
    const dest = new URL(safeNext, url.origin);
    dest.searchParams.set("google", res?.ok ? "connected" : "failed");
    return NextResponse.redirect(dest);
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}

function backToDesktop(code: string, next: string) {
  const deepLink = new URL("agenda://auth/callback");
  deepLink.searchParams.set("code", code);
  deepLink.searchParams.set("next", next);
  const href = deepLink.toString().replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  // 스크립트 없이 meta refresh 로 앱을 부른다 (CSP 영향 없음). 안 열리면 버튼으로
  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${href}">
<title>Agenda 로 돌아가기</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; font-family: system-ui, -apple-system, sans-serif; background: Canvas; color: CanvasText; }
  main { max-width: 22rem; padding: 24px; text-align: center; line-height: 1.6; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  p { margin: 0 0 20px; opacity: .75; font-size: 15px; }
  a { display: inline-block; padding: 10px 18px; border-radius: 10px; background: CanvasText; color: Canvas; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<main>
  <h1>Agenda 앱으로 돌아가는 중이에요</h1>
  <p>브라우저가 Agenda 를 열어도 되는지 물으면 허용해 주세요. 앱이 열리면 이 탭은 닫아도 돼요.</p>
  <a href="${href}">Agenda 열기</a>
</main>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
