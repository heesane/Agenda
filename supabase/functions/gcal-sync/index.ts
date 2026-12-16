// gcal-sync: Google Calendar(primary) 일정을 읽어 source='gcal' 항목으로 맞추고, 앱에서 고친 것은 Google 에 쓴다.
// - pg_cron 이 5분마다 부른다 (x-cron-secret): Google 을 연결한 모든 사용자.
// - 사용자가 부른다 (JWT): connect(로그인 콜백이 refresh token 저장) · sync(지금 가져오기) · disconnect
//   · update / delete(앱에서 Google 일정 고치기·지우기, calendar.events 권한. 반복 일정은 그 회차만)
//   · create(나날에서 만든 일정을 Google 에도 만들기. 성공하면 그 항목이 Google 일정이 된다).
// refresh token 은 Vault 에만 있고, 응답·로그에 남기지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  eventDiffers,
  fetchGoogleEvents,
  GCAL_FUTURE_DAYS,
  GCAL_PAST_DAYS,
  GoogleAuthError,
  googleEvent,
  googleEventIdForItem,
  type GoogleEvent,
  type GoogleEdit,
  googleInsertBody,
  googlePatchBody,
  GoogleScopeError,
  itemFieldsFromEvent,
  mapGoogleEvent,
  planImport,
} from "../_shared/gcal.ts";
import { buildFixedReminders } from "../_shared/reminders.ts";
import { gcalSyncRequest } from "../_shared/schemas.ts";
import { addDaysToKey, dayRangeUtc, toDateKey } from "../_shared/time.ts";
import type { Item } from "../_shared/types.ts";
import type { ExternalEvent } from "../_shared/gcal.ts";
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

  if (parsed.data.action === "update" || parsed.data.action === "delete") {
    const { action, item_id, ...edit } = parsed.data;
    return writeEvent(req, admin, user.id, item_id, action === "update" ? (edit as GoogleEdit) : null, now);
  }

  if (parsed.data.action === "create") return createEvent(req, admin, user.id, parsed.data.item_id);

  if (parsed.data.action === "connect") {
    const { error } = await admin.rpc("set_user_google_token", { p_user_id: user.id, p_token: parsed.data.refresh_token });
    if (error) return fail(req, 500, "save_failed", "Google 연결을 저장하지 못했어요");
  }

  const result = await syncUser(admin, user.id, now);
  if (result.status === "not_connected") return fail(req, 409, "not_connected", "Google을 먼저 연결해 주세요");
  if (result.status === "revoked") return fail(req, 409, "revoked", "Google 연결이 끊겼어요. 다시 연결해 주세요");
  if (result.status === "scope_missing") return fail(req, 409, "scope_missing", "Google 캘린더 권한에 체크하고 다시 연결해 주세요");
  if (result.status === "error") return fail(req, 502, "google_failed", "Google 일정을 읽지 못했어요. 잠시 뒤 다시 시도해 주세요");
  return json(req, result);
});

async function syncUser(admin: SupabaseClient, userId: string, now: Date): Promise<SyncResult> {
  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: userId });
  if (typeof refreshToken !== "string" || !refreshToken) return { status: "not_connected" };

  try {
    const { accessToken } = await refreshAccessToken(refreshToken);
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
    for (const { item, event } of plan.toUpdate) await saveFromGoogle(admin, item.id, event, now);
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

/** Google 의 값을 그 항목에 저장한다. 시각이 바뀌었을 수 있으니 아직 안 보낸 고정 알림만 다시 만든다 */
async function saveFromGoogle(admin: SupabaseClient, itemId: string, event: ExternalEvent, now: Date): Promise<Item> {
  const { data: saved, error } = await admin.from("items").update(itemFieldsFromEvent(event)).eq("id", itemId).select("*").single();
  if (error) throw new Error("items update failed");
  await admin.from("reminders").delete().eq("item_id", itemId).eq("kind", "fixed").eq("status", "pending");
  await addReminders(admin, [saved as Item], now);
  return saved as Item;
}

const WRITE_SCOPES = ["https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar"];

/**
 * 앱에서 고친 Google 일정을 Google 에 쓴다 (edit 가 null 이면 지우기).
 * 1) 지금 Google 값을 읽어 앱에 저장된 값과 다르면(그사이 Google 에서 바뀜) 쓰지 않고 최신 값을 저장해 돌려준다.
 * 2) 쓸 때도 If-Match(etag)로 읽은 뒤 바뀌지 않았을 때만 쓴다.
 * 쓰기가 성공하면 Google 이 돌려준 값으로 앱 항목을 맞춘다. 앱 DB 만 먼저 바꾸지 않는다.
 */
async function writeEvent(req: Request, admin: SupabaseClient, userId: string, itemId: string, edit: GoogleEdit | null, now: Date): Promise<Response> {
  const { data: row } = await admin.from("items").select("*").eq("id", itemId).eq("user_id", userId).eq("source", "gcal").maybeSingle();
  const item = row as Item | null;
  if (!item?.external_id) return fail(req, 404, "not_found", "Google 일정을 찾지 못했어요");
  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: userId });
  if (typeof refreshToken !== "string" || !refreshToken) return fail(req, 409, "not_connected", "Google을 먼저 연결해 주세요");

  try {
    const { accessToken, scope } = await refreshAccessToken(refreshToken);
    // 읽기 권한(calendar.readonly)으로 연결한 사람은 다시 동의해야 쓸 수 있다. 토큰은 지우지 않는다 (읽기는 계속)
    if (!WRITE_SCOPES.some((w) => scope.split(" ").includes(w))) {
      return fail(req, 409, "write_scope_missing", "Google 일정을 고치려면 권한을 다시 받아야 해요. 설정에서 Google을 다시 연결해 주세요");
    }
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(item.external_id)}`;
    const auth = { Authorization: `Bearer ${accessToken}` };

    const gone = async () => {
      await admin.from("items").delete().eq("id", item.id);
      return json(req, { error: { code: "gone", message: "Google Calendar에서 이미 지운 일정이에요" } }, 409);
    };
    const conflict = (latest: Item) => json(req, { error: { code: "conflict", message: "Google Calendar에서 먼저 바뀌었어요" }, item: latest }, 409);
    const current = async (): Promise<{ raw: GoogleEvent; mapped: ExternalEvent } | null> => {
      const res = await fetch(url, { headers: auth });
      if (res.status === 404 || res.status === 410) return null;
      if (res.status === 401) throw new GoogleAuthError("401");
      if (!res.ok) throw new Error(`event read failed (${res.status})`);
      const raw = googleEvent.parse(await res.json());
      const mapped = mapGoogleEvent(raw);
      return mapped ? { raw, mapped } : null; // cancelled 도 지워진 것으로 본다
    };

    const before = await current();
    if (!before) return edit ? gone() : (await admin.from("items").delete().eq("id", item.id), json(req, { status: "deleted" }));
    if (eventDiffers(item, before.mapped)) return conflict(await saveFromGoogle(admin, item.id, before.mapped, now));
    const ifMatch: Record<string, string> = before.raw.etag ? { "If-Match": before.raw.etag } : {};

    if (!edit) {
      const res = await fetch(url, { method: "DELETE", headers: { ...auth, ...ifMatch } });
      if (res.status === 412) {
        const latest = await current();
        return latest ? conflict(await saveFromGoogle(admin, item.id, latest.mapped, now)) : gone();
      }
      if (res.status === 403) return writeForbidden(req, res);
      if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`event delete failed (${res.status})`);
      await admin.from("items").delete().eq("id", item.id);
      return json(req, { status: "deleted" });
    }

    const res = await fetch(url, {
      method: "PATCH",
      headers: { ...auth, ...ifMatch, "Content-Type": "application/json" },
      body: JSON.stringify(googlePatchBody(before.raw, edit)),
    });
    if (res.status === 412) {
      const latest = await current();
      return latest ? conflict(await saveFromGoogle(admin, item.id, latest.mapped, now)) : gone();
    }
    if (res.status === 403) return writeForbidden(req, res);
    if (res.status === 400) return fail(req, 400, "bad_request", "Google이 이 값을 받지 않았어요. 시각을 다시 확인해 주세요");
    if (!res.ok) throw new Error(`event patch failed (${res.status})`);
    const saved = mapGoogleEvent(googleEvent.parse(await res.json()));
    if (!saved) return gone();
    return json(req, { status: "updated", item: await saveFromGoogle(admin, item.id, saved, now) });
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      await admin.rpc("delete_user_google_token", { p_user_id: userId, p_error: "revoked" });
      return fail(req, 409, "revoked", "Google 연결이 끊겼어요. 다시 연결해 주세요");
    }
    console.error("gcal-sync write failed", err instanceof Error ? err.message : "unknown");
    return fail(req, 502, "google_failed", "Google Calendar에 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
}

/**
 * 나날에서 만든 일정을 Google primary 캘린더에 만들고, 그 항목을 Google 일정(source='gcal')으로 바꾼다.
 * 그 뒤 고치기·지우기는 다른 Google 일정처럼 update/delete 로 간다.
 * 이벤트 id 를 항목 id 로 정해 보내서, 다시 보내도 Google 에 두 개가 생기지 않는다 (409 면 이미 만든 것을 읽어 쓴다).
 * 공유 일정(세부 일정·멤버가 있는 일정)은 여러 사람 것이라 보내지 않는다.
 */
async function createEvent(req: Request, admin: SupabaseClient, userId: string, itemId: string): Promise<Response> {
  const { data: row } = await admin.from("items").select("*").eq("id", itemId).eq("user_id", userId).maybeSingle();
  const item = row as Item | null;
  if (!item) return fail(req, 404, "not_found", "일정을 찾지 못했어요");
  if (item.source === "gcal") return json(req, { status: "exists", item });
  if (item.kind !== "event" || !item.starts_at) return fail(req, 400, "not_event", "일정만 Google Calendar에 넣을 수 있어요");
  if (item.parent_id) return fail(req, 400, "shared", "공유 일정은 Google Calendar에 넣지 않아요");
  const { count } = await admin.from("event_members").select("user_id", { count: "exact", head: true }).eq("event_id", item.id);
  if (count) return fail(req, 400, "shared", "공유 일정은 Google Calendar에 넣지 않아요");

  const { data: refreshToken } = await admin.rpc("get_user_google_token", { p_user_id: userId });
  if (typeof refreshToken !== "string" || !refreshToken) return fail(req, 409, "not_connected", "Google을 먼저 연결해 주세요");

  try {
    const { accessToken, scope } = await refreshAccessToken(refreshToken);
    if (!WRITE_SCOPES.some((w) => scope.split(" ").includes(w))) {
      return fail(req, 409, "write_scope_missing", "Google Calendar에 일정을 넣으려면 권한을 다시 받아야 해요. 설정에서 Google을 다시 연결해 주세요");
    }
    const auth = { Authorization: `Bearer ${accessToken}` };
    const base = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
    let res = await fetch(base, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(googleInsertBody(item)) });
    if (res.status === 409) {
      // 지난번 요청이 Google 에는 닿았는데 응답을 못 받은 경우. 같은 id 의 일정을 읽어 쓴다
      res = await fetch(`${base}/${googleEventIdForItem(item.id)}`, { headers: auth });
    }
    if (res.status === 401) throw new GoogleAuthError("401");
    if (res.status === 403) return writeForbidden(req, res);
    if (res.status === 400) return fail(req, 400, "bad_request", "Google이 이 값을 받지 않았어요. 시각을 다시 확인해 주세요");
    if (!res.ok) throw new Error(`event insert failed (${res.status})`);
    const created = mapGoogleEvent(googleEvent.parse(await res.json()));
    // 409 로 읽은 일정이 Google 에서 이미 지워졌으면(cancelled) 같은 id 로 다시 만들 수 없다
    if (!created) return fail(req, 409, "gone", "Google Calendar에서 이미 지운 일정이에요");

    // 알림은 사용자가 고른 그대로 둔다. 항목 값만 Google 이 돌려준 값으로 맞춘다
    const fields = itemFieldsFromEvent(created);
    let saved = await admin.from("items").update(fields).eq("id", item.id).select("*").single();
    if (saved.error?.code === "23505") {
      // 그사이 5분 동기화가 이 일정을 따로 가져왔다. 가져온 쪽을 지우고 원래 항목을 Google 일정으로 바꾼다
      await admin.from("items").delete().eq("user_id", userId).eq("source", "gcal").eq("external_id", created.id);
      saved = await admin.from("items").update(fields).eq("id", item.id).select("*").single();
    }
    if (saved.error) throw new Error("items update failed");
    return json(req, { status: "created", item: saved.data as Item });
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      await admin.rpc("delete_user_google_token", { p_user_id: userId, p_error: "revoked" });
      return fail(req, 409, "revoked", "Google 연결이 끊겼어요. 다시 연결해 주세요");
    }
    console.error("gcal-sync create failed", err instanceof Error ? err.message : "unknown");
    return fail(req, 502, "google_failed", "Google Calendar에 넣지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
}

/** 쓰기 403: 권한이 모자라거나(읽기 전용 토큰), 내가 고칠 수 없는 일정(남이 초대한 일정 등) */
async function writeForbidden(req: Request, res: Response): Promise<Response> {
  const reason = await res.text().then((t) => t.match(/"reason":\s*"([^"]+)"/)?.[1] ?? "").catch(() => "");
  if (reason === "insufficientPermissions" || reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT") {
    return fail(req, 409, "write_scope_missing", "Google 일정을 고치려면 권한을 다시 받아야 해요. 설정에서 Google을 다시 연결해 주세요");
  }
  return fail(req, 403, "not_editable", "이 일정은 Google에서 고칠 수 없어요. 다른 사람이 초대한 일정은 주최자만 바꿀 수 있어요");
}

async function addReminders(admin: SupabaseClient, items: Item[], now: Date) {
  const rows = items.flatMap((i) => buildFixedReminders(i, null, { now }).map((r) => ({ ...r, user_id: i.user_id })));
  if (rows.length) await admin.from("reminders").upsert(rows, { onConflict: "item_id,fire_at,kind", ignoreDuplicates: true });
}

/** refresh token 으로 1시간짜리 access token 과 받은 권한(scope, 공백 구분)을 얻는다. invalid_grant 면 연결이 끊긴 것 */
async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; scope: string }> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 시크릿이 없습니다");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; scope?: string; error?: string };
  if (res.status === 400 && body.error === "invalid_grant") throw new GoogleAuthError("invalid_grant");
  if (!res.ok || !body.access_token) throw new Error(`token refresh failed (${res.status} ${body.error ?? ""})`);
  return { accessToken: body.access_token, scope: body.scope ?? "" };
}
