// Supabase 저장소. 모든 쿼리는 RLS 로 로그인한 사용자의 행만 보인다. 문자열로 SQL 을 만들지 않고 쿼리 빌더만 쓴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DELETE_ACCOUNT_WORD, type CreateItemInput, type SettingsInput, type UpdateItemInput } from "@shared/schemas.ts";
import { addDaysToKey, toDateKey } from "@shared/time.ts";
import type { ChatTurnResult } from "@shared/chat-core.ts";
import type { ChatSession, Checkin, HabitRule, Item, ItemLock, ItemSource, Message, Reminder, StoredToolCall, TripMember, UserSettings } from "@shared/types.ts";
import { DEFAULT_CHAT_MODEL, DEFAULT_PLANNER_MODEL } from "@shared/types.ts";
import type { ImportResult } from "../gcal/types";
import { getSession, signOut } from "../supabase/session";
import { applyUpdate, draftFromInput, remindersFor } from "./item-ops";
import { GoogleCopyError, RepoError, VersionConflictError, keyError, type ChatResponse, type OwnedSharedTrip, type Repository, type Snapshot, type TripChannel, type TripCursor, type TripPresence } from "./repository";

const CHECKIN_LOOKBACK_DAYS = 120;

function must<T>(res: { data: T | null; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) throw new RepoError(`${what} 실패`, res.error.code ?? "db_error");
  return res.data as T;
}

/** Postgres time[] 은 "08:00:00" 으로 온다 */
const normalizeRule = (r: HabitRule): HabitRule => ({ ...r, times: r.times.map((t) => t.slice(0, 5)) });
const normalizeSettings = (s: UserSettings): UserSettings => ({ ...s, quiet_from: s.quiet_from.slice(0, 5), quiet_to: s.quiet_to.slice(0, 5) });

export class SupabaseRepository implements Repository {
  readonly mode = "supabase" as const;
  constructor(private readonly db: SupabaseClient) {}

  // 세션은 HttpOnly 쿠키라 db.auth 를 못 쓴다. /auth/session 이 서명을 확인하고 준 사용자 id 를 쓴다
  /**
   * Realtime 채널을 붙이기 전에 토큰부터 받아 둔다. accessToken 콜백은 비동기(/auth/session)라 그냥 subscribe 하면
   * 토큰이 오기 전에 anon 으로 조인하고, postgres_changes 구독이 anon 권한으로 굳어서 RLS 가 공유 일정 변경을
   * 하나도 안 보낸다 (2026-12-09: 다른 멤버가 고친 게 새로고침해야 보이던 원인)
   */
  private async realtimeReady(): Promise<void> {
    await this.db.realtime.setAuth().catch(() => undefined);
  }

  private async userId(): Promise<string> {
    const s = await getSession();
    if (!s) throw new RepoError("로그인이 필요해요", "unauthorized");
    return s.userId;
  }

  async loadSnapshot(): Promise<Snapshot> {
    const today = toDateKey(new Date());
    const sinceCheckin = addDaysToKey(today, -CHECKIN_LOOKBACK_DAYS);
    const sinceReminder = new Date(Date.now() - 86400_000).toISOString();
    // items 는 RLS 로 내 것 + 내가 멤버인 공유 일정(부모·세부 일정)만 온다. 습관·체크·알림은 내 것만
    const [items, rules, checkins, reminders, members, locks, me] = await Promise.all([
      this.db.from("items").select("*").order("created_at"),
      this.db.from("habit_rules").select("*"),
      this.db.from("checkins").select("*").gte("date", sinceCheckin),
      this.db.from("reminders").select("*").gte("fire_at", sinceReminder).order("fire_at"),
      this.db.from("event_members").select("*").is("removed_at", null),
      this.db.from("event_locks").select("*").gt("expires_at", new Date().toISOString()),
      getSession(),
    ]);
    return {
      items: must(items, "항목 불러오기") as Item[],
      habitRules: (must(rules, "습관 규칙 불러오기") as HabitRule[]).map(normalizeRule),
      checkins: must(checkins, "체크 불러오기") as Checkin[],
      reminders: must(reminders, "알림 불러오기") as Reminder[],
      // 08 을 아직 안 돌린 DB 면 공유 테이블이 없다. 앱은 공유 없이 그대로 돈다
      members: (members.error ? [] : members.data) as TripMember[],
      locks: (locks.error ? [] : locks.data) as ItemLock[],
      userId: me?.userId ?? null,
    };
  }

  private async replaceFixedReminders(item: Item, rule: HabitRule | null, remindBeforeMin?: number) {
    const userId = item.user_id;
    // 남이 만든 공유 일정의 세부 일정을 고친 경우: 알림은 만든 사람 것이라 손대지 않는다 (DB 트리거가 옛 알림을 지운다)
    if (userId !== (await this.userId())) return;
    await this.db.from("reminders").delete().eq("item_id", item.id).eq("kind", "fixed").eq("status", "pending");
    const rows = remindersFor(item, rule, new Date(), remindBeforeMin).map((r) => ({ ...r, user_id: userId }));
    if (rows.length) must(await this.db.from("reminders").upsert(rows, { onConflict: "item_id,fire_at,kind", ignoreDuplicates: true }), "알림 만들기");
  }

  async createItem(input: CreateItemInput, source: ItemSource, opts?: { google?: boolean }): Promise<Item> {
    const now = new Date();
    const { item: draft, rule } = draftFromInput(input, source, now);
    const item = must(await this.db.from("items").insert(draft).select("*").single(), "항목 만들기") as Item;
    let savedRule: HabitRule | null = null;
    if (rule) {
      savedRule = { ...rule, item_id: item.id };
      const res = await this.db.from("habit_rules").insert(savedRule);
      if (res.error) {
        await this.db.from("items").delete().eq("id", item.id);
        throw new RepoError("습관 규칙 저장 실패", res.error.code);
      }
    }
    await this.replaceFixedReminders(item, savedRule, input.remind_before_min);
    if (opts?.google === false || item.kind !== "event" || item.parent_id || !(await this.googleConnected())) return item;
    return this.copyToGoogle(item);
  }

  private async googleConnected(): Promise<boolean> {
    const { data } = await this.db.from("user_settings").select("google_secret_id").maybeSingle();
    return Boolean((data as { google_secret_id?: string | null } | null)?.google_secret_id);
  }

  /** 방금 만든 일정을 Google 에도 만든다. 서버가 Google 이 돌려준 값으로 항목을 Google 일정으로 바꿔 돌려준다 */
  private async copyToGoogle(item: Item): Promise<Item> {
    try {
      return await this.writeGoogle({ action: "create", item_id: item.id });
    } catch (err) {
      const code = err instanceof RepoError ? err.code : "google_failed";
      const reason = err instanceof Error ? err.message : "";
      throw new GoogleCopyError(item, `나날에는 추가했지만 Google Calendar에는 넣지 못했어요${reason ? `. ${reason}` : ""}`, code);
    }
  }

  async updateItem(input: UpdateItemInput, opts?: { expectedVersion?: number }): Promise<Item> {
    const res = await this.db.from("items").select("*").eq("id", input.id).maybeSingle();
    const current = must(res, "항목 찾기") as Item | null;
    const expected = opts?.expectedVersion;
    if (!current) throw expected !== undefined ? new VersionConflictError(null) : new RepoError("항목을 찾지 못했어요", "not_found");
    if (expected !== undefined && current.version !== expected) throw new VersionConflictError(current);
    const ruleRes = await this.db.from("habit_rules").select("*").eq("item_id", input.id).maybeSingle();
    const oldRule = ruleRes.data ? normalizeRule(ruleRes.data as HabitRule) : null;
    const { item, rule } = applyUpdate(current, oldRule, input, new Date());
    // Google 일정은 Google 에 먼저 쓰고, Google 이 돌려준 값으로 서버가 항목을 맞춘다
    if (current.source === "gcal") return this.writeGoogle({ action: "update", item_id: item.id, title: item.title, notes: item.notes, starts_at: item.starts_at!, ends_at: item.ends_at, all_day: item.all_day });
    // version 은 트리거가 올린다. 작성자·만든 시각은 보내지 않는다
    const { id, user_id: _u, created_at: _c, version: _v, ...patch } = item;
    let query = this.db.from("items").update(patch).eq("id", id);
    // 버전 확인: 읽은 뒤 그사이 누가 고쳤으면 0줄이 바뀐다 → 최신 내용과 함께 알린다
    if (expected !== undefined) query = query.eq("version", expected);
    const updated = await query.select("*").maybeSingle();
    if (!updated.error && !updated.data) {
      const latest = await this.db.from("items").select("*").eq("id", id).maybeSingle();
      if (expected !== undefined) throw new VersionConflictError((latest.data as Item | null) ?? null);
      throw new RepoError("고칠 권한이 없어요", "forbidden");
    }
    const saved = must(updated, "항목 고치기") as Item;
    if (rule) must(await this.db.from("habit_rules").upsert(rule, { onConflict: "item_id" }), "습관 규칙 고치기");
    else if (oldRule) await this.db.from("habit_rules").delete().eq("item_id", id);
    await this.replaceFixedReminders(saved, rule);
    return saved;
  }

  async deleteItem(id: string): Promise<void> {
    const { data } = await this.db.from("items").select("source").eq("id", id).maybeSingle();
    if ((data as { source?: string } | null)?.source === "gcal") {
      await this.writeGoogle({ action: "delete", item_id: id });
      return;
    }
    must(await this.db.from("items").delete().eq("id", id), "항목 지우기");
  }

  /** gcal-sync create/update/delete. 그사이 Google 에서 바뀌었으면 VersionConflictError(최신 항목), 지워졌으면 VersionConflictError(null) */
  private async writeGoogle(body: Record<string, unknown>): Promise<Item> {
    const { data, error } = await this.db.functions.invoke<{ status: string; item?: Item }>("gcal-sync", { body });
    if (!error && data) return data.item as Item;
    const res = (error as { context?: Response } | null)?.context;
    const payload = res ? ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string }; item?: Item } | null) : null;
    const code = payload?.error?.code ?? "google_failed";
    if (code === "conflict") throw new VersionConflictError(payload?.item ?? null, "Google Calendar에서 먼저 바뀌었어요. 최신 내용을 불러왔어요");
    if (code === "gone") throw new VersionConflictError(null, "Google Calendar에서 이미 지운 일정이에요");
    throw new RepoError(payload?.error?.message ?? "Google Calendar에 저장하지 못했어요", code);
  }

  async setTaskDone(id: string, done: boolean): Promise<void> {
    must(await this.db.from("items").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id), "완료 표시");
    if (done) await this.db.from("reminders").update({ status: "dismissed" }).eq("item_id", id).eq("status", "pending");
  }

  async setCheckin(itemId: string, date: string, done: boolean): Promise<void> {
    if (done) {
      must(await this.db.from("checkins").upsert({ item_id: itemId, date }, { onConflict: "item_id,date" }), "체크");
      const { start, end } = { start: `${date}T00:00:00+09:00`, end: `${addDaysToKey(date, 1)}T00:00:00+09:00` };
      await this.db.from("reminders").update({ status: "dismissed" }).eq("item_id", itemId).eq("status", "pending").gte("fire_at", start).lt("fire_at", end);
    } else {
      must(await this.db.from("checkins").delete().eq("item_id", itemId).eq("date", date), "체크 취소");
    }
  }

  async dismissReminder(id: string): Promise<void> {
    must(await this.db.from("reminders").update({ status: "dismissed" }).eq("id", id), "알림 끄기");
  }

  async listSessions(): Promise<ChatSession[]> {
    return must(await this.db.from("chat_sessions").select("*").order("updated_at", { ascending: false }).limit(200), "대화 목록 불러오기") as ChatSession[];
  }

  async listMessages(sessionId: string, limit = 60): Promise<Message[]> {
    const rows = must(await this.db.from("messages").select("*").eq("session_id", sessionId).order("created_at", { ascending: false }).limit(limit), "대화 불러오기") as Message[];
    return rows.reverse();
  }

  async sendChat(message: string, _snapshot?: Snapshot, sessionId?: string | null): Promise<ChatResponse> {
    const { data, error } = await this.db.functions.invoke<ChatResponse>("chat", { body: sessionId ? { message, session_id: sessionId } : { message } });
    if (error || !data) {
      const res = (error as { context?: Response } | null)?.context;
      const body = res ? ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null) : null;
      if (body?.error?.code === "session_not_found") throw new RepoError(body.error.message ?? "대화를 찾지 못했어요", "session_not_found");
      throw new RepoError("AI 응답을 못 받았어요. 잠시 뒤 다시 시도해 주세요", "ai_error");
    }
    return data;
  }

  async renameSession(sessionId: string, title: string): Promise<void> {
    must(await this.db.from("chat_sessions").update({ title }).eq("id", sessionId), "대화 이름 바꾸기");
  }

  async deleteSession(sessionId: string): Promise<void> {
    must(await this.db.from("chat_sessions").delete().eq("id", sessionId), "대화 지우기");
  }

  async setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void> {
    const row = must(await this.db.from("messages").select("tool_calls").eq("id", messageId).single(), "제안 찾기") as { tool_calls: StoredToolCall[] | null };
    const calls = (row.tool_calls ?? []).map((c) => (c.id === callId ? { ...c, status } : c));
    must(await this.db.from("messages").update({ tool_calls: calls }).eq("id", messageId), "제안 상태 저장");
  }

  async getSettings(): Promise<UserSettings> {
    const userId = await this.userId();
    const res = await this.db.from("user_settings").select("*").eq("user_id", userId).maybeSingle();
    if (res.data) return normalizeSettings(res.data as UserSettings);
    // 처음 로그인: 기본 설정 행을 만든다. planner 는 이 행이 있는 사용자만 돌기 때문에 꼭 필요하다
    const created = await this.db.from("user_settings").insert({ user_id: userId }).select("*").single();
    if (created.data) return normalizeSettings(created.data as UserSettings);
    return {
      user_id: userId,
      anthropic_secret_id: null,
      key_last4: null,
      chat_model: DEFAULT_CHAT_MODEL,
      planner_model: DEFAULT_PLANNER_MODEL,
      ai_enabled: true,
      quiet_from: "23:00",
      quiet_to: "07:00",
    };
  }

  async saveSettings(input: SettingsInput): Promise<UserSettings> {
    const userId = await this.userId();
    const row = must(await this.db.from("user_settings").upsert({ user_id: userId, ...input }, { onConflict: "user_id" }).select("*").single(), "설정 저장");
    return normalizeSettings(row as unknown as UserSettings);
  }

  async saveApiKey(key: string): Promise<{ last4: string }> {
    const { data, error } = await this.db.functions.invoke<{ last4: string }>("save-key", { body: { action: "save", key } });
    if (error || !data) {
      // FunctionsHttpError 는 context 에 원래 Response 를 담고 있다. 본문의 error.code 로 문구를 고른다
      const res = (error as { context?: Response } | null)?.context;
      const body = res ? ((await res.json().catch(() => null)) as { error?: { code?: string } } | null) : null;
      throw keyError(res?.status, body?.error?.code);
    }
    return data;
  }

  async deleteApiKey(): Promise<void> {
    const { error } = await this.db.functions.invoke("save-key", { body: { action: "delete" } });
    if (error) throw new RepoError("키를 지우지 못했어요", "delete_failed");
  }

  async registerPushDevice(sub: PushSubscriptionJSON, platform: "web" | "windows" | "mac"): Promise<void> {
    if (!sub.endpoint || !sub.keys) throw new RepoError("푸시 구독 정보가 비었어요", "bad_subscription");
    must(
      await this.db.from("devices").upsert(
        { platform, push_endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, last_seen_at: new Date().toISOString() },
        { onConflict: "push_endpoint" },
      ),
      "기기 등록",
    );
  }

  async unregisterPushDevice(endpoint: string): Promise<void> {
    must(await this.db.from("devices").delete().eq("push_endpoint", endpoint), "기기 등록 해제");
  }

  async syncGoogle(): Promise<ImportResult> {
    const { data, error } = await this.db.functions.invoke<ImportResult & { status: string }>("gcal-sync", { body: { action: "sync" } });
    if (error || !data) {
      const res = (error as { context?: Response } | null)?.context;
      const body = res ? ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null) : null;
      throw new RepoError(body?.error?.message ?? "Google 일정을 가져오지 못했어요", body?.error?.code ?? "google_failed");
    }
    return { added: data.added, updated: data.updated, removed: data.removed };
  }

  async disconnectGoogle(): Promise<void> {
    const { error } = await this.db.functions.invoke("gcal-sync", { body: { action: "disconnect" } });
    if (error) throw new RepoError("Google 연결을 끊지 못했어요", "disconnect_failed");
  }

  // ── 계정 ──
  async ownedSharedTrips(): Promise<OwnedSharedTrip[]> {
    const { data, error } = await this.db.rpc("owned_shared_trips");
    if (error) throw new RepoError("공유 일정을 확인하지 못했어요", "rpc_error");
    return ((data ?? []) as { id: string; title: string; member_count: number }[]).map((t) => ({ id: t.id, title: t.title, memberCount: t.member_count }));
  }

  async deleteAccount(): Promise<void> {
    const { error } = await this.db.functions.invoke("delete-account", { body: { confirm: DELETE_ACCOUNT_WORD } });
    if (error) {
      const res = (error as { context?: Response } | null)?.context;
      const body = res ? ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null) : null;
      throw new RepoError(body?.error?.message ?? "탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요", body?.error?.code ?? "delete_failed");
    }
    // 서버에서 계정이 지워졌으니 이 기기의 세션 쿠키도 지운다
    await signOut();
  }

  // ── 공유 일정 ──
  private rpcError(err: { message: string; code?: string }, fallback: string): RepoError {
    const map: Record<string, string> = {
      not_owner: "만든 사람만 할 수 있어요",
      not_shareable: "여러 날 종일 일정만 공유할 수 있어요",
      not_editor: "고칠 권한이 없어요",
      too_many_attempts: "잘못된 링크를 여러 번 열었어요. 10분 뒤에 다시 해 주세요",
      removed: "이 공유 일정에서 내보내졌어요. 만든 사람에게 물어봐 주세요",
      unauthorized: "로그인이 필요해요",
    };
    const key = Object.keys(map).find((k) => err.message.includes(k));
    return new RepoError(key ? map[key] : fallback, key ?? err.code ?? "rpc_error");
  }

  async shareTrip(tripId: string, rotate = false): Promise<string> {
    const { data, error } = await this.db.rpc("share_trip", { trip: tripId, rotate });
    if (error) throw this.rpcError(error, "공유 링크를 만들지 못했어요");
    return data as string;
  }

  async joinTrip(code: string): Promise<string | null> {
    const { data, error } = await this.db.rpc("join_trip", { share_code: code });
    if (error) throw this.rpcError(error, "공유 일정에 참가하지 못했어요");
    return (data as string | null) ?? null;
  }

  async setTripMember(tripId: string, userId: string, role: "editor" | "viewer" | "removed"): Promise<void> {
    const { error } = await this.db.rpc("set_trip_member", { trip: tripId, member: userId, new_role: role });
    if (error) throw this.rpcError(error, "멤버를 바꾸지 못했어요");
  }

  async leaveTrip(tripId: string): Promise<void> {
    const { error } = await this.db.rpc("leave_trip", { trip: tripId });
    if (error) throw this.rpcError(error, "공유 일정에서 나가지 못했어요");
  }

  async acquireLock(itemId: string): Promise<ItemLock> {
    const { data, error } = await this.db.rpc("acquire_item_lock", { target: itemId, ttl_seconds: 30 });
    if (error) throw this.rpcError(error, "편집을 시작하지 못했어요");
    const row = (data as Omit<ItemLock, "event_id">[] | null)?.[0];
    if (!row) throw new RepoError("편집을 시작하지 못했어요", "lock_failed");
    return { event_id: itemId, ...row };
  }

  async releaseLock(itemId: string): Promise<void> {
    await this.db.rpc("release_item_lock", { target: itemId });
  }

  openTripChannel(
    tripId: string,
    me: { userId: string; name: string },
    onPresence: (people: TripPresence[]) => void,
    onCursor?: (cursor: TripCursor) => void,
  ): TripChannel {
    // 마우스 위치는 Broadcast 로만 주고받는다 (DB 에 안 남는다). 내 것은 돌려받지 않는다(self 기본 false)
    const channel = this.db.channel(`trip:${tripId}`, { config: { presence: { key: me.userId } } });
    channel.on("broadcast", { event: "cursor" }, ({ payload }) => {
      const c = payload as Partial<TripCursor>;
      if (typeof c.user_id !== "string" || c.user_id === me.userId) return;
      const pos = c.pos && Number.isFinite(c.pos.x) && Number.isFinite(c.pos.y) ? { x: c.pos.x, y: c.pos.y } : null;
      onCursor?.({ user_id: c.user_id, name: typeof c.name === "string" ? c.name.slice(0, 40) : "", pos });
    });
    let editing: string | null = null;
    let joined = false;
    const track = () => {
      if (joined) void channel.track({ user_id: me.userId, name: me.name, editing_event_id: editing } satisfies TripPresence);
    };
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<TripPresence>();
      const people = new Map<string, TripPresence>();
      for (const list of Object.values(state)) {
        for (const p of list) if (p.user_id !== me.userId) people.set(p.user_id, { user_id: p.user_id, name: p.name, editing_event_id: p.editing_event_id });
      }
      onPresence([...people.values()]);
    });
    let closed = false;
    void this.realtimeReady().then(() => {
      if (closed) return;
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          joined = true;
          track();
        }
      });
    });
    return {
      setEditing: (itemId) => {
        editing = itemId;
        track();
      },
      sendCursor: (pos) => {
        if (!joined) return;
        void channel.send({ type: "broadcast", event: "cursor", payload: { user_id: me.userId, name: me.name, pos } satisfies TripCursor });
      },
      close: () => {
        closed = true;
        void this.db.removeChannel(channel);
      },
    };
  }

  async sendTripChat(tripId: string, message: string): Promise<ChatTurnResult> {
    const { data, error } = await this.db.functions.invoke<ChatTurnResult>("chat", { body: { message, trip_id: tripId } });
    if (error || !data) {
      const res = (error as { context?: Response } | null)?.context;
      const body = res ? ((await res.json().catch(() => null)) as { error?: { message?: string } } | null) : null;
      throw new RepoError(body?.error?.message ?? "AI 응답을 못 받았어요. 잠시 뒤 다시 시도해 주세요", "ai_error");
    }
    return data;
  }

  subscribe(onChange: (table: string) => void): () => void {
    const channel = this.db.channel("agenda-sync");
    for (const table of ["items", "habit_rules", "checkins", "reminders", "event_members", "event_locks"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange(table));
    }
    let closed = false;
    void this.realtimeReady().then(() => {
      if (!closed) channel.subscribe();
    });
    return () => {
      closed = true;
      void this.db.removeChannel(channel);
    };
  }
}
