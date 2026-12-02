"use client";
// Google Calendar 연결. 실제 읽기는 서버(gcal-sync 함수)가 5분마다 하고, 여기서는 연결만 시작한다.
// NEXT_PUBLIC_GOOGLE_CALENDAR=1 이고 Supabase 를 쓸 때만 켜진다. 아니면 데모용 가짜 데이터.
import { isSupabaseConfigured } from "../env";
import { getBrowserSupabase } from "../supabase/client";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
export const isGoogleCalendarEnabled = isSupabaseConfigured && process.env.NEXT_PUBLIC_GOOGLE_CALENDAR === "1";

/**
 * Google 계정을 연결하고 Calendar 읽기 권한을 받는다. 돌아오면 /auth/callback 이 refresh token 을 서버에 맡긴다.
 * access_type=offline + prompt=consent 여야 Google 이 refresh token 을 준다.
 */
export async function connectGoogle(): Promise<void> {
  const supabase = getBrowserSupabase();
  const options = {
    scopes: GOOGLE_SCOPE,
    redirectTo: `${location.origin}/auth/callback?next=/settings`,
    queryParams: { access_type: "offline", prompt: "consent" },
  };
  // 이미 Google 이 붙어 있으면(다시 연결) linkIdentity 는 실패하므로 로그인 흐름으로 토큰만 새로 받는다
  const { data } = await supabase.auth.getUserIdentities();
  const linked = data?.identities.some((i) => i.provider === "google");
  const { error } = linked
    ? await supabase.auth.signInWithOAuth({ provider: "google", options })
    : await supabase.auth.linkIdentity({ provider: "google", options });
  if (error) throw new Error("Google 연결을 시작하지 못했어요");
}
