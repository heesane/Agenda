// proxy.ts 에서 부르는 세션 갱신. 로그인 안 했으면 /login 으로 보낸다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "../env";

const PUBLIC_PATHS = ["/login", "/auth", "/offline", "/privacy", "/manifest.webmanifest", "/sw.js", "/welcome"];

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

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
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}
