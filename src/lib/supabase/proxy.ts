// proxy.ts 에서 부르는 세션 갱신. 로그인 안 했으면 /login 으로 보낸다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "../env";

const PUBLIC_PATHS = ["/login", "/auth", "/offline", "/privacy", "/manifest.webmanifest", "/sw.js", "/welcome"];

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
        for (const { name, value, options } of list) response.cookies.set(name, value, { ...options, sameSite: "lax", secure: request.nextUrl.protocol === "https:" });
      },
    },
  });

  // getClaims 는 JWT 서명을 검증한다 (getSession 은 쿠키를 그대로 믿으므로 쓰지 않는다)
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  // "/" 는 소개 페이지라 누구나 보지만, 로그인한 사람은 바로 오늘 화면으로 보낸다
  if (path === "/") {
    if (!data?.claims) return response;
    const url = request.nextUrl.clone();
    url.pathname = "/today";
    return NextResponse.redirect(url);
  }
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}
