"use client";
// 어떤 캘린더 소스를 쓸지 고른다. 실제 Google 호출은 NEXT_PUBLIC_GOOGLE_CALENDAR=1 이고 Supabase 를 쓸 때만.
import { env, isSupabaseConfigured } from "../env";
import { getBrowserSupabase } from "../supabase/client";
import { FakeCalendarSource } from "./fake";
import { GoogleCalendarSource } from "./google";
import type { CalendarSource } from "./types";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
export const isGoogleCalendarEnabled = isSupabaseConfigured && process.env.NEXT_PUBLIC_GOOGLE_CALENDAR === "1";

/** 지금 쓸 수 있는 소스. Google 이 켜져 있는데 토큰이 없으면 null (연결 필요) */
export async function resolveCalendarSource(): Promise<CalendarSource | null> {
  if (!isGoogleCalendarEnabled) return new FakeCalendarSource();
  const { data } = await getBrowserSupabase().auth.getSession();
  const token = data.session?.provider_token;
  return token ? new GoogleCalendarSource(token) : null;
}

/** Google 계정을 연결하고 Calendar 읽기 권한을 받는다 (돌아오면 설정 화면) */
export async function connectGoogle(): Promise<void> {
  const supabase = getBrowserSupabase();
  const { error } = await supabase.auth.linkIdentity({
    provider: "google",
    options: { scopes: GOOGLE_SCOPE, redirectTo: `${location.origin}/auth/callback?next=/settings`, queryParams: { access_type: "offline", prompt: "consent" } },
  });
  if (error) throw new Error("Google 연결을 시작하지 못했어요");
}

export const googleClientConfigured = Boolean(env.googleClientId) || isGoogleCalendarEnabled;
