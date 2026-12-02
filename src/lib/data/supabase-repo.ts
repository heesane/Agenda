// Supabase 저장소. 모든 쿼리는 RLS 로 Ted 의 행만 보인다. 문자열로 SQL 을 만들지 않고 쿼리 빌더만 쓴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CreateItemInput, SettingsInput, UpdateItemInput } from "@shared/schemas.ts";
import { addDaysToKey, toDateKey } from "@shared/time.ts";
import type { Checkin, HabitRule, Item, ItemSource, Message, Reminder, StoredToolCall, UserSettings } from "@shared/types.ts";
import { DEFAULT_CHAT_MODEL, DEFAULT_PLANNER_MODEL } from "@shared/types.ts";
import { itemFieldsFromEvent, planImport } from "../gcal/sync";
import type { ExternalEvent, ImportResult } from "../gcal/types";
import { applyUpdate, draftFromInput, remindersFor } from "./item-ops";
import { RepoError, keyError, type ChatResponse, type Repository, type Snapshot } from "./repository";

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

  private async userId(): Promise<string> {
    const { data } = await this.db.auth.getUser();
    if (!data.user) throw new RepoError("로그인이 필요해요", "unauthorized");
    return data.user.id;
  }

  async loadSnapshot(): Promise<Snapshot> {
    const today = toDateKey(new Date());
    const sinceCheckin = addDaysToKey(today, -CHECKIN_LOOKBACK_DAYS);
    const sinceReminder = new Date(Date.now() - 86400_000).toISOString();
    const [items, rules, checkins, reminders] = await Promise.all([
      this.db.from("items").select("*").order("created_at"),
      this.db.from("habit_rules").select("*"),
      this.db.from("checkins").select("*").gte("date", sinceCheckin),
      this.db.from("reminders").select("*").gte("fire_at", sinceReminder).order("fire_at"),
    ]);
    return {
      items: must(items, "항목 불러오기") as Item[],
      habitRules: (must(rules, "습관 규칙 불러오기") as HabitRule[]).map(normalizeRule),
      checkins: must(checkins, "체크 불러오기") as Checkin[],
      reminders: must(reminders, "알림 불러오기") as Reminder[],
    };
  }

  private async replaceFixedReminders(item: Item, rule: HabitRule | null, remindBeforeMin?: number) {
    const userId = item.user_id;
    await this.db.from("reminders").delete().eq("item_id", item.id).eq("kind", "fixed").eq("status", "pending");
    const rows = remindersFor(item, rule, new Date(), remindBeforeMin).map((r) => ({ ...r, user_id: userId }));
    if (rows.length) must(await this.db.from("reminders").upsert(rows, { onConflict: "item_id,fire_at,kind", ignoreDuplicates: true }), "알림 만들기");
  }

  async createItem(input: CreateItemInput, source: ItemSource): Promise<Item> {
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
    return item;
  }

  async updateItem(input: UpdateItemInput): Promise<Item> {
    const current = must(await this.db.from("items").select("*").eq("id", input.id).single(), "항목 찾기") as Item;
    const ruleRes = await this.db.from("habit_rules").select("*").eq("item_id", input.id).maybeSingle();
    const oldRule = ruleRes.data ? normalizeRule(ruleRes.data as HabitRule) : null;
    const { item, rule } = applyUpdate(current, oldRule, input, new Date());
    const { id, user_id: _u, created_at: _c, ...patch } = item;
    const saved = must(await this.db.from("items").update(patch).eq("id", id).select("*").single(), "항목 고치기") as Item;
    if (rule) must(await this.db.from("habit_rules").upsert(rule, { onConflict: "item_id" }), "습관 규칙 고치기");
    else if (oldRule) await this.db.from("habit_rules").delete().eq("item_id", id);
    await this.replaceFixedReminders(saved, rule);
    return saved;
  }

  async deleteItem(id: string): Promise<void> {
    must(await this.db.from("items").delete().eq("id", id), "항목 지우기");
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

  async listMessages(limit = 50): Promise<Message[]> {
    const rows = must(await this.db.from("messages").select("*").order("created_at", { ascending: false }).limit(limit), "대화 불러오기") as Message[];
    return rows.reverse();
  }

  async sendChat(message: string): Promise<ChatResponse> {
    const { data, error } = await this.db.functions.invoke<ChatResponse>("chat", { body: { message } });
    if (error || !data) throw new RepoError("AI 응답을 못 받았어요. 잠시 뒤 다시 시도해 주세요", "ai_error");
    return data;
  }

  async setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void> {
    const row = must(await this.db.from("messages").select("tool_calls").eq("id", messageId).single(), "제안 찾기") as { tool_calls: StoredToolCall[] | null };
    const calls = (row.tool_calls ?? []).map((c) => (c.id === callId ? { ...c, status } : c));
    must(await this.db.from("messages").update({ tool_calls: calls }).eq("id", messageId), "제안 상태 저장");
  }

  async clearMessages(): Promise<void> {
    const userId = await this.userId();
    must(await this.db.from("messages").delete().eq("user_id", userId), "대화 지우기");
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

  async importExternalEvents(events: ExternalEvent[], from: Date, to: Date): Promise<ImportResult> {
    const existing = must(await this.db.from("items").select("*").eq("source", "gcal"), "외부 일정 불러오기") as Item[];
    const plan = planImport(existing, events, from, to);
    if (plan.toAdd.length) {
      const rows = must(await this.db.from("items").insert(plan.toAdd.map(itemFieldsFromEvent)).select("*"), "외부 일정 추가") as Item[];
      for (const item of rows) await this.replaceFixedReminders(item, null);
    }
    for (const { item, event } of plan.toUpdate) {
      const saved = must(await this.db.from("items").update(itemFieldsFromEvent(event)).eq("id", item.id).select("*").single(), "외부 일정 고치기") as Item;
      await this.replaceFixedReminders(saved, null);
    }
    if (plan.toRemove.length) must(await this.db.from("items").delete().in("id", plan.toRemove.map((i) => i.id)), "외부 일정 정리");
    return { added: plan.toAdd.length, updated: plan.toUpdate.length, removed: plan.toRemove.length };
  }

  subscribe(onChange: (table: string) => void): () => void {
    const channel = this.db.channel("agenda-sync");
    for (const table of ["items", "habit_rules", "checkins", "reminders"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange(table));
    }
    channel.subscribe();
    return () => {
      void this.db.removeChannel(channel);
    };
  }
}
