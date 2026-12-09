// proxy.ts 에서 부르는 세션 갱신. 로그인 안 했으면 /login 으로 보낸다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "../env";
import { isGuestPath } from "../guest";
import { AUTH_COOKIE_MAX_AGE, HARDENED_MARKER, authCookieOptions, isAuthCookie } from "./cookies";

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password", "/auth", "/offline", "/privacy", "/downloads", "/manifest.webmanifest", "/sw.js", "/welcome"];

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) {
    // 데모 모드에는 로그인이 없으니 "/" 에서 바로 앱으로
    if (request.nextUrl.pathname === "/") return NextResponse.redirect(new URL("/today", request.url));
    return response;
  }

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, { ...options, ...authCookieOptions(request.nextUrl.protocol === "https:") });
      },
    },
  });

  // getClaims 는 JWT 서명을 검증한다 (getSession 은 쿠키를 그대로 믿으므로 쓰지 않는다)
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  hardenLegacyCookies(request, response);
  // "/" 는 소개 페이지라 로그인 여부와 상관없이 누구나 본다. 앱은 /today 에서 시작한다 (PWA start_url 도 /today)
  if (path === "/") return response;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  // 공유 링크(/s/…)는 로그인 없이도 연다. 화면이 닉네임을 받아 게스트로 참가시키거나 로그인으로 보낸다
  const isShareLink = path.startsWith("/s/");
  // 게스트(익명 로그인)는 공유 링크·공유 일정만 쓴다. 다른 화면은 로그인(가입)으로 보낸다
  const isGuest = data?.claims?.is_anonymous === true;
  if ((!data?.claims && !isPublic && !isShareLink) || (isGuest && !isPublic && !isGuestPath(path))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}

/**
 * HttpOnly 로 바꾸기 전에 브라우저가 쓴 세션 쿠키는 JS 로 읽힌다. 표시 쿠키가 없으면 세션 쿠키를 한 번 HttpOnly 로 다시 써 준다.
 * 방금 갱신해서 response 에 이미 실린 쿠키는 건드리지 않는다.
 */
function hardenLegacyCookies(request: NextRequest, response: NextResponse) {
  // 로그아웃은 라우트가 쿠키를 지우니 다시 쓰지 않는다
  if (request.cookies.has(HARDENED_MARKER) || request.nextUrl.pathname === "/auth/logout") return;
  const legacy = request.cookies.getAll().filter((c) => isAuthCookie(c.name) && !response.cookies.has(c.name));
  if (legacy.length === 0 && !response.cookies.getAll().some((c) => isAuthCookie(c.name))) return;
  const opts = { ...authCookieOptions(request.nextUrl.protocol === "https:"), maxAge: AUTH_COOKIE_MAX_AGE };
  for (const c of legacy) response.cookies.set(c.name, c.value, opts);
  response.cookies.set(HARDENED_MARKER, "1", opts);
}
