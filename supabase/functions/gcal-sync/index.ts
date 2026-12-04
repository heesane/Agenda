// gcal-sync: Google Calendar(primary) 일정을 읽어 source='gcal' 항목으로 맞춘다. 읽기 전용, 한 방향.
// - pg_cron 이 5분마다 부른다 (x-cron-secret): Google 을 연결한 모든 사용자.
// - 사용자가 부른다 (JWT): connect(로그인 콜백이 refresh token 저장) · sync(지금 가져오기) · disconnect.
// refresh token 은 Vault 에만 있고, 응답·로그에 남기지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchGoogleEvents, GCAL_FUTURE_DAYS, GCAL_PAST_DAYS, GoogleAuthError, GoogleScopeError, itemFieldsFromEvent, planImport } from "../_shared/gcal.ts";
import { buildFixedReminders } from "../_shared/reminders.ts";
import { gcalSyncRequest } from "../_shared/schemas.ts";
import { addDaysToKey, dayRangeUtc, toDateKey } from "../_shared/time.ts";
import type { Item } from "../_shared/types.ts";
import { fail, isCronRequest, json, preflight } from "../_server/http.ts";
import { revokeGoogleAccess } from "../_server/google.ts";
import { adminClient, requireUser } from "../_server/supabase.ts";

type SyncResult =
  | { status: "ok"; added: number; updated: number; removed: number }
  | { status: "not_connected" }
  | { status: "revoked" }
  | { status: "scope_missing" }
  | { status: "error" };

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const now = new Date();

  if (isCronRequest(req)) {
    const { data: users } = await admin.from("user_settings").select("user_id").not("google_secret_id", "is", null);
    const summary = { users: 0, ok: 0, revoked: 0, errors: 0, added: 0, updated: 0, removed: 0 };
    for (const u of users ?? []) {
      summary.users++;
      const r = await syncUser(admin, u.user_id as string, now);
      if (r.status === "ok") {
        summary.ok++;
        summary.added += r.added;
        summary.updated += r.updated;
        summary.removed += r.removed;
      } else if (r.status === "revoked" || r.status === "scope_missing") summary.revoked++;
      else if (r.status === "error") summary.errors++;
    }
    return json(req, summary);
  }

  const user = await requireUser(req, admin);
  if (!user) return fail(req, 401, "unauthorized", "로그인이 필요해요");
  const parsed = gcalSyncRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(req, 400, "bad_request", "요청 형식이 달라요");

  if (parsed.data.action === "disconnect") {
    // Google 쪽 앱 권한도 거둔다 (실패해도 우리 쪽 토큰은 지운다)
    await revokeGoogleAccess(admin, user.id);
    const { error } = await admin.rpc("delete_user_google_token", { p_user_id: user.id, p_error: null });
    if (error) return fail(req, 500, "disconnect_failed", "연결을 끊지 못했어요");
    return json(req, { status: "disconnected" });
  }

  if (parsed.data.action === "connect") {
    const { error } = await admin.rpc("set_user_google_token", { p_user_id: user.id, p_token: parsed.data.refresh_token });
    if (error) return fail(req, 500, "save_failed", "Google 연결을 저장하지 못했어요");
  }

  const result = await syncUser(admin, user.id, now);
  if (result.status === "not_connected") return fail(req, 409, "not_connected", "Google을 먼저 연결해 주세요");
  if (result.status === "revoked") return fail(req, 409, "revoked", "Google 연결이 끊겼어요. 다시 연결해 주세요");
  if (result.status === "scope_missing") return fail(req, 409, "scope_missing", "Google 캘린더 읽기 권한에 체크하고 다시 연결해 주세요");
  if (result.status === "error") return fail(req, 502, "google_failed", "Google 일정을 읽지 못했어요. 잠시 뒤 다시 시도해 주세요");
  return json(req, result);
});

async function syncUser(admin: SupabaseClient, userId: string, now: Date): Promise<SyncResult> {
  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: userId });
  if (typeof refreshToken !== "string" || !refreshToken) return { status: "not_connected" };

  try {
    const accessToken = await refreshAccessToken(refreshToken);
    const today = toDateKey(now);
    const from = dayRangeUtc(addDaysToKey(today, -GCAL_PAST_DAYS)).start;
    const to = dayRangeUtc(addDaysToKey(today, GCAL_FUTURE_DAYS)).end;
    const events = await fetchGoogleEvents(accessToken, from, to);

    const { data: existing, error: readError } = await admin.from("items").select("*").eq("user_id", userId).eq("source", "gcal");
    if (readError) throw new Error("items read failed");
    const plan = planImport((existing ?? []) as Item[], events, from, to);

    if (plan.toAdd.length) {
      const { data: added, error } = await admin
        .from("items")
        .insert(plan.toAdd.map((e) => ({ ...itemFieldsFromEvent(e), user_id: userId })))
        .select("*");
      if (error) throw new Error("items insert failed");
      await addReminders(admin, (added ?? []) as Item[], now);
    }
    for (const { item, event } of plan.toUpdate) {
      const { data: saved, error } = await admin.from("items").update(itemFieldsFromEvent(event)).eq("id", item.id).select("*").single();
      if (error) throw new Error("items update failed");
      // 시각이 바뀌었을 수 있으니 아직 안 보낸 고정 알림만 다시 만든다
      await admin.from("reminders").delete().eq("item_id", item.id).eq("kind", "fixed").eq("status", "pending");
      await addReminders(admin, [saved as Item], now);
    }
    if (plan.toRemove.length) {
      const { error } = await admin.from("items").delete().in("id", plan.toRemove.map((i) => i.id));
      if (error) throw new Error("items delete failed");
    }

    await admin.from("user_settings").update({ google_synced_at: now.toISOString(), google_error: null }).eq("user_id", userId);
    return { status: "ok", added: plan.toAdd.length, updated: plan.toUpdate.length, removed: plan.toRemove.length };
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      // 권한을 취소했거나 refresh token 이 죽었다. 토큰을 지우고 이유를 남긴다 (가져온 일정은 둔다)
      await admin.rpc("delete_user_google_token", { p_user_id: userId, p_error: "revoked" });
      return { status: "revoked" };
    }
    if (err instanceof GoogleScopeError) {
      // 캘린더 권한 없이 동의했다. 이 토큰으론 영영 못 읽으니 지우고, 다시 연결할 때 체크하라고 알린다
      await admin.rpc("delete_user_google_token", { p_user_id: userId, p_error: "scope_missing" });
      return { status: "scope_missing" };
    }
    console.error("gcal-sync failed", err instanceof Error ? err.message : "unknown");
    await admin.from("user_settings").update({ google_error: "sync_failed" }).eq("user_id", userId);
    return { status: "error" };
  }
}

async function addReminders(admin: SupabaseClient, items: Item[], now: Date) {
  const rows = items.flatMap((i) => buildFixedReminders(i, null, { now }).map((r) => ({ ...r, user_id: i.user_id })));
  if (rows.length) await admin.from("reminders").upsert(rows, { onConflict: "item_id,fire_at,kind", ignoreDuplicates: true });
}

/** refresh token 으로 1시간짜리 access token 을 받는다. invalid_grant 면 연결이 끊긴 것 */
async function refreshAccessToken(refreshToken: string): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 시크릿이 없습니다");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (res.status === 400 && body.error === "invalid_grant") throw new GoogleAuthError("invalid_grant");
  if (!res.ok || !body.access_token) throw new Error(`token refresh failed (${res.status} ${body.error ?? ""})`);
  return body.access_token;
}
