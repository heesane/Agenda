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
  const isGoogle = url.searchParams.get("google") === "1";
  const desktop = url.searchParams.get("desktop") === "1";
  const toSettings = (result: GoogleResult) => {
    const dest = new URL(safeNext, url.origin);
    dest.searchParams.set("google", result);
    return NextResponse.redirect(dest);
  };

  if (!code) {
    // Google 동의 화면에서 취소했거나(미인증 경고의 "안전한 페이지로 돌아가기" 포함) Supabase 가 연결을 거절했다
    if (isGoogle && url.searchParams.has("error")) {
      const result = googleErrorResult(url.searchParams.get("error_code"), url.searchParams.get("error"));
      // 데스크톱은 여기가 기본 브라우저다. 앱 세션이 없으니 안내만 하고 앱으로 돌아가게 한다
      return desktop ? desktopErrorPage(result) : toSettings(result);
    }
    return NextResponse.redirect(new URL(safeNext, url.origin));
  }

  // 데스크톱 앱이 기본 브라우저로 연 Google 연결. 여기(브라우저)에는 PKCE code_verifier 쿠키가 없으니
  // code 를 바꾸지 않고 agenda:// 로 앱에 넘긴다. 앱이 자기 창의 /auth/callback 으로 다시 열어 마무리한다.
  if (desktop) return backToDesktop(code, safeNext);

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
    return toSettings(await connectResult(res));
  }
  // Google 연결인데 refresh token 이 안 왔다. 조용히 넘기면 "연결하기"만 다시 보여서 무슨 일인지 모른다
  if (isGoogle) return toSettings("failed");
  return NextResponse.redirect(new URL(safeNext, url.origin));
}

/** 설정 화면이 ?google= 로 받아 토스트를 띄우는 값 */
type GoogleResult = "connected" | "pending" | "scope" | "denied" | "taken" | "failed";

/** gcal-sync connect 응답 → 결과. 토큰은 저장됐는데 첫 읽기만 실패했으면 "pending"(5분 뒤 다시 읽는다) */
async function connectResult(res: Response | null): Promise<GoogleResult> {
  if (!res) return "failed";
  if (res.ok) return "connected";
  const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
  const code = body?.error?.code;
  if (code === "scope_missing") return "scope";
  if (code === "google_failed") return "pending";
  return "failed";
}

function googleErrorResult(errorCode: string | null, error: string | null): GoogleResult {
  // 이 Google 계정이 이미 다른 Agenda 계정에 붙어 있다 (linkIdentity)
  if (errorCode === "identity_already_exists") return "taken";
  if (error === "access_denied") return "denied";
  return "failed";
}

const DESKTOP_ERROR_TEXT: Record<GoogleResult, string> = {
  connected: "",
  pending: "",
  scope: "",
  denied: "Google 연결을 취소했어요. Agenda 앱으로 돌아가 언제든 다시 연결할 수 있어요.",
  taken: "이 Google 계정은 이미 다른 Agenda 계정에 연결돼 있어요. 앱에서 다른 Google 계정으로 다시 시도해 주세요.",
  failed: "Google 연결을 마치지 못했어요. Agenda 앱으로 돌아가 다시 시도해 주세요.",
};

function desktopErrorPage(result: GoogleResult) {
  return htmlPage({ title: "Google 연결이 끝나지 않았어요", body: DESKTOP_ERROR_TEXT[result] || DESKTOP_ERROR_TEXT.failed, href: "agenda://", button: "Agenda 열기" });
}

function backToDesktop(code: string, next: string) {
  const deepLink = new URL("agenda://auth/callback");
  deepLink.searchParams.set("code", code);
  deepLink.searchParams.set("next", next);
  return htmlPage({
    title: "Agenda 앱으로 돌아가는 중이에요",
    body: "브라우저가 Agenda를 열어도 되는지 물으면 허용해 주세요. 앱이 열리면 이 탭은 닫아도 돼요.",
    href: deepLink.toString(),
    button: "Agenda 열기",
    refresh: true,
  });
}

/** 기본 브라우저에 띄우는 짧은 안내 페이지. 스크립트 없이 (refresh 면 meta refresh 로 앱을 부른다, CSP 영향 없음) */
function htmlPage({ title, body, href, button, refresh = false }: { title: string; body: string; href: string; button: string; refresh?: boolean }) {
  const esc = (v: string) => v.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const link = esc(href);
  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
${refresh ? `<meta http-equiv="refresh" content="0;url=${link}">\n` : ""}<title>${esc(title)}</title>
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
  <h1>${esc(title)}</h1>
  <p>${esc(body)}</p>
  <a href="${link}">${esc(button)}</a>
</main>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
