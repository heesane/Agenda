// delete-account: 회원 탈퇴. 로그인한 본인 계정과 데이터를 지운다 (db/09-add-account-deletion.sql).
// 순서: Google 권한 회수(실패해도 계속) → Vault 비밀값 삭제·남의 여행에 넣은 세부 일정 넘기기 → auth 사용자 삭제(cascade).
// 사용자 id 는 JWT 에서만 꺼내고, 토큰·키는 응답·로그에 남기지 않는다.

import { deleteAccountRequest } from "../_shared/schemas.ts";
import { fail, json, preflight } from "../_server/http.ts";
import { adminClient, requireUser } from "../_server/supabase.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail(req, 401, "unauthorized", "로그인이 필요해요");

  const parsed = deleteAccountRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(req, 400, "bad_request", "확인 문구를 정확히 적어 주세요");

  // Google 쪽 앱 권한도 거둔다. 이미 끊겼거나 Google 이 늦으면 건너뛴다 (토큰은 아래에서 어차피 지운다)
  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: user.id });
  if (typeof refreshToken === "string" && refreshToken) {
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

  const prep = await admin.rpc("prepare_account_deletion", { p_user_id: user.id });
  if (prep.error) {
    console.error("prepare_account_deletion failed", prep.error.code);
    return fail(req, 500, "delete_failed", "탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("deleteUser failed", error.status);
    return fail(req, 500, "delete_failed", "탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
  return json(req, { ok: true });
});
