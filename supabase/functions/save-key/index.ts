// save-key: 사용자 Claude 키를 검증하고 Vault 에 암호화해 넣는다. 화면에는 끝 4자리만 돌려준다.
// 키는 응답·로그에 절대 남기지 않는다.

import Anthropic from "@anthropic-ai/sdk";
import { saveKeyRequest } from "../_shared/schemas.ts";
import { fail, json, preflight } from "../_server/http.ts";
import { adminClient, requireUser } from "../_server/supabase.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail(req, 401, "unauthorized", "로그인이 필요해요");

  const parsed = saveKeyRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(req, 400, "bad_request", "sk-ant- 로 시작하는 키를 넣어 주세요");

  if (parsed.data.action === "delete") {
    const { error } = await admin.rpc("delete_user_anthropic_key", { p_user_id: user.id });
    if (error) return fail(req, 500, "delete_failed", "키를 지우지 못했어요");
    return json(req, { ok: true, last4: null });
  }

  // 작은 호출 하나로 키가 살아 있는지 확인 (모델 목록 조회는 토큰을 쓰지 않는다)
  const key = parsed.data.key;
  try {
    await new Anthropic({ apiKey: key, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      return fail(req, 400, "invalid_key", "키가 유효하지 않아요");
    }
    return fail(req, 502, "verify_failed", "키를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }

  const { error } = await admin.rpc("set_user_anthropic_key", { p_user_id: user.id, p_key: key });
  if (error) return fail(req, 500, "save_failed", "키를 저장하지 못했어요");
  return json(req, { ok: true, last4: key.slice(-4) });
});
