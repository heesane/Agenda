"use client";
// 브라우저용 Supabase 클라이언트. 세션 쿠키는 HttpOnly(서버만 읽음)라 여기서는 세션을 다루지 않고,
// accessToken 옵션으로 /auth/session 에서 받은 짧은 토큰만 쓴다 (session.ts). REST·RPC·함수·Realtime 모두 이 토큰으로 간다.
// Realtime 은 연결할 때와 heartbeat 마다 accessToken 을 다시 불러 토큰이 바뀌면 따라간다.
// 이 옵션을 쓰면 supabase.auth.* 는 막힌다: 로그인·로그아웃·Google 연결은 /auth/* 서버 라우트로 한다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";
import { getAccessToken } from "./session";

let client: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient {
  client ??= createClient(env.supabaseUrl, env.supabaseAnonKey, { accessToken: getAccessToken });
  return client;
}
