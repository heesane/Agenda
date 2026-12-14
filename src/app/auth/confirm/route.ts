// 가입 확인·비밀번호 재설정 메일의 링크가 오는 곳. token_hash 를 확인하면 세션 쿠키가 생기고 next 로 보낸다.
// 재설정(recovery)이면 새 비밀번호를 정할 수 있다는 표시 쿠키를 같이 쓰고 /reset-password 로 보낸다.
// 메일 템플릿이 기본값(PKCE code)이어도 동작하게 code 도 받는다. 이때는 가입한 브라우저에서 열어야 한다.
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { markRecovery } from "@/lib/supabase/recovery";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

const TYPES: EmailOtpType[] = ["email", "signup", "recovery"];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get("next"), url.origin);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const supabase = await getServerSupabase();

  const recovery = type === "recovery";
  let userId: string | null = null;
  if (tokenHash && type && TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) userId = data.user?.id ?? null;
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) userId = data.user?.id ?? null;
  }

  if (userId && recovery) {
    await markRecovery(userId);
    return NextResponse.redirect(new URL("/reset-password", url.origin));
  }
  if (userId) return NextResponse.redirect(new URL(next, url.origin));
  const fail = new URL(recovery ? "/forgot-password" : "/login", url.origin);
  fail.searchParams.set("error", recovery ? "expired" : "confirm");
  return NextResponse.redirect(fail);
}
