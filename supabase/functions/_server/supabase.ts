// Supabase 클라이언트 (Deno 전용). service_role 키는 Edge Functions 환경 변수에만 있다.
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

export function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** 사용자 id 는 요청 본문이 아니라 JWT 에서만 꺼낸다 */
export async function requireUser(req: Request, admin: SupabaseClient): Promise<User | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function getUserKey(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("get_user_anthropic_key", { p_user_id: userId });
  if (error) {
    console.error("get_user_anthropic_key failed", error.code);
    return null;
  }
  return typeof data === "string" && data.length > 0 ? data : null;
}
