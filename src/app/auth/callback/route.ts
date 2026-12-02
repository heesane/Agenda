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
