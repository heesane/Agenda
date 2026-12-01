import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

// OAuth(Google 연결)·매직 링크에서 돌아오는 곳. code 를 세션 쿠키로 바꾼다.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/today";
  // 열린 리다이렉트 방지: 같은 사이트 경로만
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/today";
  if (code) {
    const supabase = await getServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/login?error=auth", url.origin));
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
