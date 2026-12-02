// Google 쪽 앱 권한 회수 (Deno 전용). 끊기(gcal-sync disconnect)와 탈퇴(delete-account)가 같이 쓴다.
// 토큰은 응답·로그에 남기지 않는다. 이미 끊겼거나 Google 이 늦으면 건너뛴다 — 우리 쪽 토큰은 어차피 지운다.
import type { SupabaseClient } from "@supabase/supabase-js";

export async function revokeGoogleAccess(admin: SupabaseClient, userId: string): Promise<void> {
  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: userId });
  if (typeof refreshToken !== "string" || !refreshToken) return;
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    console.warn("google revoke skipped");
  }
}
