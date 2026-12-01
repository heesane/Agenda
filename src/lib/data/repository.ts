// 화면은 이 인터페이스만 안다. 구현은 로컬 데모(localStorage)와 Supabase 두 가지.
import type { ChatTurnResult } from "@shared/chat-core.ts";
import type { ExternalEvent, ImportResult } from "../gcal/types";
import type { CreateItemInput, SettingsInput, UpdateItemInput } from "@shared/schemas.ts";
import type { Checkin, HabitRule, Item, ItemSource, Message, Reminder, StoredToolCall, UserSettings } from "@shared/types.ts";

export interface Snapshot {
  items: Item[];
  habitRules: HabitRule[];
  /** 최근 체크 (연속 기록 계산용) */
  checkins: Checkin[];
  /** 어제 이후 알림 */
  reminders: Reminder[];
}

export interface ChatResponse extends ChatTurnResult {
  messageId: string | null;
  createdAt: string;
}

export type RepoMode = "local" | "supabase";

export interface Repository {
  readonly mode: RepoMode;
  loadSnapshot(): Promise<Snapshot>;
  createItem(input: CreateItemInput, source: ItemSource): Promise<Item>;
  updateItem(input: UpdateItemInput): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  setCheckin(itemId: string, date: string, done: boolean): Promise<void>;
  dismissReminder(id: string): Promise<void>;

  listMessages(limit?: number): Promise<Message[]>;
  sendChat(message: string, snapshot: Snapshot): Promise<ChatResponse>;
  setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void>;
  clearMessages(): Promise<void>;

  getSettings(): Promise<UserSettings>;
  saveSettings(input: SettingsInput): Promise<UserSettings>;
  saveApiKey(key: string): Promise<{ last4: string }>;
  deleteApiKey(): Promise<void>;

  registerPushDevice(sub: PushSubscriptionJSON, platform: "web" | "windows" | "mac"): Promise<void>;

  /** 외부 캘린더 일정을 source='gcal' 항목으로 맞춘다 (단방향 읽기) */
  importExternalEvents(events: ExternalEvent[], from: Date, to: Date): Promise<ImportResult>;

  /** 다른 기기·탭의 변경을 받는다. 해제 함수를 돌려준다 */
  subscribe(onChange: (table: string) => void): () => void;
}

export class RepoError extends Error {
  constructor(
    message: string,
    readonly code: string = "unknown",
  ) {
    super(message);
  }
}
