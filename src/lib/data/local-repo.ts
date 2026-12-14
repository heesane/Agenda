// 로컬 데모 저장소. Supabase 설정이 없을 때 브라우저 localStorage 에 저장한다.
// 다른 탭에서 바꾸면 storage 이벤트로 바로 반영돼 "기기 간 동기화"를 흉내 낸다.
import { mockChat, type ChatTurnResult } from "@shared/chat-core.ts";
import { sessionTitleFrom, type CreateItemInput, type SettingsInput, type UpdateItemInput } from "@shared/schemas.ts";
import { addDaysToKey, dayRangeUtc, toDateKey, zonedToUtc } from "@shared/time.ts";
import type { ChatSession, Checkin, HabitRule, Item, ItemLock, ItemSource, Message, Reminder, StoredToolCall, UserSettings } from "@shared/types.ts";
import { DEFAULT_CHAT_MODEL, DEFAULT_PLANNER_MODEL } from "@shared/types.ts";
import type { ExternalEvent, ImportResult } from "../gcal/types";
import { GCAL_FUTURE_DAYS, GCAL_PAST_DAYS, itemFieldsFromEvent, planImport } from "@shared/gcal.ts";
import { FakeCalendarSource } from "../gcal/fake";
import { applyUpdate, draftFromInput, remindersFor } from "./item-ops";
import { RepoError, VersionConflictError, type ChatResponse, type OwnedSharedTrip, type Repository, type Snapshot, type TripChannel } from "./repository";

const STORAGE_KEY = "agenda:demo:v1";
const LOCAL_USER = "local-user";

interface LocalState {
  items: Item[];
  habitRules: HabitRule[];
  checkins: Checkin[];
  reminders: Reminder[];
  messages: Message[];
  /** 채팅 대화. 예전 데모 데이터에는 없어서 읽을 때 채운다 */
  sessions?: ChatSession[];
  settings: UserSettings;
  seeded: boolean;
}

/** 대화가 생기기 전 데모 데이터: 대화 없는 메시지를 "이전 대화" 하나로 묶는다 (db/10 과 같은 규칙) */
function migrateSessions(state: LocalState) {
  state.sessions ??= [];
  const loose = state.messages.filter((m) => !m.session_id);
  if (!loose.length) return;
  const session: ChatSession = { id: uid(), user_id: LOCAL_USER, title: "이전 대화", created_at: loose[0].created_at, updated_at: loose[loose.length - 1].created_at };
  state.sessions.push(session);
  for (const m of loose) m.session_id = session.id;
}

function defaultSettings(): UserSettings {
  return {
    user_id: LOCAL_USER,
    anthropic_secret_id: null,
    key_last4: null,
    chat_model: DEFAULT_CHAT_MODEL,
    planner_model: DEFAULT_PLANNER_MODEL,
    ai_enabled: true,
    quiet_from: "23:00",
    quiet_to: "07:00",
  };
}

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}`);

export class LocalRepository implements Repository {
  readonly mode = "local" as const;
  private memory: LocalState | null = null;

  constructor(private readonly now: () => Date = () => new Date()) {}

  private read(): LocalState {
    if (this.memory) return this.memory;
    let state: LocalState | null = null;
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) state = JSON.parse(raw) as LocalState;
    } catch {
      state = null;
    }
    if (!state) {
      state = { items: [], habitRules: [], checkins: [], reminders: [], messages: [], settings: defaultSettings(), seeded: false };
    }
    if (!state.seeded) {
      seedDemo(state, this.now());
      state.seeded = true;
    }
    migrateSessions(state);
    this.memory = state;
    this.write(state);
    return state;
  }

  private write(state: LocalState) {
    this.memory = state;
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 저장 공간이 꽉 차도 메모리 상태로는 계속 돈다
    }
  }

  private mutate<T>(fn: (s: LocalState) => T): T {
    const state = structuredClone(this.read());
    const out = fn(state);
    this.write(state);
    return out;
  }

  async loadSnapshot(): Promise<Snapshot> {
    const s = this.read();
    const since = addDaysToKey(toDateKey(this.now()), -1);
    return {
      items: s.items,
      habitRules: s.habitRules,
      checkins: s.checkins,
      reminders: s.reminders.filter((r) => toDateKey(new Date(r.fire_at)) >= since),
      userId: LOCAL_USER,
      members: [],
      locks: [],
    };
  }

  async createItem(input: CreateItemInput, source: ItemSource): Promise<Item> {
    const now = this.now();
    return this.mutate((s) => {
      const { item: draft, rule: ruleDraft } = draftFromInput(input, source, now);
      const item: Item = { ...draft, id: uid(), user_id: LOCAL_USER, created_at: now.toISOString() };
      s.items.push(item);
      const rule = ruleDraft ? { ...ruleDraft, item_id: item.id } : null;
      if (rule) s.habitRules.push(rule);
      for (const r of remindersFor(item, rule, now, input.remind_before_min)) {
        s.reminders.push({ ...r, id: uid(), user_id: LOCAL_USER, status: "pending", sent_at: null });
      }
      return item;
    });
  }

  async updateItem(input: UpdateItemInput, opts?: { expectedVersion?: number }): Promise<Item> {
    const now = this.now();
    return this.mutate((s) => {
      const idx = s.items.findIndex((i) => i.id === input.id);
      if (idx < 0) throw new RepoError("항목을 찾지 못했어요", "not_found");
      const version = s.items[idx].version ?? 1;
      if (opts?.expectedVersion !== undefined && opts.expectedVersion !== version) throw new VersionConflictError(s.items[idx]);
      const oldRule = s.habitRules.find((r) => r.item_id === input.id) ?? null;
      const { item: next, rule } = applyUpdate(s.items[idx], oldRule, input, now);
      const item = { ...next, version: version + 1 };
      s.items[idx] = item;
      s.habitRules = s.habitRules.filter((r) => r.item_id !== item.id);
      if (rule) s.habitRules.push(rule);
      // 정해진 시각 알림은 다시 계산한다. AI 준비 알림은 남긴다
      s.reminders = s.reminders.filter((r) => !(r.item_id === item.id && r.kind === "fixed" && r.status === "pending"));
      for (const r of remindersFor(item, rule, now)) s.reminders.push({ ...r, id: uid(), user_id: LOCAL_USER, status: "pending", sent_at: null });
      return item;
    });
  }

  async deleteItem(id: string): Promise<void> {
    this.mutate((s) => {
      s.items = s.items.filter((i) => i.id !== id);
      s.habitRules = s.habitRules.filter((r) => r.item_id !== id);
      s.checkins = s.checkins.filter((c) => c.item_id !== id);
      s.reminders = s.reminders.filter((r) => r.item_id !== id);
    });
  }

  async setTaskDone(id: string, done: boolean): Promise<void> {
    this.mutate((s) => {
      const item = s.items.find((i) => i.id === id);
      if (!item) throw new RepoError("항목을 찾지 못했어요", "not_found");
      item.done_at = done ? this.now().toISOString() : null;
      if (done) dismissPending(s, id);
    });
  }

  async setCheckin(itemId: string, date: string, done: boolean): Promise<void> {
    this.mutate((s) => {
      s.checkins = s.checkins.filter((c) => !(c.item_id === itemId && c.date === date));
      if (done) {
        s.checkins.push({ item_id: itemId, user_id: LOCAL_USER, date, done_at: this.now().toISOString() });
        // 체크하면 그날 남은 알림은 거둔다 (다른 기기 알림도 이 상태를 보고 지운다)
        const today = toDateKey(this.now());
        if (date === today) dismissPending(s, itemId, today);
      }
    });
  }

  async dismissReminder(id: string): Promise<void> {
    this.mutate((s) => {
      const r = s.reminders.find((x) => x.id === id);
      if (r) r.status = "dismissed";
    });
  }

  async listSessions(): Promise<ChatSession[]> {
    return [...(this.read().sessions ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async listMessages(sessionId: string, limit = 60): Promise<Message[]> {
    return this.read().messages.filter((m) => m.session_id === sessionId).slice(-limit);
  }

  async sendChat(message: string, snapshot: Snapshot, sessionId?: string | null): Promise<ChatResponse> {
    const now = this.now();
    const result = mockChat(message, { now, items: snapshot.items, habitRules: snapshot.habitRules });
    return this.mutate((s) => {
      const sessions = (s.sessions ??= []);
      let session = sessionId ? sessions.find((x) => x.id === sessionId) : undefined;
      if (sessionId && !session) throw new RepoError("대화를 찾지 못했어요. 새 대화로 다시 보내 주세요", "session_not_found");
      if (!session) {
        session = { id: uid(), user_id: LOCAL_USER, title: sessionTitleFrom(message), created_at: now.toISOString(), updated_at: now.toISOString() };
        sessions.push(session);
      }
      s.messages.push({ id: uid(), user_id: LOCAL_USER, session_id: session.id, role: "user", content: message, tool_calls: null, created_at: now.toISOString() });
      const assistant: Message = {
        id: uid(),
        user_id: LOCAL_USER,
        session_id: session.id,
        role: "assistant",
        content: result.reply,
        tool_calls: result.toolCalls.length ? result.toolCalls : null,
        created_at: new Date(now.getTime() + 1).toISOString(),
      };
      s.messages.push(assistant);
      s.messages = s.messages.slice(-500);
      session.updated_at = assistant.created_at;
      return { ...result, messageId: assistant.id, createdAt: assistant.created_at, sessionId: session.id, sessionTitle: session.title };
    });
  }

  async renameSession(sessionId: string, title: string): Promise<void> {
    this.mutate((s) => {
      const session = s.sessions?.find((x) => x.id === sessionId);
      if (session) session.title = title;
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    this.mutate((s) => {
      s.sessions = (s.sessions ?? []).filter((x) => x.id !== sessionId);
      s.messages = s.messages.filter((m) => m.session_id !== sessionId);
    });
  }

  async setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void> {
    this.mutate((s) => {
      const m = s.messages.find((x) => x.id === messageId);
      const call = m?.tool_calls?.find((c) => c.id === callId);
      if (call) call.status = status;
    });
  }

  async getSettings(): Promise<UserSettings> {
    return this.read().settings;
  }

  async saveSettings(input: SettingsInput): Promise<UserSettings> {
    return this.mutate((s) => {
      s.settings = { ...s.settings, ...input };
      return s.settings;
    });
  }

  async saveApiKey(): Promise<{ last4: string }> {
    throw new RepoError("데모 모드에서는 키를 저장하지 않아요. 로그인해서 쓰면 암호화해서 보관해요.", "demo_mode");
  }

  async deleteApiKey(): Promise<void> {
    this.mutate((s) => { s.settings.key_last4 = null; });
  }

  async registerPushDevice(): Promise<void> {
    // 데모 모드에는 보낼 서버가 없다. 브라우저 알림 권한만 확인한다.
  }

  async unregisterPushDevice(): Promise<void> {
    // 데모 모드에는 지울 서버 기록이 없다
  }

  /** 데모 모드: 가짜 Google 데이터를 가져온다 */
  async syncGoogle(): Promise<ImportResult> {
    const today = toDateKey(this.now());
    const from = dayRangeUtc(addDaysToKey(today, -GCAL_PAST_DAYS)).start;
    const to = dayRangeUtc(addDaysToKey(today, GCAL_FUTURE_DAYS)).end;
    const events = await new FakeCalendarSource(this.now).listEvents(from, to);
    return this.importExternalEvents(events, from, to);
  }

  async disconnectGoogle(): Promise<void> {}

  async importExternalEvents(events: ExternalEvent[], from: Date, to: Date): Promise<ImportResult> {
    const now = this.now();
    return this.mutate((s) => {
      const plan = planImport(s.items, events, from, to);
      for (const e of plan.toAdd) {
        const item: Item = { ...itemFieldsFromEvent(e), id: uid(), user_id: LOCAL_USER, due_at: null, timezone: "Asia/Seoul", done_at: null, created_at: now.toISOString(), parent_id: null, version: 1 };
        s.items.push(item);
        for (const r of remindersFor(item, null, now)) s.reminders.push({ ...r, id: uid(), user_id: LOCAL_USER, status: "pending", sent_at: null });
      }
      for (const { item, event } of plan.toUpdate) Object.assign(s.items.find((i) => i.id === item.id)!, itemFieldsFromEvent(event));
      const removeIds = new Set(plan.toRemove.map((i) => i.id));
      s.items = s.items.filter((i) => !removeIds.has(i.id));
      s.reminders = s.reminders.filter((r) => !r.item_id || !removeIds.has(r.item_id));
      return { added: plan.toAdd.length, updated: plan.toUpdate.length, removed: plan.toRemove.length };
    });
  }

  /** 테스트용: 모든 데이터를 지우고 처음 상태로 */
  async reset(seed = true): Promise<void> {
    const state: LocalState = { items: [], habitRules: [], checkins: [], reminders: [], messages: [], sessions: [], settings: defaultSettings(), seeded: seed };
    if (seed) seedDemo(state, this.now());
    migrateSessions(state);
    this.write(state);
  }

  // 데모 모드는 계정이 하나라 공유할 상대가 없다
  async shareTrip(): Promise<string> {
    throw new RepoError("데모 모드에선 공유를 쓸 수 없어요. 로그인해서 써 주세요", "demo");
  }
  async joinTrip(): Promise<string | null> {
    throw new RepoError("데모 모드에선 공유를 쓸 수 없어요. 로그인해서 써 주세요", "demo");
  }
  async setTripMember(): Promise<void> {}
  async leaveTrip(): Promise<void> {}

  // 데모 모드에는 계정이 없다. 설정 화면도 탈퇴 대신 "처음 상태로"를 보여 준다
  async ownedSharedTrips(): Promise<OwnedSharedTrip[]> {
    return [];
  }
  async deleteAccount(): Promise<void> {
    throw new RepoError("데모 모드에는 계정이 없어요", "no_account");
  }
  async acquireLock(itemId: string): Promise<ItemLock> {
    return { event_id: itemId, user_id: LOCAL_USER, display_name: "", expires_at: new Date(this.now().getTime() + 30_000).toISOString() };
  }
  async releaseLock(): Promise<void> {}
  openTripChannel(): TripChannel {
    return { setEditing: () => {}, sendCursor: () => {}, close: () => {} };
  }
  async sendTripChat(_tripId: string, message: string): Promise<ChatTurnResult> {
    return mockChat(message, { now: this.now(), items: this.read().items, habitRules: this.read().habitRules });
  }

  subscribe(onChange: (table: string) => void): () => void {
    if (typeof window === "undefined") return () => {};
    const handler = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      this.memory = null;
      onChange("*");
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }
}

function dismissPending(s: LocalState, itemId: string, onDay?: string) {
  for (const r of s.reminders) {
    if (r.item_id !== itemId || r.status !== "pending") continue;
    if (onDay && toDateKey(new Date(r.fire_at)) !== onDay) continue;
    r.status = "dismissed";
  }
}

/** 처음 열었을 때 화면이 비어 보이지 않도록 넣는 예시 데이터 */
function seedDemo(s: LocalState, now: Date) {
  const today = toDateKey(now);
  const mk = (partial: Partial<Item> & Pick<Item, "kind" | "title">): Item => ({
    id: uid(),
    user_id: LOCAL_USER,
    notes: null,
    starts_at: null,
    ends_at: null,
    due_at: null,
    all_day: false,
    timezone: "Asia/Seoul",
    source: "manual",
    external_id: null,
    external_url: null,
    done_at: null,
    created_at: now.toISOString(),
    parent_id: null,
    version: 1,
    ...partial,
  });
  const at = (offset: number, time: string) => zonedToUtc(addDaysToKey(today, offset), time).toISOString();

  const vitamin = mk({ kind: "habit", title: "오메가3·비타민D" });
  const workout = mk({ kind: "habit", title: "운동 30분" });
  const stretch = mk({ kind: "habit", title: "자기 전 스트레칭" });
  const items = [
    vitamin,
    workout,
    stretch,
    mk({ kind: "event", title: "팀 주간 회의", starts_at: at(0, "14:00"), ends_at: at(0, "15:00") }),
    mk({ kind: "event", title: "치과", starts_at: at(1, "10:00"), ends_at: at(1, "11:00"), notes: "보험증 챙기기" }),
    mk({ kind: "event", title: "저녁 약속", starts_at: at(2, "19:00"), ends_at: at(2, "21:00") }),
    mk({ kind: "event", title: "1:1 미팅", starts_at: at(3, "11:00"), ends_at: at(3, "11:30") }),
    mk({ kind: "task", title: "분기 보고서 초안", due_at: at(3, "18:00") }),
    mk({ kind: "task", title: "택배 반품 접수" }),
    mk({ kind: "task", title: "이번 달 카드값 확인", due_at: at(0, "23:59") }),
  ];
  s.items.push(...items);
  const start = addDaysToKey(today, -14);
  s.habitRules.push(
    { item_id: vitamin.id, rrule: "FREQ=DAILY", times: ["08:30"], start_date: start, end_date: null },
    { item_id: workout.id, rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", times: ["19:00"], start_date: start, end_date: null },
    { item_id: stretch.id, rrule: "FREQ=DAILY", times: ["23:00"], start_date: start, end_date: null },
  );
  // 영양제는 지난 6일 연속, 운동은 띄엄띄엄
  for (let i = 1; i <= 6; i++) s.checkins.push({ item_id: vitamin.id, user_id: LOCAL_USER, date: addDaysToKey(today, -i), done_at: now.toISOString() });
  for (const i of [2, 5, 7]) s.checkins.push({ item_id: workout.id, user_id: LOCAL_USER, date: addDaysToKey(today, -i), done_at: now.toISOString() });

  for (const item of items) {
    const rule = s.habitRules.find((r) => r.item_id === item.id) ?? null;
    for (const r of remindersFor(item, rule, now)) s.reminders.push({ ...r, id: uid(), user_id: LOCAL_USER, status: "pending", sent_at: null });
  }
  const dentist = items[4];
  s.reminders.push({
    id: uid(),
    item_id: dentist.id,
    user_id: LOCAL_USER,
    kind: "prep",
    created_by: "ai",
    body: "내일 오전 치과야. 보험증 챙겨 둬",
    fire_at: at(0, "21:00"),
    status: "pending",
    sent_at: null,
  });
}
