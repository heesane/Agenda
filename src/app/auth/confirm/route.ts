// 가입 확인 메일의 링크가 오는 곳. token_hash 를 확인하면 세션 쿠키가 생기고 next 로 보낸다.
// 메일 템플릿이 기본값(PKCE code)이어도 동작하게 code 도 받는다. 이때는 가입한 브라우저에서 열어야 한다.
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

const TYPES: EmailOtpType[] = ["email", "signup"];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get("next"), url.origin);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const supabase = await getServerSupabase();

  let ok = false;
  if (tokenHash && type && TYPES.includes(type)) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  if (ok) return NextResponse.redirect(new URL(next, url.origin));
  const fail = new URL("/login", url.origin);
  fail.searchParams.set("error", "confirm");
  return NextResponse.redirect(fail);
}
