"use client";
// 브라우저용 Supabase 클라이언트. 세션은 @supabase/ssr 쿠키에 둔다.
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";

let client: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(env.supabaseUrl, env.supabaseAnonKey, {
      cookieOptions: { sameSite: "lax", secure: typeof location !== "undefined" ? location.protocol === "https:" : true, path: "/" },
    });
  }
  return client;
}
