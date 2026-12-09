// 재설정 메일의 링크로 들어온 사람만 새 비밀번호를 정한다 (recovery 쿠키 + 같은 사용자).
import type { NextRequest } from "next/server";
import { MIN_PASSWORD } from "@/lib/password";
import { clearRecovery, recoveryUserId } from "@/lib/supabase/recovery";
import { jsonResponse, isSameOrigin } from "@/lib/supabase/route";
import { getServerSupabase } from "@/lib/supabase/server";

export type UpdatePasswordError = "bad_request" | "expired" | "weak_password" | "same_password" | "failed";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "cross_site" }, 403);
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password || password.length > 1024) return fail("bad_request", 400);
  if (password.length < MIN_PASSWORD) return fail("weak_password", 400);

  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId || userId !== (await recoveryUserId())) return fail("expired", 403);

  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") return fail("same_password", 400);
  if (error?.code === "weak_password") return fail("weak_password", 400);
  if (error) return fail("failed", 500);
  await clearRecovery();
  return jsonResponse({ ok: true });
}

function fail(error: UpdatePasswordError, status: number) {
  return jsonResponse({ error }, status);
}
